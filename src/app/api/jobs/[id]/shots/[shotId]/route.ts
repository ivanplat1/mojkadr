import { NextResponse } from "next/server";

import { deleteJobFiles, deleteShotResult, readShotResult } from "@/lib/job-files";
import { forgetJob, loadJobForViewer, rememberJob } from "@/lib/load-job";
import { buildMarkedSvg, pendingShotSvg } from "@/lib/marked-image";
import { canAccessJob } from "@/lib/ownership";
import { buildPreviewSvg } from "@/lib/preview";
import { fetchAllowedFalImage } from "@/lib/remote-image";
import { assertSameOrigin, checkRateLimit, clientKey } from "@/lib/security";
import { updateStore, type Job } from "@/lib/store";
import { displaySceneAge } from "@/lib/scene-age";
import { readViewer } from "@/lib/viewer";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string; shotId: string }> };

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function safeSlugPart(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "kadr";
}

function shotNumber(shots: { id: string }[], shotId: string): number {
  const index = shots.findIndex((item) => item.id === shotId);
  return index >= 0 ? index + 1 : 1;
}

function svgShot(body: string, filename: string, download: boolean): NextResponse {
  return new NextResponse(body, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
    },
  });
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

  const fileBase = `${safeSlugPart(job.templateSlug)}-${shotNumber(job.shots, shot.id)}`;
  try {
    if (job.provider === "fal") {
      const result = readShotResult(job.id, shot.id) ?? (shot.resultUrl ? await fetchAllowedFalImage(shot.resultUrl) : null);
      if (!result) return svgShot(pendingShotSvg(displaySceneAge(shot.title, job.refine?.age)), `${fileBase}.svg`, wantDownload || wantClean);
      if (!wantClean && job.watermark) {
        return svgShot(buildMarkedSvg(result.bytes, result.mime), `${fileBase}.svg`, wantDownload);
      }
      const filename = `${fileBase}.jpg`;
      return new NextResponse(new Uint8Array(result.bytes), {
        headers: {
          "Content-Type": result.mime.startsWith("image/") ? result.mime : "image/jpeg",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Content-Disposition": disposition(filename),
        },
      });
    }
  } catch (error) {
    console.error(error);
    return svgShot(pendingShotSvg(displaySceneAge(shot.title, job.refine?.age)), `${fileBase}.svg`, false);
  }

  const svg = buildPreviewSvg({
    title: displaySceneAge(job.templateTitle, job.refine?.age),
    shotTitle: displaySceneAge(shot.title, job.refine?.age),
    seed: shot.seed,
    watermark: wantClean ? false : job.watermark,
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

export async function DELETE(request: Request, context: Context) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён политикой безопасности." }, { status: 403 });
  }

  const { id, shotId } = await context.params;
  if (!ID_RE.test(id) || !ID_RE.test(shotId)) {
    return NextResponse.json({ message: "Кадр не найден." }, { status: 404 });
  }

  const viewer = await readViewer();
  const access = { sid: viewer.sid, userId: viewer.user?.id ?? null };
  const loaded = await loadJobForViewer(id);
  if (!loaded || !canAccessJob(loaded, access) || !loaded.shots.some((shot) => shot.id === shotId)) {
    return NextResponse.json({ message: "Кадр не найден." }, { status: 404 });
  }

  const remaining = loaded.shots.filter((shot) => shot.id !== shotId);
  const next: Job | null =
    remaining.length === 0
      ? null
      : {
          ...loaded,
          shots: remaining,
          shotsRev: (loaded.shotsRev ?? 0) + 1,
          ...(loaded.lockedShotId === shotId ? { lockedShotId: undefined, lockUntil: undefined } : {}),
        };

  let storeOk = false;
  try {
    storeOk = await updateStore((draft) => {
      const index = draft.jobs.findIndex((item) => item.id === id);
      if (index === -1) return true;
      if (!canAccessJob(draft.jobs[index], access)) return false;
      if (!next) {
        draft.jobs = draft.jobs.filter((item) => item.id !== id);
        return true;
      }
      draft.jobs[index] = next;
      return true;
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "shot delete failed");
  }

  const cookieOk = next ? await rememberJob(next) : await forgetJob(id);
  if (!storeOk && !cookieOk) {
    return NextResponse.json({ message: "Не получилось удалить кадр." }, { status: 500 });
  }

  try {
    if (next) deleteShotResult(id, shotId);
    else deleteJobFiles(id);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "shot file delete failed");
  }

  return NextResponse.json({ ok: true, removedJob: next === null });
}
