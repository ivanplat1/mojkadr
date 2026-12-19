"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { GENERATE_POLL_MS } from "@/lib/generate-rate";

function progressNote(done: number, total: number): string {
  if (total > 1 && done > 0) return `Готово ${done} из ${total}. Следующий кадр уже собирается.`;
  return "Собираем кадр. Обычно это занимает около минуты.";
}

export function JobProgress({ jobId, total, ready }: { jobId: string; total: number; ready: number }) {
  const router = useRouter();
  const [done, setDone] = useState(ready);
  const [note, setNote] = useState(progressNote(ready, total));
  const shownReady = useRef(ready);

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
        const nextDone = payload.done ?? 0;
        setDone(nextDone);
        if (payload.status === "ready" || payload.status === "failed") {
          window.location.reload();
          return;
        }
        setNote(progressNote(nextDone, total));
        if (nextDone > shownReady.current) {
          shownReady.current = nextDone;
          router.refresh();
        }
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
  }, [jobId, total, router]);

  return (
    <div className="alert alert-info">
      <p>
        {note}
        {total > 1 ? ` Сейчас ${done} из ${total}.` : ""}
      </p>
    </div>
  );
}
