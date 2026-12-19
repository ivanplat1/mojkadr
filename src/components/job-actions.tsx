"use client";

import { useState } from "react";

import { GENERATE_POLL_MS } from "@/lib/generate-rate";
import { TOKENS } from "@/lib/policy";

export function JobActions(props: {
  jobId: string;
  watermark: boolean;
  loggedIn: boolean;
  mode: "trial_photo" | "paid_photo" | "paid_photoshoot";
  editsUsed: number;
  readyCount: number;
  returnPath: string;
  /** A requested extra variant is still being built, including after a refresh. */
  variantRunning?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const editsLeft = TOKENS.freeEdits - props.editsUsed;
  const holdCleanDownload = pending || Boolean(props.variantRunning);

  async function edit() {
    setPending(true);
    setError(null);
    const response = await fetch(`/api/jobs/${props.jobId}/edit`, { method: "POST" });
    const payload = (await response.json().catch(() => null)) as { message?: string } | null;
    if (!response.ok) {
      setPending(false);
      setError(payload?.message ?? "Не получилось собрать вариант.");
      return;
    }

    const started = Date.now();
    while (Date.now() - started < 120_000) {
      await new Promise((resolve) => window.setTimeout(resolve, GENERATE_POLL_MS));
      try {
        const poll = await fetch(`/api/jobs/${props.jobId}/generate`, { method: "POST" });
        const body = (await poll.json().catch(() => null)) as {
          status?: string;
          done?: number;
          message?: string;
        } | null;
        if (!poll.ok || !body?.status) {
          setPending(false);
          setError(body?.message ?? "Не получилось собрать вариант.");
          return;
        }
        if (body.status === "ready" && (body.done ?? 0) > props.readyCount) {
          window.location.reload();
          return;
        }
        if (body.status === "failed" || (body.status === "ready" && body.message)) {
          setPending(false);
          setError(body.message ?? "Новый вариант не собрался. Прежнее фото на месте.");
          return;
        }
      } catch {
        setPending(false);
        setError("Связь прервалась. Прежнее фото на месте, попробуйте вариант ещё раз.");
        return;
      }
    }
    setPending(false);
    setError("Сборка затянулась. Прежнее фото на месте.");
  }

  async function remove() {
    if (!window.confirm("Удалить этот результат из галереи?")) return;
    setPending(true);
    const response = await fetch(`/api/jobs/${props.jobId}`, { method: "DELETE" });
    if (!response.ok) {
      setPending(false);
      setError("Не получилось удалить.");
      return;
    }
    window.location.href = "/gallery";
  }

  return (
    <div>
      <div className="action-bar">
        {props.watermark && !props.loggedIn ? (
          holdCleanDownload ? (
            <button className="btn btn-rose btn-lg" type="button" disabled title="Кнопка откроется, когда вариант будет готов">
              Войти и скачать без знака
            </button>
          ) : (
            <a className="btn btn-rose btn-lg" href={`/login?next=${encodeURIComponent(props.returnPath)}`}>
              Войти и скачать без знака
            </a>
          )
        ) : null}

        {props.watermark && props.mode === "trial_photo" && editsLeft > 0 ? (
          <button className="btn btn-outline" type="button" disabled={pending} onClick={edit}>
            {pending ? "Собираем вариант…" : `Ещё вариант (осталось ${editsLeft})`}
          </button>
        ) : null}

        <button className="btn btn-ghost" type="button" disabled={pending} onClick={remove}>
          Удалить из галереи
        </button>
      </div>

      {error ? (
        <div className="alert alert-error">
          <p>{error}</p>
        </div>
      ) : null}
    </div>
  );
}
