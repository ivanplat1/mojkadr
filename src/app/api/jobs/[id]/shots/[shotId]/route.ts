import { NextResponse } from "next/server";

import { readShotResult } from "@/lib/job-files";
import { loadJobForViewer } from "@/lib/load-job";
import { buildMarkedSvg, pendingShotSvg } from "@/lib/marked-image";
import { canAccessJob } from "@/lib/ownership";
import { buildPreviewSvg } from "@/lib/preview";
import { fetchAllowedFalImage } from "@/lib/remote-image";
import { checkRateLimit, clientKey } from "@/lib/security";
import { readViewer } from "@/lib/viewer";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string; shotId: string }> };

function safeSlugPart(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "kadr";
}

function shotNumber(shots: { id: string }[], shotId: string): number {
  const index = shots.findIndex((item) => item.id === shotId);
  return index >= 0 ? index + 1 : 1;
}

export async function GET(request: Request, context: Context) {
  const { id, shotId } = await context.params;
  const variant = new URL(request.url).searchParams.get("variant");
  const viewer = await readViewer();
  const rateKey = viewer.user ? `user:${viewer.user.id}` : clientKey(request, viewer.sid);
  if (!checkRateLimit("shot_preview", rateKey, 120, 10 * 60 * 1000, 2_000)) {
    return NextResponse.json({ message: "Превышен лимит запросов. Попробуйте чуть позже." }, { status: 429 });
  }

  const job = await loadJobForViewer(id);
  const viewerAccess = { sid: viewer.sid, userId: viewer.user?.id ?? null };
  if (!job || !canAccessJob(job, viewerAccess)) {
    return NextResponse.json({ message: "Результат не найден." }, { status: 404 });
  }
  if (job.userId !== null && viewerAccess.userId !== job.userId) {
    return NextResponse.json({ message: "Результат не найден." }, { status: 404 });
  }
  if (job.userId === null && (!viewerAccess.sid || job.sessionId !== viewerAccess.sid)) {
    return NextResponse.json({ message: "Результат не найден." }, { status: 404 });
  }

  const shot = job.shots.find((item) => item.id === shotId);
  if (!shot) {
    return NextResponse.json({ message: "Кадр не найден." }, { status: 404 });
  }

  const wantClean = variant === "clean";
  const wantDownload = new URL(request.url).searchParams.get("download") === "1";
  const disposition = (filename: string) =>
    wantClean || wantDownload ? `attachment; filename="${filename}"` : "inline";
  if (wantClean && job.watermark) {
    return NextResponse.json(
      { message: "Без водяного знака этот кадр откроется после входа." },
      { status: 403 },
    );
  }

  if (job.provider === "fal") {
    const result = readShotResult(job.id, shot.id) ?? (shot.resultUrl ? await fetchAllowedFalImage(shot.resultUrl) : null);
    if (!result) {
      const pending = pendingShotSvg(shot.title);
      return new NextResponse(pending, {
        headers: {
          "Content-Type": "image/svg+xml; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          "Content-Disposition": disposition(`${safeSlugPart(job.templateSlug)}-${shotNumber(job.shots, shot.id)}.svg`),
        },
      });
    }
    if (!wantClean && job.watermark) {
      const sparse = job.mode === "trial_photo" && job.editsUsed === 0;
      const svg = buildMarkedSvg(result.bytes, result.mime, sparse);
      const markedName = `${safeSlugPart(job.templateSlug)}-${shotNumber(job.shots, shot.id)}.svg`;
      return new NextResponse(svg, {
        headers: {
          "Content-Type": "image/svg+xml; charset=utf-8",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Content-Disposition": disposition(markedName),
        },
      });
    }
    const filename = `${safeSlugPart(job.templateSlug)}-${shotNumber(job.shots, shot.id)}.jpg`;
    return new NextResponse(new Uint8Array(result.bytes), {
      headers: {
        "Content-Type": result.mime.startsWith("image/") ? result.mime : "image/jpeg",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": disposition(filename),
      },
    });
  }

  const svg = buildPreviewSvg({
    title: job.templateTitle,
    shotTitle: shot.title,
    seed: shot.seed,
    watermark: wantClean ? false : job.watermark,
    sparseWatermark: job.mode === "trial_photo" && job.editsUsed === 0 && job.watermark && !wantClean,
    version: job.editsUsed,
  });

  const filename = `${safeSlugPart(job.templateSlug)}-${shotNumber(job.shots, shot.id)}.svg`;

  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "Content-Disposition": disposition(filename),
    },
  });
}
