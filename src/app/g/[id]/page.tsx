import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { JobActions } from "@/components/job-actions";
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

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">{formatWhen(job.createdAt)}</p>
        <h1>{job.templateTitle}</h1>
        <p className="lede">
          {job.mode === "paid_photoshoot"
            ? `Набор готов. Списано ${formatTokens(job.tokensCharged)}.`
            : job.mode === "paid_photo"
              ? `Кадр готов. Списано ${formatTokens(job.tokensCharged)}.`
              : "Пробный кадр. Это макет, не перенос лица."}
        </p>
      </header>

      {job.watermark && !viewer.user ? (
        <p className="warn">
          На кадре водяной знак. Он не исчезнет, если закрыть страницу: войдите с этой же сессии, и мы откроем
          скачивание. Новым аккаунтам ещё начисляется {formatTokens(TOKENS.welcome)}.
          {editsLeft > 0
            ? ` До входа можно собрать ещё ${editsLeft === 1 ? "один вариант" : "два варианта"}.`
            : " Бесплатные варианты закончились."}
        </p>
      ) : null}
      {job.watermark && viewer.user ? (
        <p className="warn">
          В этом аккаунте чистое пробное фото уже открывали. Этот кадр остаётся с водяным знаком. Следующий образ
          списывает токены.
        </p>
      ) : null}

      <div className="shot-grid">
        {job.shots.map((shot) => (
          <figure key={shot.id}>
            <img src={`/api/jobs/${job.id}/shots/${shot.id}`} alt={shot.title} />
            <figcaption>{shot.title}</figcaption>
          </figure>
        ))}
      </div>

      <JobActions
        jobId={job.id}
        watermark={job.watermark}
        loggedIn={Boolean(viewer.user)}
        mode={job.mode}
        editsUsed={job.editsUsed}
        shots={job.shots.map((shot) => ({ id: shot.id, title: shot.title }))}
        returnPath={`/g/${job.id}`}
      />
      <p>
        <Link href="/gallery">В галерею</Link>
      </p>
    </>
  );
}
