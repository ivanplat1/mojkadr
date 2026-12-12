"use client";

import { useState, type FormEvent } from "react";

type AuthMode = "register" | "login";

export function LoginForm(props: { nextPath: string }) {
  const [mode, setMode] = useState<AuthMode>("register");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const form = event.currentTarget;
    const email = String(new FormData(form).get("email") ?? "");
    const response = await fetch("/api/auth/login", { method: "POST", body: new FormData(form) });
    const payload = (await response.json().catch(() => null)) as
      | { next?: string; message?: string; verify?: boolean }
      | null;
    if (response.ok && payload?.verify) {
      setVerifyEmail(email);
      setPending(false);
      return;
    }
    if (!response.ok || !payload?.next) {
      setPending(false);
      setError(payload?.message ?? "Не получилось войти.");
      return;
    }
    window.location.href = payload.next;
  }

  async function onVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const response = await fetch("/api/auth/verify", { method: "POST", body: new FormData(event.currentTarget) });
    const payload = (await response.json().catch(() => null)) as { next?: string; message?: string } | null;
    if (!response.ok || !payload?.next) {
      setPending(false);
      setError(payload?.message ?? "Не получилось подтвердить почту.");
      return;
    }
    window.location.href = payload.next;
  }

  if (verifyEmail) {
    return (
      <form className="form-stack" onSubmit={onVerify}>
        <input type="hidden" name="next" value={props.nextPath} />
        <input type="hidden" name="email" value={verifyEmail} />
        <p className="muted" style={{ marginTop: 0 }}>
          Если это ваша почта и она ещё свободна, на неё ушёл код. Он действует 20 минут. Без кода из письма аккаунт не
          создаётся.
        </p>
        <div className="field-group">
          <label htmlFor="verify-password">Пароль</label>
          <input
            id="verify-password"
            className="field-input"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
          />
        </div>
        <div className="field-group">
          <label htmlFor="verify-code">Код из письма</label>
          <input
            id="verify-code"
            className="field-input"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            minLength={6}
            maxLength={6}
            required
            placeholder="6 цифр"
          />
        </div>
        {notice ? <p className="muted">{notice}</p> : null}
        {error ? (
          <div className="alert alert-error">
            <p>{error}</p>
          </div>
        ) : null}
        <button className="btn btn-rose btn-lg" type="submit" disabled={pending}>
          {pending ? "Проверяем код…" : "Подтвердить почту"}
        </button>
        <button
          className="btn btn-outline"
          type="button"
          disabled={pending}
          onClick={async (event) => {
            const form = event.currentTarget.form;
            if (!form) return;
            setPending(true);
            setError(null);
            const body = new FormData(form);
            body.set("resend", "1");
            body.delete("code");
            const response = await fetch("/api/auth/verify", { method: "POST", body });
            const payload = (await response.json().catch(() => null)) as { message?: string } | null;
            setPending(false);
            if (response.ok) {
              setNotice("Код отправлен ещё раз.");
              return;
            }
            setNotice(null);
            setError(payload?.message ?? "Не удалось отправить код ещё раз.");
          }}
        >
          Отправить код ещё раз
        </button>
      </form>
    );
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
            ? "Отправляем код…"
            : "Входим…"
          : mode === "register"
            ? "Создать аккаунт и забрать фото"
            : "Войти"}
      </button>
    </form>
  );
}
