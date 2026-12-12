"use client";

import { useEffect, useState } from "react";

export function JobProgress({ jobId, total }: { jobId: string; total: number }) {
  const [done, setDone] = useState(0);
  const [note, setNote] = useState("Собираем кадр. Обычно это занимает около минуты.");

  useEffect(() => {
    let stop = false;

    async function tick() {
      if (stop) return;
      try {
        const response = await fetch(`/api/jobs/${jobId}/generate`, { method: "POST" });
        const payload = (await response.json().catch(() => null)) as {
          status?: string;
          done?: number;
          message?: string;
        } | null;
        if (stop) return;
        if (!response.ok || !payload?.status) {
          setNote(payload?.message ?? "Не получилось продолжить сборку. Обновите страницу.");
          return;
        }
        setDone(payload.done ?? 0);
        if (payload.status === "ready" || payload.status === "failed") {
          window.location.reload();
          return;
        }
        setNote(
          total > 1
            ? `Готово ${payload.done ?? 0} из ${total}. Следующий кадр уже собирается.`
            : "Собираем кадр. Обычно это занимает около минуты.",
        );
        window.setTimeout(tick, 1200);
      } catch {
        if (!stop) {
          setNote("Связь прервалась. Обновите страницу, сборка продолжится.");
        }
      }
    }

    void tick();
    return () => {
      stop = true;
    };
  }, [jobId, total]);

  return (
    <div className="alert alert-info">
      <p>
        {note}
        {total > 1 ? ` Сейчас ${done} из ${total}.` : ""}
      </p>
    </div>
  );
}
