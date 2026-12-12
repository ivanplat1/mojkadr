import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { JobActions } from "@/components/job-actions";
import { JobProgress } from "@/components/job-progress";
import { ShotPhotos } from "@/components/shot-photos";
import { formatWhen } from "@/lib/format";
import { canAccessJob } from "@/lib/ownership";
import { TOKENS } from "@/lib/policy";
import { readStore } from "@/lib/store";
import { readViewer } from "@/lib/viewer";
import { formatTokens } from "@/lib/words";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "Результат" };

export default async function ResultPage({ params }: Props) {
  const { id } = await params;
  const viewer = await readViewer();
  const job = readStore().jobs.find((item) => item.id === id);
  if (!job || !canAccessJob(job, { sid: viewer.sid, userId: viewer.user?.id ?? null })) notFound();

  const editsLeft = TOKENS.freeEdits - job.editsUsed;
  const pending = job.status === "queued";
  const failed = job.status === "failed";
  const readyShots = job.shots.filter((shot) => job.provider !== "fal" || shot.ready);

  return (
    <div className="container" style={{ paddingBottom: 56 }}>
      <header className="page-hero">
        <nav className="breadcrumbs" aria-label="Хлебные крошки">
          <Link href="/">Главная</Link>
          <span>/</span>
          <Link href="/gallery">Галерея</Link>
          <span>/</span>
          <span>{job.templateTitle}</span>
        </nav>
        <p className="page-eyebrow">{formatWhen(job.createdAt)}</p>
        <h1 className="page-title">{job.templateTitle}</h1>
        <p className="page-lede">
          {pending
            ? "Кадр собирается. Страницу можно не закрывать."
            : failed
              ? (job.error ?? "Кадр не собрался.")
              : job.mode === "paid_photoshoot"
                ? `Фотосессия готова. Списано ${formatTokens(job.tokensCharged)}.`
                : job.mode === "paid_photo"
                  ? `Кадр готов. Списано ${formatTokens(job.tokensCharged)}.`
                  : "Пробный кадр готов. Вы можете пересобрать вариант или войти, чтобы скачать фото без водяного знака."}
        </p>
      </header>

      {job.watermark && !viewer.user ? (
        <div className="alert alert-warn">
          <p>
            На кадре стоит водяной знак. Он не исчезнет, если закрыть страницу: войдите с этой же сессии, и мы откроем
            чистое скачивание. После кода из письма первым аккаунтам начисляется {formatTokens(TOKENS.welcome)}.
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

      {pending ? <JobProgress jobId={job.id} total={job.shots.length} /> : null}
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
            src: `/api/jobs/${job.id}/shots/${shot.id}`,
            title: shot.title,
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
        shots={job.shots.map((shot) => ({ id: shot.id, title: shot.title }))}
        returnPath={`/g/${job.id}`}
      />

      <p style={{ marginTop: 24 }}>
        <Link className="btn btn-outline" href="/gallery">
          ← Вернуться в галерею
        </Link>
      </p>
    </div>
  );
}
