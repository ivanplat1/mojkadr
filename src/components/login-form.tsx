"use client";

import { useState, type FormEvent } from "react";

type AuthMode = "register" | "login";

export function LoginForm(props: { nextPath: string }) {
  const [mode, setMode] = useState<AuthMode>("register");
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
      <input type="hidden" name="mode" value={mode} />

      <div className="auth-mode-switch" role="tablist" aria-label="Режим входа">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          className={`auth-mode-btn${mode === "register" ? " is-active" : ""}`}
          onClick={() => {
            setMode("register");
            setError(null);
          }}
        >
          Создать аккаунт
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          className={`auth-mode-btn${mode === "login" ? " is-active" : ""}`}
          onClick={() => {
            setMode("login");
            setError(null);
          }}
        >
          Войти
        </button>
      </div>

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

      <div className="field-group">
        <label htmlFor="login-password">Пароль</label>
        <input
          id="login-password"
          className="field-input"
          name="password"
          type="password"
          autoComplete={mode === "register" ? "new-password" : "current-password"}
          minLength={8}
          maxLength={128}
          required
          placeholder="Минимум 8 символов"
        />
      </div>

      {error ? (
        <div className="alert alert-error">
          <p>{error}</p>
        </div>
      ) : null}

      <button className="btn btn-rose btn-lg" type="submit" disabled={pending}>
        {pending
          ? mode === "register"
            ? "Создаём аккаунт…"
            : "Входим…"
          : mode === "register"
            ? "Создать аккаунт и забрать фото"
            : "Войти"}
      </button>
    </form>
  );
}
