"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function ModeratorFreeFrames(props: { limit: number; used: number }) {
  const router = useRouter();
  const [value, setValue] = useState(String(props.limit));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setSaved(false);
    const response = await fetch("/api/moderator/free-frames", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ limit: value.trim() }),
    });
    const payload = (await response.json().catch(() => null)) as { message?: string; limit?: number } | null;
    setPending(false);
    if (!response.ok || typeof payload?.limit !== "number") {
      setError(payload?.message ?? "Не удалось сохранить лимит.");
      return;
    }
    setValue(String(payload.limit));
    setSaved(true);
    router.refresh();
  }

  return (
    <form className="mod-login" onSubmit={onSubmit}>
      <p className="muted" style={{ margin: 0 }}>
        Сколько бесплатных кадров сайт отдаёт за календарный день (Алматы): пробный кадр гостя и подарок после
        подтверждения почты. Сейчас лимит {props.limit}, сегодня выдано {props.used}.
      </p>
      <div className="field-group">
        <label htmlFor="free-frame-limit">Кадров в день</label>
        <input
          id="free-frame-limit"
          className="field-input"
          inputMode="numeric"
          min={0}
          step={1}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setSaved(false);
          }}
          required
        />
      </div>
      {error ? (
        <div className="alert alert-error">
          <p>{error}</p>
        </div>
      ) : null}
      {saved ? <p className="muted">Лимит сохранён.</p> : null}
      <button className="btn btn-rose" type="submit" disabled={pending}>
        {pending ? "Сохраняем…" : "Сохранить лимит"}
      </button>
    </form>
  );
}
