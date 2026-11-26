"use client";

import { useState, type FormEvent } from "react";

export function LoginForm(props: { nextPath: string; passwordRequired: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const response = await fetch("/api/auth/login", { method: "POST", body: new FormData(event.currentTarget) });
    const payload = (await response.json().catch(() => null)) as { next?: string; message?: string } | null;
    if (!response.ok || !payload?.next) {
      setPending(false);
      setError(payload?.message ?? "Не получилось войти.");
      return;
    }
    window.location.href = payload.next;
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <input type="hidden" name="next" value={props.nextPath} />
      <label className="field">
        Почта
        <input name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
      </label>
      {props.passwordRequired ? (
        <label className="field">
          Пароль прототипа
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
      ) : (
        <p className="warn">
          Пароль не задан: подойдёт любая почта, и она не подтверждается. Не загружайте сюда настоящие фото и не
          открывайте эту версию в интернет.
        </p>
      )}
      {error ? <p className="error">{error}</p> : null}
      <button className="button" type="submit" disabled={pending}>
        {pending ? "Входим…" : "Войти и забрать фото"}
      </button>
    </form>
  );
}
