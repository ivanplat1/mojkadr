import { NextResponse } from "next/server";

import { rememberAccount } from "@/lib/account-session";
import { advanceJob } from "@/lib/generate-job";
import {
  GENERATE_GLOBAL_RATE_LIMIT,
  GENERATE_RATE_LIMIT,
  GENERATE_RATE_WINDOW_MS,
} from "@/lib/generate-rate";
import { loadJobForViewer, rememberJob } from "@/lib/load-job";
import { canAccessJob } from "@/lib/ownership";
import { assertSameOrigin, checkRateLimit, clientKey } from "@/lib/security";
import { readStore } from "@/lib/store";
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
  if (!checkRateLimit("generate", rateKey, GENERATE_RATE_LIMIT, GENERATE_RATE_WINDOW_MS, GENERATE_GLOBAL_RATE_LIMIT)) {
    return NextResponse.json({ message: "Превышен лимит запросов. Попробуйте чуть позже." }, { status: 429 });
  }

  const job = await loadJobForViewer(id);
  if (!job || !canAccessJob(job, { sid: viewer.sid, userId: viewer.user?.id ?? null })) {
    return NextResponse.json({ message: "Результат не найден." }, { status: 404 });
  }
  if (job.provider !== "fal") {
    return NextResponse.json({ status: "ready", done: job.shots.length, total: job.shots.length });
  }

  const result = await advanceJob(id);
  if (!result) return NextResponse.json({ message: "Результат не найден." }, { status: 404 });
  const updated = (await readStore()).jobs.find((item) => item.id === id);
  if (updated) await rememberJob(updated);
  if (viewer.user && viewer.sid) await rememberAccount(viewer.user.id, viewer.sid);
  return NextResponse.json(result);
}
