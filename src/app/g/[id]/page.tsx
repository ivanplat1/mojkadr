import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { JobActions } from "@/components/job-actions";
import { JobProgress } from "@/components/job-progress";
import { ShotPhotos } from "@/components/shot-photos";
import { formatWhen } from "@/lib/format";
import { readShotResult } from "@/lib/job-files";
import { loadJobForViewer } from "@/lib/load-job";
import { displaySceneAge } from "@/lib/scene-age";
import { FREE_FRAMES_GONE_MESSAGE, resultLede } from "@/lib/messages";
import { TOKENS } from "@/lib/policy";
import { readViewer } from "@/lib/viewer";
import { formatTokens } from "@/lib/words";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "Результат" };

export default async function ResultPage({ params }: Props) {
  const { id } = await params;
  const viewer = await readViewer();
  const job = await loadJobForViewer(id);
  if (!job) notFound();

  const editsLeft = TOKENS.freeEdits - job.editsUsed;
  const pending = job.status === "queued";
  const failed = job.status === "failed";
  const readyShots = job.shots.filter((shot) => {
    if (job.provider !== "fal") return true;
    if (!shot.ready) return false;
    if (shot.resultUrl) return true;
    try {
      return Boolean(readShotResult(job.id, shot.id));
    } catch {
      return false;
    }
  });

  return (
    <div className="container" style={{ paddingBottom: 56 }}>
      <header className="page-hero">
        <nav className="breadcrumbs" aria-label="Хлебные крошки">
          <Link href="/">Главная</Link>
          <span>/</span>
          <Link href="/gallery">Галерея</Link>
          <span>/</span>
          <span>{displaySceneAge(job.templateTitle, job.refine?.age)}</span>
        </nav>
        <p className="page-eyebrow">{formatWhen(job.createdAt)}</p>
        <h1 className="page-title">{displaySceneAge(job.templateTitle, job.refine?.age)}</h1>
        <p className="page-lede">
          {resultLede({
            status: job.status,
            error: job.error,
            mode: job.mode,
            tokensCharged: job.tokensCharged,
            loggedIn: Boolean(viewer.user),
            watermark: job.watermark,
          })}
        </p>
      </header>

      {job.watermark && !viewer.user ? (
        <div className="alert alert-warn">
          <p>
            На кадре стоит водяной знак. Он не исчезнет, если закрыть страницу: войдите с этой же сессии, и мы откроем
            чистое скачивание.{" "}
            {viewer.freeFramesClosed
              ? FREE_FRAMES_GONE_MESSAGE
              : `После ссылки или кода из письма начисляется ${formatTokens(TOKENS.welcome)}.`}
            {editsLeft > 0
              ? ` До входа можно собрать ещё ${editsLeft === 1 ? "один вариант" : "два варианта"}.`
              : " Бесплатные варианты закончились."}
          </p>
        </div>
      ) : null}

      {job.watermark && viewer.user ? (
        <div className="alert alert-warn">
          <p>
            В этом аккаунте чистое пробное фото уже открывали. Этот кадр остаётся с водяным знаком. Следующий образ
            списывает токены.
          </p>
        </div>
      ) : null}

      {pending ? <JobProgress jobId={job.id} total={job.shots.length} ready={readyShots.length} /> : null}
      {failed ? (
        <div className="alert alert-error">
          <p>{job.error ?? "Кадр не собрался."}</p>
        </div>
      ) : null}
      {!failed && job.error ? (
        <div className="alert alert-warn">
          <p>{job.error}</p>
        </div>
      ) : null}

      {readyShots.length > 0 ? (
        <ShotPhotos
          shots={readyShots.map((shot) => ({
            src: `/api/jobs/${job.id}/shots/${shot.id}?mark=${job.watermark ? "1" : "0"}`,
            title: displaySceneAge(shot.title, job.refine?.age),
            clean: !job.watermark,
          }))}
        />
      ) : null}

      <JobActions
        jobId={job.id}
        watermark={job.watermark}
        loggedIn={Boolean(viewer.user)}
        mode={job.mode}
        editsUsed={job.editsUsed}
        readyCount={readyShots.length}
        returnPath={`/g/${job.id}`}
        variantRunning={pending && job.editsUsed > 0}
      />
    </div>
  );
}
