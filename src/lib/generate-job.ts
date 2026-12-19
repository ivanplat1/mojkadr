import "server-only";

import { FalRequestError, checkFalShot, submitFalShot } from "./fal";
import { peopleCountMessage } from "./input";
import { deleteShotResult, readShotResult, readSources, writeShotResult, writeSources } from "./job-files";
import { familyModelHold } from "./messages";
import { shotPrompt } from "./prompts";
import { allowedResultUrl, rubFromUsd, usdRubRate, type FalModelId } from "./provider-config";
import { fetchAllowedFalImage } from "./remote-image";
import { recordGeneration } from "./catalog-store";
import { loadTemplate } from "./live-catalog";
import { readStore, updateStore, type Job } from "./store";

const MAX_ATTEMPTS = 1;
const LOCK_MS = 25_000;

export type AdvanceResult = {
  status: Job["status"];
  done: number;
  total: number;
  message?: string;
};

function countReady(job: Job): number {
  return job.shots.filter((shot) => shot.ready).length;
}

/** A sent fal request is still open. One attempt must not close it before the photo comes back. */
function shotSettled(shot: Job["shots"][number]): boolean {
  if (shot.ready) return true;
  if (shot.falRequestId) return false;
  return (shot.attempts ?? 0) >= MAX_ATTEMPTS;
}

export async function advanceJob(jobId: string): Promise<AdvanceResult | null> {
  const claimed = await updateStore((draft) => {
    const job = draft.jobs.find((item) => item.id === jobId);
    if (!job || job.provider !== "fal") return null;
    const total = job.shots.length;
    if (job.status === "ready" || job.status === "failed") {
      return { kind: "done" as const, status: job.status, done: countReady(job), total, message: job.error };
    }
    if (job.lockUntil && Date.parse(job.lockUntil) > Date.now()) {
      return { kind: "busy" as const, status: job.status, done: countReady(job), total };
    }

    for (const shot of job.shots) {
      if (shot.ready) continue;
      const remote = Boolean(shot.resultUrl && allowedResultUrl(shot.resultUrl));
      if (remote || readShotResult(job.id, shot.id)) shot.ready = true;
    }

    const shot = job.shots.find((item) => !shotSettled(item));
    if (!shot) {
      finishJob(draft, job);
      return { kind: "done" as const, status: job.status, done: countReady(job), total, message: job.error };
    }

    if (!shot.falRequestId) shot.attempts = (shot.attempts ?? 0) + 1;
    job.lockUntil = new Date(Date.now() + LOCK_MS).toISOString();
    job.lockedShotId = shot.id;
    return {
      kind: shot.falRequestId ? ("poll" as const) : ("submit" as const),
      shotId: shot.id,
      templateShotId: shot.templateShotId,
      seed: shot.seed,
      model: job.falModel,
      requestId: shot.falRequestId,
      submittedAt: shot.falSubmittedAt,
      status: job.status,
      done: countReady(job),
      total,
    };
  });

  if (!claimed) return null;
  if (claimed.kind !== "submit" && claimed.kind !== "poll") {
    return { status: claimed.status, done: claimed.done, total: claimed.total, message: claimed.message };
  }

  const model = claimed.model;
  if (model !== "nano-banana" && model !== "nano-banana-2" && model !== "nano-banana-pro") {
    await failShot(jobId, claimed.shotId, "Модель для этого кадра не включена.");
    return advanceSnapshot(jobId);
  }

  try {
    const job = (await snapshotJob(jobId)) ?? null;
    const template = job ? await loadTemplate(job.templateSlug) : undefined;
    const familyHold = template ? familyModelHold(template.audience, Boolean(job?.childPhotoAt)) : null;
    if (familyHold) {
      await failShot(jobId, claimed.shotId, familyHold);
      return advanceSnapshot(jobId);
    }

    if (claimed.kind === "submit") {
      const shot = template?.shots.find((item) => item.id === claimed.templateShotId);
      const sources = job ? await sourcesForJob(job) : [];
      if (!template || !shot || sources.length === 0) {
        throw new FalRequestError("Исходное фото уже удалено. Соберите кадр заново.");
      }
      const peopleCount = Math.max(sources.length, job?.sourceFiles?.length ?? 0);
      const peopleError = peopleCountMessage(peopleCount, template.input);
      if (peopleError) {
        await failShot(jobId, claimed.shotId, peopleError);
        return advanceSnapshot(jobId);
      }
      const submitted = await submitFalShot({
        model,
        prompt: shotPrompt(template, shot, job?.refine),
        seed: claimed.seed,
        sources,
      });
      await updateStore((draft) => {
        const current = draft.jobs.find((item) => item.id === jobId);
        const currentShot = current?.shots.find((item) => item.id === claimed.shotId);
        if (!current || !currentShot) return;
        currentShot.falRequestId = submitted.requestId;
        currentShot.falSubmittedAt = new Date().toISOString();
        currentShot.error = undefined;
        if (current.lockedShotId === claimed.shotId) {
          current.lockUntil = undefined;
          current.lockedShotId = undefined;
        }
      });
      return advanceSnapshot(jobId);
    }

    const checked = await checkFalShot({
      model,
      requestId: claimed.requestId ?? "",
      submittedAt: claimed.submittedAt,
    });
    if (checked.state === "pending") {
      await updateStore((draft) => {
        const current = draft.jobs.find((item) => item.id === jobId);
        if (!current || current.lockedShotId !== claimed.shotId) return;
        current.lockUntil = undefined;
        current.lockedShotId = undefined;
      });
      return advanceSnapshot(jobId);
    }
    if (checked.state === "failed") {
      await failShot(jobId, claimed.shotId, checked.message);
      return advanceSnapshot(jobId);
    }

    const mime = checked.mime.startsWith("image/") ? checked.mime : "image/jpeg";
    let stored = false;
    try {
      writeShotResult(jobId, claimed.shotId, checked.bytes, mime);
      stored = true;
    } catch (error) {
      console.error(error instanceof Error ? error.message : "shot write failed");
    }
    const resultUrl = checked.url && allowedResultUrl(checked.url) ? checked.url : undefined;
    if (!stored && !resultUrl) {
      throw new FalRequestError("Не удалось сохранить кадр.");
    }
    const costRub = rubFromUsd(checked.usd ?? 0, usdRubRate());
    await updateStore((draft) => {
      const current = draft.jobs.find((item) => item.id === jobId);
      const currentShot = current?.shots.find((item) => item.id === claimed.shotId);
      if (!current || !currentShot) return;
      currentShot.ready = true;
      currentShot.error = undefined;
      if (resultUrl) currentShot.resultUrl = resultUrl;
      currentShot.costRub = costRub;
      current.providerCostRub = Math.round(((current.providerCostRub ?? 0) + costRub) * 100) / 100;
      if (current.lockedShotId === claimed.shotId) {
        current.lockUntil = undefined;
        current.lockedShotId = undefined;
      }
      if (current.shots.every((item) => item.ready)) finishJob(draft, current);
    });
    const saved = await snapshotJob(jobId);
    const readyShot = saved?.shots.find((item) => item.id === claimed.shotId && item.ready);
    if (saved && readyShot) {
      let email: string | null = null;
      if (saved.userId) {
        try {
          email = (await readStore()).users.find((user) => user.id === saved.userId)?.email ?? null;
        } catch {
          email = null;
        }
      }
      await recordGeneration({
        jobId: saved.id,
        shotId: readyShot.id,
        templateSlug: saved.templateSlug,
        userId: saved.userId,
        email,
      });
    }
  } catch (error) {
    if (!(error instanceof FalRequestError)) {
      console.error(error instanceof Error ? error.message : "shot failed");
    }
    const message = error instanceof FalRequestError ? error.message : "Не получилось собрать кадр.";
    await failShot(jobId, claimed.shotId, message);
  }

  return advanceSnapshot(jobId);
}

