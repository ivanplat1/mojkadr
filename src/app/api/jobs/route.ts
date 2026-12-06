import { randomBytes, randomInt, randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { MAX_FILE_BYTES, validateUpload, type IncomingFile } from "@/lib/input";
import { startErrorMessage } from "@/lib/messages";
import { decideStart } from "@/lib/policy";
import { assertSameOrigin, checkRateLimit, clientKey } from "@/lib/security";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session-cookie";
import { STORE_LIMITS, updateStore, type Session, type Shot } from "@/lib/store";
import { getTemplate } from "@/lib/templates";
import { readViewer } from "@/lib/viewer";

export const runtime = "nodejs";

const MAX_REQUEST_BYTES = MAX_FILE_BYTES * 4 + 2 * 1024 * 1024;
const MAX_FILENAME_LEN = 120;

function ensureSession(sessions: Session[], sid: string): Session {
  const existing = sessions.find((session) => session.id === sid);
  if (existing) return existing;
  const created: Session = { id: sid, userId: null, createdAt: new Date().toISOString() };
  sessions.push(created);
  return created;
}

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён политикой безопасности." }, { status: 403 });
  }

  const provider = process.env.IMAGE_PROVIDER ?? "mock";
  if (provider !== "mock") {
    return NextResponse.json(
      { message: `Провайдер «${provider}» ещё не подключён. Для этого среза оставьте IMAGE_PROVIDER=mock.` },
      { status: 501 },
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return NextResponse.json(
      { message: "Слишком большой запрос. Каждое фото должно быть не больше 8 МБ." },
      { status: 413 },
    );
  }

  const viewer = await readViewer();
  const rateKey = clientKey(request, viewer.sid);
  const limit = viewer.user ? 30 : 5;
  if (!checkRateLimit(viewer.user ? "jobs_auth" : "jobs_guest", rateKey, limit, 60 * 60 * 1000)) {
    return NextResponse.json(
      { message: "Превышен лимит запросов. Попробуйте чуть позже." },
      { status: 429 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ message: "Не удалось прочитать форму." }, { status: 400 });
  }

  const slug = String(form.get("templateSlug") ?? "");
  const template = getTemplate(slug);
  if (!template) {
    return NextResponse.json({ message: "Такого образа нет." }, { status: 404 });
  }

  const requestedMode = String(form.get("mode") ?? "");
  const intent = template.kind === "photoshoot" && requestedMode !== "trial" ? "photoshoot" : "single";
  const consent = form.get("consent") === "on";
  const files = form
    .getAll("photos")
    .filter((item): item is File => item instanceof File && item.size > 0)
    .map(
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

  const createdSid = !viewer.sid;
  const sid = viewer.sid ?? randomBytes(32).toString("hex");

  const decision = decideStart(intent, {
    isAuthenticated: Boolean(viewer.user),
    tokens: viewer.user?.tokens ?? 0,
    trialUsed: viewer.trialUsed,
  });
  if (!decision.ok) {
    return NextResponse.json({ message: startErrorMessage(decision) }, { status: 400 });
  }

  const shotsSource =
    decision.mode === "paid_photoshoot" ? template.shots : template.shots.slice(0, 1);
  if (shotsSource.length !== decision.shotCount) {
    return NextResponse.json({ message: "У образа сломано число кадров." }, { status: 500 });
  }

  const jobId = randomUUID();
  const shots: Shot[] = shotsSource.map((shot) => ({
    id: randomUUID(),
    templateShotId: shot.id,
    title: shot.title,
    seed: randomInt(1, 1_000_000_000),
  }));

  try {
    await updateStore((draft) => {
      const session = ensureSession(draft.sessions, sid);
      if (viewer.user && session.userId && session.userId !== viewer.user.id) {
        throw new Error("Сессия привязана к другому аккаунту.");
      }
      if (viewer.user) session.userId = viewer.user.id;

      if (draft.jobs.length >= STORE_LIMITS.maxJobs) {
        throw new Error("STORE_LIMIT");
      }

      if (viewer.user) {
        const ownerJobs = draft.jobs.filter((job) => job.userId === viewer.user?.id).length;
        if (ownerJobs >= STORE_LIMITS.maxJobsPerOwner) {
          throw new Error("OWNER_LIMIT");
        }
      }

      const freshTrial = draft.jobs.some((job) => job.sessionId === sid && job.mode === "trial_photo");
      if (decision.mode === "trial_photo" && freshTrial) {
        throw new Error("TRIAL_RACE");
      }

      if (decision.tokensToCharge > 0) {
        const user = draft.users.find((item) => item.id === viewer.user?.id);
        if (!user || user.tokens < decision.tokensToCharge) {
          throw new Error("TOKENS");
        }
        user.tokens -= decision.tokensToCharge;
      }

      draft.jobs.push({
        id: jobId,
        sessionId: sid,
        userId: viewer.user?.id ?? null,
        templateSlug: template.slug,
        templateTitle: template.title,
        mode: decision.mode,
        status: "ready",
        tokensCharged: decision.tokensToCharge,
        watermark: decision.watermark,
        editsUsed: 0,
        shots,
        sourceFiles: files.map((file) => ({ name: file.name, type: file.type, size: file.size })),
        createdAt: new Date().toISOString(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "TRIAL_RACE") {
      return NextResponse.json(
        { message: "Бесплатное фото в этой сессии уже собрано." },
        { status: 400 },
      );
    }
    if (error instanceof Error && error.message === "TOKENS") {
      return NextResponse.json({ message: "Не хватает токенов." }, { status: 400 });
    }
    if (error instanceof Error && error.message === "OWNER_LIMIT") {
      return NextResponse.json(
        { message: "В галерее достигнут лимит результатов прототипа. Удалите лишние кадры и повторите." },
        { status: 400 },
      );
    }
    if (error instanceof Error && error.message === "STORE_LIMIT") {
      return NextResponse.json(
        { message: "Хранилище прототипа заполнено. Попробуйте позже." },
        { status: 503 },
      );
    }
    console.error(error);
    return NextResponse.json({ message: "Не получилось сохранить результат." }, { status: 500 });
  }

  if (createdSid) {
    const { cookies } = await import("next/headers");
    const jar = await cookies();
    jar.set(SESSION_COOKIE, sid, sessionCookieOptions());
  }

  return NextResponse.json({ id: jobId });
}
