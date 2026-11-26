import type { Metadata } from "next";
import Link from "next/link";

import { formatWhen } from "@/lib/format";
import { readStore } from "@/lib/store";
import { readViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Галерея" };

export default async function GalleryPage() {
  const viewer = await readViewer();
  const jobs = readStore()
    .jobs.filter((job) => {
      if (viewer.user && job.userId === viewer.user.id) return true;
      if (viewer.sid && job.sessionId === viewer.sid) return true;
      return false;
    })
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Сохранённое</p>
        <h1>Галерея</h1>
        <p className="lede">Сюда попадают и пробный кадр с водяным знаком, и оплаченные наборы. Ничего не нужно сохранять вручную.</p>
      </header>
      {jobs.length === 0 ? (
        <p>
          Пока пусто. <Link href="/templates">Выберите образ</Link>.
        </p>
      ) : (
        <div className="grid">
          {jobs.map((job) => {
            const cover = job.shots[0];
            return (
              <Link className="card" key={job.id} href={`/g/${job.id}`}>
                {cover ? <img src={`/api/jobs/${job.id}/shots/${cover.id}`} alt="" /> : null}
                <h3>{job.templateTitle}</h3>
                <p>
                  {formatWhen(job.createdAt)}
                  {job.watermark ? " · водяной знак" : ""}
                  {job.mode === "paid_photoshoot" ? " · 6 фото" : ""}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