async function snapshotJob(jobId: string): Promise<Job | undefined> {
  return updateStore((draft) => draft.jobs.find((item) => item.id === jobId));
}

async function advanceSnapshot(jobId: string): Promise<AdvanceResult | null> {
  return updateStore((draft) => {
    const job = draft.jobs.find((item) => item.id === jobId);
    if (!job) return null;
    if (job.shots.every((shot) => shotSettled(shot)) && job.status === "queued") {
      finishJob(draft, job);
    }
    return { status: job.status, done: countReady(job), total: job.shots.length, message: job.error };
  });
}

async function failShot(jobId: string, shotId: string, message: string): Promise<void> {
  deleteShotResult(jobId, shotId);
  await updateStore((draft) => {
    const job = draft.jobs.find((item) => item.id === jobId);
    const shot = job?.shots.find((item) => item.id === shotId);
    if (!job || !shot) return;
    shot.error = message;
    shot.resultUrl = undefined;
    shot.falRequestId = undefined;
    shot.falSubmittedAt = undefined;
    if (job.lockedShotId === shotId) {
      job.lockUntil = undefined;
      job.lockedShotId = undefined;
    }
    const exhausted = job.shots.every((item) => shotSettled(item));
    if (exhausted) finishJob(draft, job);
  });
}

function finishJob(draft: { users: { id: string; tokens: number }[] }, job: Job): void {
  const anyReady = job.shots.some((shot) => shot.ready);
  if (!anyReady) {
    const charged = job.tokensCharged;
    if (charged > 0 && job.userId) {
      const user = draft.users.find((item) => item.id === job.userId);
      if (user) user.tokens += charged;
      job.tokensCharged = 0;
    }
    job.status = "failed";
    job.error = job.shots.find((shot) => shot.error)?.error ?? "Кадр не собрался.";
    if (charged > 0) {
      job.error = `${job.error} Списанные токены вернулись на баланс.`;
    }
    job.lockUntil = undefined;
    job.lockedShotId = undefined;
    return;
  }

  job.status = "ready";
  if (job.shots.some((shot) => !shot.ready)) {
    job.error = "Часть кадров не собралась. Готовые можно скачать, остальные в этот набор не вошли.";
  }
  job.lockUntil = undefined;
  job.lockedShotId = undefined;
}

async function sourcesForJob(job: Job): Promise<{ bytes: Buffer; mime: string; url?: string }[]> {
  const urls = (job.sourceUrls ?? []).filter((url) => allowedResultUrl(url));
  const expected = Math.max(job.sourceFiles?.length ?? 0, 1);
  if (urls.length >= expected) {
    return urls.map((url) => ({ bytes: Buffer.alloc(0), mime: "image/jpeg", url }));
  }
  let local: { mime: string; bytes: Buffer }[] = [];
  try {
    local = readSources(job.id);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "source read failed");
  }
  if (local.length > 0) {
    return local.map((file, index) => ({ ...file, url: urls[index] }));
  }
  const remote: { bytes: Buffer; mime: string; url: string }[] = [];
  for (const url of urls) {
    const image = await fetchAllowedFalImage(url);
    if (image) remote.push({ ...image, url });
  }
  if (remote.length > 0) {
    try {
      writeSources(job.id, remote);
    } catch (error) {
      console.error(error instanceof Error ? error.message : "source cache failed");
    }
  }
  return remote;
}

export function falModelOrNull(value: string | undefined): FalModelId | null {
  if (value === "nano-banana" || value === "nano-banana-2" || value === "nano-banana-pro") return value;
  return null;
}
