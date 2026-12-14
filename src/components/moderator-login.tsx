"use client";

import { useState } from "react";

export function ModeratorLogin({ configured, notice }: { configured: boolean; notice?: string }) {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState(notice ?? "");
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/moderator/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setMessage(payload?.message || "Пароль не подошёл.");
        setPending(false);
        return;
      }
      window.location.assign("/moderator");
    } catch {
      setMessage("Не получилось войти.");
      setPending(false);
    }
  }

  return (
    <form className="mod-login" onSubmit={submit}>
      <label htmlFor="moderator-password">Пароль модератора</label>
      <input
        id="moderator-password"
        className="field-input"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        disabled={!configured || pending}
      />
      {message ? <p className="mod-note">{message}</p> : null}
      <button className="btn btn-rose" type="submit" disabled={!configured || pending || password.length === 0}>
        {pending ? "Проверяем…" : "Войти"}
      </button>
    </form>
  );
}
