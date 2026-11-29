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
    <form className="form-stack" onSubmit={onSubmit}>
      <input type="hidden" name="next" value={props.nextPath} />

      <div className="field-group">
        <label htmlFor="login-email">Электронная почта</label>
        <input
          id="login-email"
          className="field-input"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
        />
      </div>

      {props.passwordRequired ? (
        <div className="field-group">
          <label htmlFor="login-password">Пароль прототипа</label>
          <input
            id="login-password"
            className="field-input"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
      ) : (
        <div className="alert alert-warn">
          <p>
            Режим локального макета: подойдёт любая почта, подтверждение кодом пока не подключено. Не загружайте
            настоящие фото в открытую демо-версию.
          </p>
        </div>
      )}

      {error ? (
        <div className="alert alert-error">
          <p>{error}</p>
        </div>
      ) : null}

      <button className="btn btn-rose btn-lg" type="submit" disabled={pending}>
        {pending ? "Входим…" : "Войти и забрать фото"}
      </button>
    </form>
  );
}
