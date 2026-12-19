"use client";

import { useEffect, useState } from "react";

import { GENERATE_POLL_MS } from "@/lib/generate-rate";

function progressNote(done: number, total: number): string {
  if (total > 1 && done > 0) return `Готово ${done} из ${total}. Следующий кадр уже собирается.`;
  return "Собираем кадр. Обычно это занимает около минуты.";
}

export function JobProgress({ jobId, total, ready }: { jobId: string; total: number; ready: number }) {
  const [done, setDone] = useState(ready);
  const [note, setNote] = useState(progressNote(ready, total));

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
        setNote(progressNote(payload.done ?? 0, total));
        window.setTimeout(tick, GENERATE_POLL_MS);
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
