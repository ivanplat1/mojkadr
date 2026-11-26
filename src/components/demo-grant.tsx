"use client";

import { useState } from "react";

export function DemoGrant() {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function grant() {
    setPending(true);
    setMessage(null);
    const response = await fetch("/api/demo/grant", { method: "POST" });
    const payload = (await response.json().catch(() => null)) as { message?: string } | null;
    if (!response.ok) {
      setPending(false);
      setMessage(payload?.message ?? "Не получилось начислить токены.");
      return;
    }
    window.location.reload();
  }

  return (
    <div className="actions">
      <button className="button secondary" type="button" disabled={pending} onClick={grant}>
        {pending ? "Начисляем…" : "Демо: начислить 100 токенов"}
      </button>
      {message ? <p className="warn">{message}</p> : null}
    </div>
  );
}
