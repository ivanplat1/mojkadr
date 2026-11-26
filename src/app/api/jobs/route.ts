import { randomInt, randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { validateUpload, type IncomingFile } from "@/lib/input";
import { startErrorMessage } from "@/lib/messages";
import { decideStart } from "@/lib/policy";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session-cookie";
import { updateStore, type Session, type Shot } from "@/lib/store";
import { getTemplate } from "@/lib/templates";
import { readViewer } from "@/lib/viewer";

export const runtime = "nodejs";

function ensureSession(sessions: Session[], sid: string): Session {
  const existing = sessions.find((session) => session.id === sid);
  if (existing) return existing;
  const created: Session = { id: sid, userId: null, createdAt: new Date().toISOString() };
  sessions.push(created);
  return created;
}

export async function POST(request: Request) {
  const provider = process.env.IMAGE_PROVIDER ?? "mock";
  if (provider !== "mock") {
    return NextResponse.json(
      { message: `Провайдер «${provider}» ещё не подключён. Для этого среза оставьте IMAGE_PROVIDER=mock.` },
      { status: 501 },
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
    .map((file): IncomingFile => ({ name: file.name, type: file.type, size: file.size }));

  const uploadError = validateUpload(files, template.input, consent);
  if (uploadError) {
    return NextResponse.json({ message: uploadError }, { status: 400 });
  }

  const viewer = await readViewer();
  let sid = viewer.sid;
  if (!sid) {
    sid = randomUUID();
    const { cookies } = await import("next/headers");
    const jar = await cookies();
    jar.set(SESSION_COOKIE, sid, sessionCookieOptions());
  }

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
    console.error(error);
    return NextResponse.json({ message: "Не получилось сохранить результат." }, { status: 500 });
  }

  return NextResponse.json({ id: jobId });
}
