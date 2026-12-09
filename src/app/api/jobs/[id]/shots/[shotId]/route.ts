import { NextResponse } from "next/server";

import { canAccessJob } from "@/lib/ownership";
import { buildPreviewSvg } from "@/lib/preview";
import { checkRateLimit, clientKey } from "@/lib/security";
import { readStore } from "@/lib/store";
import { readViewer } from "@/lib/viewer";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string; shotId: string }> };

function safeSlugPart(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "shot";
}

export async function GET(request: Request, context: Context) {
  const { id, shotId } = await context.params;
  const variant = new URL(request.url).searchParams.get("variant");
  const viewer = await readViewer();
  const rateKey = viewer.user ? `user:${viewer.user.id}` : clientKey(request, viewer.sid);
  if (!checkRateLimit("shot_preview", rateKey, 120, 10 * 60 * 1000, 2_000)) {
    return NextResponse.json({ message: "Превышен лимит запросов. Попробуйте чуть позже." }, { status: 429 });
  }

  const job = readStore().jobs.find((item) => item.id === id);
  if (!job || !canAccessJob(job, { sid: viewer.sid, userId: viewer.user?.id ?? null })) {
    return NextResponse.json({ message: "Результат не найден." }, { status: 404 });
  }

  const shot = job.shots.find((item) => item.id === shotId);
  if (!shot) {
    return NextResponse.json({ message: "Кадр не найден." }, { status: 404 });
  }

  const wantClean = variant === "clean";
  const soft = new URL(request.url).searchParams.get("soft") === "1";
  if (wantClean && job.watermark) {
    return NextResponse.json(
      { message: "Без водяного знака этот кадр откроется после входа." },
      { status: 403 },
    );
  }

  const svg = buildPreviewSvg({
    title: job.templateTitle,
    shotTitle: shot.title,
    seed: shot.seed,
    watermark: wantClean ? false : job.watermark,
    watermarkOpacity: soft ? 0.34 : undefined,
    version: job.editsUsed,
  });

  const filename = `${safeSlugPart(job.templateSlug)}-${safeSlugPart(shot.templateShotId)}.svg`;

  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "Content-Disposition": wantClean ? `attachment; filename="${filename}"` : "inline",
    },
  });
}
