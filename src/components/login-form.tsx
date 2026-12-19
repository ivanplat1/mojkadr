"use client";

import { useState, type FormEvent } from "react";

type AuthMode = "register" | "login";

export function LoginForm(props: { nextPath: string }) {
  const [mode, setMode] = useState<AuthMode>("register");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<"auth" | "verify" | "resend" | null>(null);
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null);
  const [verifyPassword, setVerifyPassword] = useState<string | null>(null);
  const [continueTo, setContinueTo] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending("auth");
    setError(null);
    const form = event.currentTarget;
    const submitted = new FormData(form);
    const email = String(submitted.get("email") ?? "");
    const password = String(submitted.get("password") ?? "");
    const response = await fetch("/api/auth/login", { method: "POST", body: submitted });
    const payload = (await response.json().catch(() => null)) as
      | { next?: string; message?: string; verify?: boolean }
      | null;
    if (response.ok && payload?.verify) {
      setVerifyEmail(email);
      setVerifyPassword(password);
      setPending(null);
      return;
    }
    if (!response.ok || !payload?.next) {
      setPending(null);
      setError(payload?.message ?? "Не получилось войти.");
      if (response.status === 409) setMode("login");
      return;
    }
    window.location.href = payload.next;
  }

  function verifyBody(form: HTMLFormElement, resend: boolean) {
    const body = new FormData();
    body.set("next", props.nextPath);
    body.set("email", verifyEmail ?? "");
    body.set("password", verifyPassword ?? "");
    if (resend) {
      body.set("resend", "1");
      return body;
    }
    body.set("code", String(new FormData(form).get("code") ?? ""));
    return body;
  }

  async function onVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending("verify");
    setError(null);
    const response = await fetch("/api/auth/verify", { method: "POST", body: verifyBody(event.currentTarget, false) });
    const payload = (await response.json().catch(() => null)) as
      | { next?: string; message?: string; notice?: string }
      | null;
    if (!response.ok || !payload?.next) {
      setPending(null);
      setError(payload?.message ?? "Не получилось подтвердить почту.");
      return;
    }
    if (payload.notice) {
      setNotice(payload.notice);
      setContinueTo(payload.next);
      setPending(null);
      return;
    }
    window.location.href = payload.next;
  }

  if (verifyEmail && continueTo) {
    return (
      <div className="form-stack">
        <div className="alert alert-info">
          <p>{notice}</p>
        </div>
        <a className="btn btn-rose btn-lg" href={continueTo}>
          Продолжить
        </a>
      </div>
    );
  }

  if (verifyEmail) {
    return (
      <form className="form-stack" autoComplete="off" onSubmit={onVerify}>
        {/* Гугл пропускает скрытую почту и сдвигает значения: почта попадает в пароль, пароль — в код. */}
        <div aria-hidden="true" style={{ position: "absolute", top: "-9999px", left: "-9999px", width: 1, height: 1, overflow: "hidden" }}>
          <input type="text" tabIndex={-1} autoComplete="username" defaultValue={verifyEmail} />
          <input type="password" tabIndex={-1} autoComplete="current-password" />
        </div>
        <p className="muted" style={{ marginTop: 0 }}>
          На {verifyEmail} ушло письмо. Откройте ссылку в нём или введите код. Письмо действует 20 минут. Пока вы
          этого не сделаете, почта не подтверждена и аккаунт не создаётся. Если письма нет во входящих, проверьте
          папку «Спам».
        </p>
        <div className="field-group">
          <label htmlFor="verify-code">Код из письма</label>
          <input
            id="verify-code"
            className="field-input"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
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
        <button className="btn btn-rose btn-lg" type="submit" disabled={pending !== null}>
          {pending === "verify" ? "Проверяем код…" : "Подтвердить почту"}
        </button>
        <button
          className="btn btn-outline"
          type="button"
          disabled={pending !== null}
          onClick={async (event) => {
            const form = event.currentTarget.form;
            if (!form) return;
            setPending("resend");
            setError(null);
            const response = await fetch("/api/auth/verify", { method: "POST", body: verifyBody(form, true) });
            const payload = (await response.json().catch(() => null)) as { message?: string } | null;
            setPending(null);
            if (response.ok) {
              setNotice("Письмо отправлено ещё раз.");
              return;
            }
            setNotice(null);
            setError(payload?.message ?? "Не удалось отправить код ещё раз.");
          }}
        >
          {pending === "resend" ? "Отправляем письмо…" : "Отправить письмо ещё раз"}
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

      <button className="btn btn-rose btn-lg" type="submit" disabled={pending !== null}>
        {pending === "auth"
          ? mode === "register"
            ? "Отправляем письмо…"
            : "Входим…"
          : mode === "register"
            ? "Создать аккаунт и забрать фото"
            : "Войти"}
      </button>
    </form>
  );
}
