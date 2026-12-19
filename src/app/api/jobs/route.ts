import { randomBytes, randomInt, randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { uploadFalSource } from "@/lib/fal";
import { rememberAccount } from "@/lib/account-session";
import { deleteJobFiles, writeSources } from "@/lib/job-files";
import { MAX_FILE_BYTES, validateUpload, type IncomingFile } from "@/lib/input";
import { rememberJob } from "@/lib/load-job";
import { familyModelHold, FREE_FRAMES_GONE_MESSAGE, HIDDEN_LOOK_MESSAGE, startErrorMessage } from "@/lib/messages";
import { hashSessionId } from "@/lib/password";
import {
  TRIAL_REUSE_CHECK_DISABLED,
  decideStart,
  parseBuyerShotCount,
  parseChosenShot,
  photoshootRangeMessage,
  photoshootShotList,
  photoshootUsesSeries,
} from "@/lib/policy";
import {
  freeFrameDailyLimit,
  freeFramesGrantedToday,
  trialAttemptSpent,
  trialBlock,
  trialClientId,
} from "@/lib/spend-guards";
import {
  PayloadTooLargeError,
  assertSameOrigin,
  checkRateLimit,
  clientKey,
  readFormDataWithLimit,
} from "@/lib/security";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session-cookie";
import { STORE_LIMITS, updateStore, type Job, type Session, type Shot } from "@/lib/store";
import { allowedResultUrl, readProviderConfig } from "@/lib/provider-config";
import { parseRefinement, refinementForJob, withoutVisitorAge } from "@/lib/refinements";
import { loadTemplate } from "@/lib/live-catalog";
import { isPublicTemplate } from "@/lib/templates";
import { displaySceneAge } from "@/lib/scene-age";
import { lookAsksAge } from "@/lib/templates";
import { BLOCKED_ACCOUNT_MESSAGE, userIsBlocked } from "@/lib/user-moderation";
import { readViewer } from "@/lib/viewer";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Room for more than fifteen photos so an oversized family is refused by count, not by size. */
const MAX_REQUEST_BYTES = MAX_FILE_BYTES * 16 + 2 * 1024 * 1024;
const MAX_FILENAME_LEN = 120;

function isHeic(file: IncomingFile): boolean {
  const name = file.name.toLowerCase();
  return file.type === "image/heic" || file.type === "image/heif" || name.endsWith(".heic") || name.endsWith(".heif");
}

function mimeOf(file: File): string {
  if (file.type === "image/png" || file.type === "image/webp" || file.type === "image/jpeg") return file.type;
  const name = file.name.toLowerCase();
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

function ensureSession(sessions: Session[], sidHash: string): Session {
  const existing = sessions.find((session) => session.id === sidHash);
  if (existing) return existing;
  const created: Session = { id: sidHash, userId: null, createdAt: new Date().toISOString() };
  sessions.push(created);
  return created;
}

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён политикой безопасности." }, { status: 403 });
  }

  const provider = readProviderConfig();
  if (provider.provider === "invalid") {
    return NextResponse.json({ message: provider.message }, { status: 501 });
  }
  if (provider.provider === "fal" && !provider.hasKey) {
    return NextResponse.json(
      { message: "Ключ fal.ai ещё не подключён. Сборка кадра начнётся, когда ключ будет в настройках сервиса." },
      { status: 503 },
    );
  }

  const viewer = await readViewer();
  if (viewer.blocked) {
    return NextResponse.json({ message: BLOCKED_ACCOUNT_MESSAGE }, { status: 403 });
  }
  const rateKey = viewer.user ? `user:${viewer.user.id}` : clientKey(request, viewer.sid);
  const perKeyLimit = viewer.user ? 30 : 5;
  const globalLimit = viewer.user ? 300 : 60;
  if (!checkRateLimit(viewer.user ? "jobs_auth" : "jobs_guest", rateKey, perKeyLimit, 60 * 60 * 1000, globalLimit)) {
    return NextResponse.json(
      { message: "Превышен лимит запросов. Попробуйте чуть позже." },
      { status: 429 },
    );
  }

  let form: FormData;
  try {
    form = await readFormDataWithLimit(request, MAX_REQUEST_BYTES);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return NextResponse.json(
        { message: "Слишком большой запрос. Каждое фото должно быть не больше 8 МБ." },
        { status: 413 },
      );
    }
    return NextResponse.json({ message: "Не удалось прочитать форму." }, { status: 400 });
  }

  const slug = String(form.get("templateSlug") ?? "");
  const template = await loadTemplate(slug);
  if (!template) {
    return NextResponse.json({ message: "Такого образа нет." }, { status: 404 });
  }
  if (!isPublicTemplate(template)) {
    return NextResponse.json({ message: HIDDEN_LOOK_MESSAGE }, { status: 404 });
  }

  const requestedMode = String(form.get("mode") ?? "");
  const intent = photoshootUsesSeries(template.kind, requestedMode) ? "photoshoot" : "single";
  const consent = form.get("consent") === "on";
  const offerAccepted = form.get("offer") === "on";
  const transferAccepted = form.get("transfer") === "on";
  const uploads = form.getAll("photos").filter((item): item is File => item instanceof File && item.size > 0);
  const files = uploads.map(
    (file): IncomingFile => ({
      name: file.name.slice(0, MAX_FILENAME_LEN),
      type: file.type,
      size: file.size,
    }),
  );

  const uploadError = validateUpload(files, template.input, consent);
  if (uploadError) {
    return NextResponse.json({ message: uploadError }, { status: 400 });
  }
  const childPhotoConfirmed = template.audience === "family" && consent;
  const familyHold = provider.provider === "fal" ? familyModelHold(template.audience, childPhotoConfirmed) : null;
  if (familyHold) {
    return NextResponse.json({ message: familyHold }, { status: 400 });
  }
  if (provider.provider === "fal" && !offerAccepted) {
    return NextResponse.json({ message: "Нужно принять оферту." }, { status: 400 });
  }
  if (provider.provider === "fal" && !transferAccepted) {
    return NextResponse.json({ message: "Нужно согласие на передачу фото за рубеж." }, { status: 400 });
  }
  if (provider.provider === "fal" && files.some((file) => isHeic(file))) {
    return NextResponse.json(
      { message: "Для сборки моделью пока нужен JPG, PNG или WEBP. HEIC с iPhone сохраните как JPG." },
      { status: 400 },
    );
  }

  const createdRawSid = viewer.sid ? null : randomBytes(32).toString("hex");
  const sidHash = viewer.sid ?? hashSessionId(createdRawSid!);
  const claimId = trialClientId(clientKey(request, sidHash));
  const asksAge = lookAsksAge(template.audience);
  const parsedRefine = parseRefinement(asksAge ? String(form.get("age") ?? "") : "", false, String(form.get("wish") ?? ""));
  if ("error" in parsedRefine) {
    return NextResponse.json({ message: parsedRefine.error }, { status: 400 });
  }
  const lookRefine = asksAge ? parsedRefine : withoutVisitorAge(parsedRefine);
  const refine = refinementForJob(lookRefine);
  if (template.sceneAge && lookRefine.age === undefined) {
    return NextResponse.json({ message: "Укажите возраст целым числом." }, { status: 400 });
  }
  const pro = form.get("pro") === "on";
  if (pro && !viewer.user) {
    return NextResponse.json(
      { message: "Pro-качество доступно после входа и списывает токены." },
      { status: 400 },
    );
  }

  const requestedFrames = intent === "photoshoot" ? parseBuyerShotCount(form.get("shotCount")) : null;
  if (intent === "photoshoot" && requestedFrames === null) {
    return NextResponse.json({ message: photoshootRangeMessage() }, { status: 400 });
  }

  const decision = decideStart(
    intent,
    {
      isAuthenticated: Boolean(viewer.user),
      tokens: viewer.user?.tokens ?? 0,
      trialUsed: viewer.trialUsed,
      freeFramesClosed: viewer.freeFramesClosed,
    },
    pro,
    intent === "photoshoot" && requestedFrames !== null ? requestedFrames : undefined,
  );
  if (!decision.ok) {
    return NextResponse.json({ message: startErrorMessage(decision) }, { status: 400 });
  }

  const chosenShot =
    template.kind === "photoshoot" && decision.mode !== "paid_photoshoot"
      ? parseChosenShot(form.get("shotId"), template.shots)
      : null;
  if (template.kind === "photoshoot" && decision.mode !== "paid_photoshoot" && !chosenShot) {
    return NextResponse.json({ message: "Выберите кадр из этой серии." }, { status: 400 });
  }
  const shotsSource =
    decision.mode === "paid_photoshoot"
      ? photoshootShotList(template.shots, decision.shotCount)
      : chosenShot
        ? [chosenShot]
        : template.shots.slice(0, 1);
  if (shotsSource.length !== decision.shotCount) {
    return NextResponse.json({ message: "У образа сломано число кадров." }, { status: 500 });
  }

  const jobId = randomUUID();
  const useFal = provider.provider === "fal";
  const sourceUrls: string[] = [];
  if (useFal) {
    let stored: { mime: string; bytes: Buffer }[];
    try {
      stored = await Promise.all(
        uploads.map(async (file) => ({
          mime: mimeOf(file),
          bytes: Buffer.from(await file.arrayBuffer()),
        })),
      );
    } catch (error) {
      console.error(error instanceof Error ? error.message : "source read failed");
      return NextResponse.json({ message: "Не удалось сохранить исходное фото." }, { status: 500 });
    }

    try {
      writeSources(jobId, stored);
    } catch (error) {
      console.error(error instanceof Error ? error.message : "source write failed");
      try {
        deleteJobFiles(jobId);
      } catch {
        // The shared copy is the fal URL. A local miss must not hide that failure mode.
      }
    }

    try {
      const uploaded = await Promise.all(
        stored.map(async (file) => {
          const url = await uploadFalSource(file.bytes, file.mime);
          if (!allowedResultUrl(url)) throw new Error("unexpected source url");
          return url;
        }),
      );
      sourceUrls.push(...uploaded);
    } catch (error) {
      console.error(error instanceof Error ? error.message : "source upload failed");
      try {
        deleteJobFiles(jobId);
      } catch {
        // Local cleanup is best-effort once the upload has already failed.
      }
      return NextResponse.json({ message: "Не удалось сохранить исходное фото." }, { status: 500 });
    }
  }

  const shots: Shot[] = shotsSource.map((shot) => ({
    id: randomUUID(),
    templateShotId: shot.id,
    title: displaySceneAge(shot.title, lookRefine.age),
    seed: randomInt(1, 1_000_000_000),
  }));

  const job: Job = {
    id: jobId,
    sessionId: sidHash,
    userId: viewer.user?.id ?? null,
    templateSlug: template.slug,
    templateTitle: displaySceneAge(template.title, lookRefine.age),
    mode: decision.mode,
    status: useFal ? "queued" : "ready",
    tokensCharged: decision.tokensToCharge,
    watermark: decision.watermark,
    editsUsed: 0,
    shots,
    sourceFiles: files.map((file) => ({ name: file.name, type: file.type, size: file.size })),
    ...(sourceUrls.length > 0 ? { sourceUrls } : {}),
    createdAt: new Date().toISOString(),
    ...(refine ? { refine } : {}),
    provider: useFal ? "fal" : "mock",
    ...(useFal
      ? {
          falModel: pro ? "nano-banana-pro" : provider.model === "nano-banana-pro" ? "nano-banana-2" : provider.model,
          transferConsentAt: new Date().toISOString(),
        }
      : {}),
    ...(childPhotoConfirmed ? { childPhotoAt: new Date().toISOString() } : {}),
  };

  let trialError: "TRIAL_USED" | "FREE_FRAMES" | null = null;
  let storedJob = false;
  try {
    await updateStore((draft) => {
      const session = ensureSession(draft.sessions, sidHash);
      if (viewer.user && session.userId && session.userId !== viewer.user.id) {
        throw new Error("Сессия привязана к другому аккаунту.");
      }
      if (viewer.user) session.userId = viewer.user.id;

      if (viewer.user) {
        const ownerJobs = draft.jobs.filter((job) => job.userId === viewer.user?.id).length;
        if (ownerJobs >= STORE_LIMITS.maxJobsPerOwner) {
          throw new Error("OWNER_LIMIT");
        }
      }

      const sessionTrials = draft.jobs.filter(
        (item) => item.sessionId === sidHash && item.userId === null && item.mode === "trial_photo",
      );
      const failedBeforeSend = sessionTrials.some((item) => item.status === "failed" && !trialAttemptSpent(item));
      if (decision.mode === "trial_photo" && !TRIAL_REUSE_CHECK_DISABLED) {
        const claims = draft.trialClaims ?? [];
        const block = trialBlock(claims, claimId);
        if (sessionTrials.some((item) => trialAttemptSpent(item)) || (block === "repeat" && !failedBeforeSend)) {
          if (!claims.some((item) => item.id === claimId)) {
            draft.trialClaims = [...claims, { id: claimId, at: new Date().toISOString(), fal: useFal }];
          }
          trialError = "TRIAL_USED";
          return;
        }
        if (freeFramesGrantedToday(draft) >= freeFrameDailyLimit(draft.freeFrameDailyLimit)) {
          trialError = "FREE_FRAMES";
          return;
        }
        if (!claims.some((item) => item.id === claimId)) {
          draft.trialClaims = [...claims, { id: claimId, at: new Date().toISOString(), fal: useFal }];
        }
      }

      if (viewer.user) {
        const owner = draft.users.find((item) => item.id === viewer.user?.id);
        if (userIsBlocked(owner)) {
          throw new Error("BLOCKED");
        }
      }

      if (decision.tokensToCharge > 0) {
        const user = draft.users.find((item) => item.id === viewer.user?.id);
        if (!user || user.tokens < decision.tokensToCharge) {
          throw new Error("TOKENS");
        }
        user.tokens -= decision.tokensToCharge;
      }

      draft.jobs.push(job);
      storedJob = true;
    });
    if (trialError) {
      if (useFal) deleteJobFiles(jobId);
      const message =
        trialError === "FREE_FRAMES"
          ? FREE_FRAMES_GONE_MESSAGE
          : "Бесплатное фото с этого подключения уже собрано. Войдите, чтобы продолжить за токены.";
      return NextResponse.json({ message }, { status: 400 });
    }
  } catch (error) {
    if (useFal) deleteJobFiles(jobId);
    if (error instanceof Error && error.message === "TRIAL_RACE") {
      return NextResponse.json(
        { message: "Бесплатное фото в этой сессии уже собрано." },
        { status: 400 },
      );
    }
    if (error instanceof Error && error.message === "BLOCKED") {
      return NextResponse.json({ message: BLOCKED_ACCOUNT_MESSAGE }, { status: 403 });
    }
    if (error instanceof Error && error.message === "TOKENS") {
      return NextResponse.json({ message: "Не хватает токенов." }, { status: 400 });
    }
    if (error instanceof Error && error.message === "OWNER_LIMIT") {
      return NextResponse.json(
        { message: "В галерее достигнут лимит сохранённых результатов. Удалите лишние кадры и повторите." },
        { status: 400 },
      );
    }
    console.error(error);
    return NextResponse.json({ message: "Не получилось сохранить результат." }, { status: 500 });
  }

  if (createdRawSid) {
    const { cookies } = await import("next/headers");
    const jar = await cookies();
    jar.set(SESSION_COOKIE, createdRawSid, sessionCookieOptions());
  }
  if (storedJob) await rememberJob(job);
  if (viewer.user) await rememberAccount(viewer.user.id, sidHash);

  return NextResponse.json({ id: jobId });
}
