"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

export function StubCheckout(props: { packId: string; featured: boolean; granted: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (props.granted) {
    return (
      <Link className={props.featured ? "btn btn-rose btn-lg" : "btn btn-dark btn-lg"} href="/templates">
        Пакет начислен — выбрать образ
      </Link>
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const response = await fetch("/api/tokens/checkout", {
      method: "POST",
      body: new FormData(event.currentTarget),
    });
    const payload = (await response.json().catch(() => null)) as { message?: string } | null;
    if (!response.ok) {
      setPending(false);
      setError(payload?.message ?? "Не получилось начислить токены.");
      return;
    }
    window.location.reload();
  }

  return (
    <form className="stub-checkout" onSubmit={onSubmit}>
      <input type="hidden" name="pack" value={props.packId} />
      <label className="field-group">
        <span>Пароль заглушки</span>
        <input
          className="field-input"
          name="password"
          type="password"
          autoComplete="off"
          required
          minLength={4}
          maxLength={128}
          placeholder="Вместо оплаты картой"
        />
      </label>
      {error ? (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      ) : null}
      <button className={props.featured ? "btn btn-rose btn-lg" : "btn btn-dark btn-lg"} type="submit" disabled={pending}>
        {pending ? "Начисляем…" : "Начислить пакет"}
      </button>
    </form>
  );
}
