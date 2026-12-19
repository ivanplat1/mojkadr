import { randomInt, randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { advanceJob } from "@/lib/generate-job";
import { readSources } from "@/lib/job-files";
import { loadJobForViewer, rememberJob } from "@/lib/load-job";
import { editErrorMessage, familyModelHold } from "@/lib/messages";
import { canAccessJob } from "@/lib/ownership";
import { decideEdit } from "@/lib/policy";
import { allowedResultUrl } from "@/lib/provider-config";
import { assertSameOrigin, checkRateLimit, clientKey } from "@/lib/security";
import { readStore, updateStore, type Job } from "@/lib/store";
import { getTemplate } from "@/lib/templates";
import { BLOCKED_ACCOUNT_MESSAGE } from "@/lib/user-moderation";
import { readViewer } from "@/lib/viewer";

export const runtime = "nodejs";
export const maxDuration = 120;

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён политикой безопасности." }, { status: 403 });
  }

  const { id } = await context.params;
  const viewer = await readViewer();
  if (viewer.blocked) {
    return NextResponse.json({ message: BLOCKED_ACCOUNT_MESSAGE }, { status: 403 });
  }

  const rateKey = viewer.user ? `user:${viewer.user.id}` : clientKey(request, viewer.sid);
  if (!checkRateLimit("edit", rateKey, 15, 10 * 60 * 1000, 150)) {
    return NextResponse.json({ message: "Слишком много запросов. Попробуйте позже." }, { status: 429 });
  }

  const loaded = await loadJobForViewer(id);
  if (!loaded) {
    return NextResponse.json({ message: "Результат не найден." }, { status: 404 });
  }

  try {
    const result = await updateStore((draft) => {
      const job = draft.jobs.find((item) => item.id === id);
      if (!job || !canAccessJob(job, { sid: viewer.sid, userId: viewer.user?.id ?? null })) {
        return { status: 404 as const, message: "Результат не найден.", job: null as Job | null };
      }
      const familyHold =
        job.provider === "fal"
          ? familyModelHold(getTemplate(job.templateSlug)?.audience ?? "self", Boolean(job.childPhotoAt))
          : null;
      if (familyHold) {
        return { status: 400 as const, message: familyHold, job: null as Job | null };
      }
      const decision = decideEdit(job);
      if (!decision.ok) {
        return { status: 400 as const, message: editErrorMessage(decision.reason), job: null as Job | null };
      }
      const shot = job.shots.find((item) => item.ready || item.resultUrl) ?? job.shots[0];
      if (!shot) return { status: 500 as const, message: "У пробного фото нет кадра.", job: null as Job | null };
      if ((!job.sourceUrls || job.sourceUrls.length === 0) && loaded.sourceUrls && loaded.sourceUrls.length > 0) {
        job.sourceUrls = loaded.sourceUrls;
      }
      const hasRemoteSource = job.sourceUrls?.some((url) => allowedResultUrl(url)) ?? false;
      if (job.provider === "fal" && readSources(job.id).length === 0 && !hasRemoteSource) {
        return { status: 400 as const, message: "Исходное фото уже удалено. Соберите кадр заново.", job: null as Job | null };
      }
      if (job.provider === "fal") {
        for (const item of job.shots) {
          if (!item.ready && !item.resultUrl && !item.falRequestId) item.attempts = 1;
        }
        const base = shot.title.replace(/ · \d+$/, "");
        const siblings = job.shots.filter((item) => item.templateShotId === shot.templateShotId).length;
        job.shots.push({
          id: randomUUID(),
          templateShotId: shot.templateShotId,
          title: `${base} · ${siblings + 1}`,
          seed: randomInt(1, 1_000_000_000),
        });
        job.status = "queued";
        job.error = undefined;
        job.lockUntil = undefined;
        job.lockedShotId = undefined;
      }
      job.editsUsed += 1;
      return { status: 200 as const, message: "Готово.", job };
    });
    if (result.status === 200 && result.job?.provider === "fal") {
      await advanceJob(id);
      const updated = (await readStore()).jobs.find((item) => item.id === id);
      if (updated) await rememberJob(updated);
    } else if (result.job) {
      await rememberJob(result.job);
    }
    return NextResponse.json({ message: result.message }, { status: result.status });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ message: "Не получилось собрать новый вариант." }, { status: 500 });
  }
}
