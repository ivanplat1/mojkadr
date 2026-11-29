"use client";

import { useState } from "react";

import { TOKENS } from "@/lib/policy";

export function JobActions(props: {
  jobId: string;
  watermark: boolean;
  loggedIn: boolean;
  mode: "trial_photo" | "paid_photo" | "paid_photoshoot";
  editsUsed: number;
  shots: { id: string; title: string }[];
  returnPath: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const editsLeft = TOKENS.freeEdits - props.editsUsed;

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
    window.location.reload();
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
          <a className="btn btn-rose btn-lg" href={`/login?next=${encodeURIComponent(props.returnPath)}`}>
            Войти и скачать без знака
          </a>
        ) : null}

        {props.watermark && props.mode === "trial_photo" && editsLeft > 0 ? (
          <button className="btn btn-outline" type="button" disabled={pending} onClick={edit}>
            {pending ? "Собираем вариант…" : `Ещё вариант (осталось ${editsLeft})`}
          </button>
        ) : null}

        {!props.watermark
          ? props.shots.map((shot) => (
              <a
                key={shot.id}
                className="btn btn-rose"
                href={`/api/jobs/${props.jobId}/shots/${shot.id}?variant=clean`}
              >
                Скачать «{shot.title}»
              </a>
            ))
          : null}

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
