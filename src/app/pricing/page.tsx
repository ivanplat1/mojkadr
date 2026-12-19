import type { Metadata } from "next";
import Link from "next/link";

import { StubCheckout } from "@/components/stub-checkout";
import { PHOTOSHOOT_SHOTS_MAX, PHOTOSHOOT_SHOTS_MIN, TOKENS } from "@/lib/policy";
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
        <p className="page-eyebrow">Без подписок · 2 пакета токенов</p>
        <h1 className="page-title">Тарифы и токены</h1>
        <p className="page-lede">
          Одно фото стоит {formatTokens(TOKENS.photo)}. Из фотосессии можно собрать один выбранный кадр за ту же цену.
          Фотосессия — от {PHOTOSHOOT_SHOTS_MIN} до {PHOTOSHOOT_SHOTS_MAX}{" "}
          кадров, по {formatTokens(TOKENS.photo)} за кадр, от {formatTokens(PHOTOSHOOT_SHOTS_MIN * TOKENS.photo)}.
          Pro-качество удваивает цену кадра: {formatTokens(TOKENS.photoPro)} за фото и {formatTokens(TOKENS.photoPro)} за
          каждый кадр набора.
          Пакет «Старт» за 499 ₽ даёт 20 фото (24,95 ₽ за кадр), пакет «Максимум» за 990 ₽ — 50 фото (19,80 ₽ за кадр).
          После подтверждения почты начисляется {TOKENS.welcome} бесплатных токенов — одно фото, не набор.
          Карта не подключена: заглушка выдаёт каждый пакет один раз на весь сервис, если пароль верный.
        </p>
      </header>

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
                  <span>Фотосессия от 3 фото (от 30 т.)</span>
                  <strong>от {formatRub(rubForTokens(pack.priceRub, pack.tokens, PHOTOSHOOT_SHOTS_MIN * TOKENS.photo))}</strong>
                </div>
              </div>

              <p className="price-note">{pack.note}</p>

              {viewer.user ? (
                <StubCheckout
                  packId={pack.id}
                  featured={isBest}
                  granted={viewer.user.stubPacks?.includes(pack.id) ?? false}
                />
              ) : (
                <Link className={isBest ? "btn btn-rose btn-lg" : "btn btn-dark btn-lg"} href="/login?next=/pricing">
                  {`Выбрать «${pack.title}»`}
                </Link>
              )}
            </article>
          );
        })}
      </div>

      <section className="editorial-card editorial-card--warm">
        <span className="page-eyebrow">Первое фото бесплатно</span>
        <h3>Попробуйте сервис до покупки пакета</h3>
        <p className="muted" style={{ maxWidth: 680 }}>
          {viewer.user
            ? `Вы вошли как ${viewer.user.email}, сейчас на балансе ${formatTokens(viewer.user.tokens)}. Выбирайте любой готовый образ или фотосессию от ${PHOTOSHOOT_SHOTS_MIN} до ${PHOTOSHOOT_SHOTS_MAX} кадров.`
            : `Выберите любой образ из каталога и соберите первый кадр бесплатно. После подтверждения почты снимем водяной знак и начислим ${formatTokens(TOKENS.welcome)}.`}
        </p>
        <div className="action-bar" style={{ marginBottom: 0 }}>
          <Link className="btn btn-rose" href="/templates">
            Смотреть образы
          </Link>
          {!viewer.user ? (
            <Link className="btn btn-outline" href="/login?next=/pricing">
              Войти и получить {formatTokens(TOKENS.welcome)}
            </Link>
          ) : (
            <Link className="btn btn-outline" href="/gallery">
              Открыть галерею
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
