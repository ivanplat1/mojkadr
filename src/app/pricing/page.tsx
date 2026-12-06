import type { Metadata } from "next";
import Link from "next/link";

import { DemoGrant } from "@/components/demo-grant";
import { TOKENS } from "@/lib/policy";
import { PACKS, formatRub, rubForTokens } from "@/lib/pricing";
import { readViewer } from "@/lib/viewer";
import { formatTokens } from "@/lib/words";

export const metadata: Metadata = { title: "Тарифы и токены" };

export default async function PricingPage() {
  const viewer = await readViewer();

  return (
    <div className="container" style={{ paddingBottom: 56 }}>
      <header className="page-hero">
        <nav className="breadcrumbs" aria-label="Хлебные крошки">
          <Link href="/">Главная</Link>
          <span>/</span>
          <span>Тарифы</span>
        </nav>
        <p className="page-eyebrow">2 тарифа от 499 ₽</p>
        <h1 className="page-title">Тарифы и токены</h1>
        <p className="page-lede">
          Одно фото стоит {formatTokens(TOKENS.photo)}, фотосессия из шести кадров — {formatTokens(TOKENS.photoshoot)}.
          Начинаем с двух понятных пакетов: 499 ₽ за 200 токенов (24,95 ₽ за фото) и 990 ₽ за 500 токенов (19,80 ₽ за
          фото). Новой почте начисляется {formatTokens(TOKENS.welcome)}.
        </p>
      </header>

      <div className="alert alert-warn">
        <p>
          <strong>Оплата пока не подключена.</strong> Целевая цена кадра в расчётах — около 25 ₽, а ориентир
          себестоимости модели — 20–50 ₽. Пока не проведён тестовый прогон на реальных снимках и не зафиксирована
          себестоимость, пакеты ниже — только ориентир, не боевой прайс.
        </p>
      </div>

      <div className="pricing-grid">
        {PACKS.map((pack) => {
          const isBest = pack.id === "max";
          return (
            <article key={pack.id} className={`price-card${isBest ? " price-card--featured" : ""}`}>
              {isBest ? <span className="price-badge">Выгоднее всего</span> : null}
              <h2>{pack.title}</h2>
              <div className="price-amount">{formatRub(pack.priceRub)}</div>
              <span className="price-tokens">{formatTokens(pack.tokens)}</span>

              <div className="price-breakdown">
                <div>
                  <span>Одно фото (10 т.)</span>
                  <strong>{formatRub(rubForTokens(pack.priceRub, pack.tokens, TOKENS.photo))}</strong>
                </div>
                <div>
                  <span>Набор 6 фото (60 т.)</span>
                  <strong>{formatRub(rubForTokens(pack.priceRub, pack.tokens, TOKENS.photoshoot))}</strong>
                </div>
              </div>

              <p className="price-note">{pack.note}</p>
            </article>
          );
        })}
      </div>

      <section className="editorial-card editorial-card--warm">
        <span className="page-eyebrow">Тестирование прототипа</span>
        <h3>Как проверить фотосессию из 6 кадров в макете</h3>
        <p className="muted" style={{ maxWidth: 680 }}>
          {viewer.user
            ? `Вы вошли как ${viewer.user.email}, сейчас на балансе ${formatTokens(viewer.user.tokens)}. `
            : "Сначала войдите по почте: первый вход начислит 50 приветственных токенов. "}
          Кнопка ниже добавляет 100 демо-токенов, чтобы можно было пройти сценарий набора за 60 токенов. Перед
          подключением реальной модели эта кнопка будет удалена.
        </p>
        <div className="action-bar" style={{ marginBottom: 0 }}>
          <DemoGrant />
          {!viewer.user ? (
            <Link className="btn btn-rose" href="/login?next=/pricing">
              Войти по почте
            </Link>
          ) : (
            <Link className="btn btn-rose" href="/templates?kind=photoshoot">
              Выбрать фотосессию
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
