import Link from "next/link";

import { HomeLooksTabs } from "@/components/home-looks-tabs";
import {
  StepChooseIllustration,
  StepResultIllustration,
  StepUploadIllustration,
} from "@/components/step-illustrations";
import { ArtCanvas } from "@/components/template-artwork";
import { PHOTOSHOOT_SHOTS_MAX, PHOTOSHOOT_SHOTS_MIN, TOKENS } from "@/lib/policy";
import { PACKS, formatRub, rubForTokens } from "@/lib/pricing";
import { paintArt } from "@/lib/catalog-edit";
import { readImageVersions } from "@/lib/catalog-store";
import { homeTrendLooks, mixNewerLooksFirst } from "@/lib/home-order";
import { loadPublicTemplates } from "@/lib/live-catalog";
import { visitorTemplate } from "@/lib/scene-age";
import { catalogResultBadge } from "@/lib/catalog-search";
import { artForTemplate, getTemplateArt as catalogArt } from "@/lib/template-art";
import { audienceLabel } from "@/lib/templates";
import { readViewer } from "@/lib/viewer";
import { formatTokens } from "@/lib/words";

const COLLECTIONS = [
  {
    audience: "self" as const,
    title: "Идеи для личных ИИ-фото",
    subtitle: "Новогодний лес, острые козырьки и кадр в машине",
    photos: [
      { slug: "kofe-v-mashine", slot: "main" as const },
      { slug: "uyutnoe-utro-s-kofe", slot: "main" as const },
      { slug: "serebryanyy-vecher", slot: "main" as const },
    ],
  },
  {
    audience: "couple" as const,
    title: "Идеи для парных ИИ-фото",
    subtitle: "Совместный кадр или серия от 3 фото по двум отдельным снимкам",
    photos: [
      { slug: "pochti-potseluy", slot: "main" as const },
      { slug: "lyuks-poezdka", slot: "main" as const },
      { slug: "nezhnyy-potseluy-v-lob", slot: "main" as const },
    ],
  },
  {
    audience: "family" as const,
    title: "Идеи для семейных ИИ-фото",
    subtitle: "Тёплый домашний портрет и серия выходного дня — не нужно подгадывать общий день",
    photos: [
      { slug: "semeyny-portret", slot: "main" as const },
      { slug: "semeynyy-portret-v-chernom", slot: "main" as const },
      { slug: "semya-vyglyadyvaet-iz-za-steny", slot: "main" as const },
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: "Что такое МойКадр и как он работает?",
    a: "МойКадр — веб-сервис для создания одиночных ИИ-фото и готовых фотосессий от 3 фото по вашим снимкам. Вы выбираете готовый образ из каталога, загружаете фото анфас и получаете серию кадров без фотографа, студии и написания промптов.",
  },
  {
    q: "Правда ли можно сделать первое фото бесплатно и до регистрации?",
    a: `Да. Гость может выбрать образ, загрузить фото и сразу получить один пробный кадр с водяным знаком с этого подключения. До входа можно сделать ещё 2 варианта. При входе результат не пропадает: водяной знак снимается. После ссылки или кода из письма начисляется ${TOKENS.welcome} токенов — это одно фото.`,
  },
  {
    q: "Чем отличается одно фото от фотосессии?",
    a: `Одиночное фото — это один готовый кадр за ${TOKENS.photo} токенов. Фотосессия — серия одного образа от ${PHOTOSHOOT_SHOTS_MIN} до ${PHOTOSHOOT_SHOTS_MAX} кадров с одной загрузки, по ${TOKENS.photo} токенов за кадр, от 30 токенов.`,
  },
  {
    q: "Нужно ли придумывать и писать текстовые промпты?",
    a: "Нет. В сервисе нет свободной генерации по тексту: вы всегда выбираете проверенный образ из каталога, а сценарий света и ракурсов уже собран внутри шаблона.",
  },
  {
    q: "Какие фото подойдут для загрузки?",
    a: "Обычные чёткие снимки анфас при хорошем свете в форматах JPG, PNG, WEBP или HEIC (включая фото с iPhone) размером до 8 МБ. Для личного образа нужно 1 фото, для парного — 2, для семейного — столько, сколько допускает выбранный образ.",
  },
  {
    q: "Что происходит с моими фотографиями?",
    a: "Ваши снимки используются только для создания выбранного образа, не передаются третьим лицам и не участвуют в обучении моделей. Готовые кадры доступны только в вашей личной галерее, и любой из них можно удалить в один клик.",
  },
];

export default async function HomePage() {
  const viewer = await readViewer();
  const templates = (await loadPublicTemplates()).map((template) => visitorTemplate(template));
  const imageVersions = await readImageVersions();
  const getTemplateArt = (slug: string) => paintArt(catalogArt(slug), imageVersions);
  const catalogSlugs = templates.map((item) => item.slug);
  const singleTemplates = mixNewerLooksFirst(
    templates.filter((item) => item.kind === "photo"),
    catalogSlugs,
  );
  const photoshootTemplates = mixNewerLooksFirst(
    templates.filter((item) => item.kind === "photoshoot"),
    catalogSlugs,
  );
  const trendTemplates = homeTrendLooks(templates);
  const marqueeTemplates = [...trendTemplates, ...trendTemplates];

  const startPack = PACKS[0];
  const startPhotos = Math.floor(startPack.tokens / TOKENS.photo);

  return (
    <>
      {/* 1. HERO + MARQUEE */}
      <section id="hero" className="hero-section">
        <div className="container">
          <div className="hero-top">
            <h1 className="hero-title">
              <span className="hero-highlight">ИИ фото</span> с вашим лицом{" "}
              <span className="hero-italic">без фотографа и студии</span>
            </h1>

            <p className="hero-subtitle">
              Загрузите своё фото и получите один кадр или готовую фотосессию от 3 фото — личные, парные и семейные
              образы за пару минут. Первое фото собирается бесплатно и до регистрации.
            </p>

            <div className="hero-actions">
              <Link className="btn btn-rose btn-lg" href="/templates?kind=photo">
                Создать фото бесплатно
              </Link>
              <Link className="btn btn-outline btn-lg" href="/templates?kind=photoshoot">
                Смотреть фотосессии (от 3 фото)
              </Link>
            </div>

            <p className="hero-micro">
              1-й кадр бесплатно с двумя вариантами · {formatTokens(TOKENS.welcome)} после подтверждения почты · JPG, PNG, WEBP, HEIC
            </p>
          </div>
        </div>

        <h2 className="hero-marquee-label">
          <span className="hero-marquee-label-lead">Главные</span> тренды
        </h2>
        <div className="hero-marquee" aria-label="Главные тренды">
          <div className="hero-marquee-track">
            {marqueeTemplates.map((template, index) => {
              const art = paintArt(artForTemplate(template), imageVersions);
              return (
                <Link
                  key={`${template.slug}-${index}`}
                  href={`/templates/${template.slug}`}
                  className="hero-slide"
                >
                  <div className="hero-slide-art">
                    <ArtCanvas
                      palette={art.main}
                      id={`hero-${template.slug}-${index}`}
                      label={template.title}
                      priority={index < 8}
                    />
                  </div>
                  <span className="hero-slide-badge">
                    {template.kind === "photoshoot" ? "от 3 фото · набор" : catalogResultBadge(template, art.badge)}
                  </span>
                  <div className="hero-slide-caption">
                    <strong>{template.title}</strong>
                    <span>{audienceLabel[template.audience]}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
        <div className="hero-marquee-more">
          <Link className="btn btn-outline btn-lg" href="/templates?trend=1">
            Показать все тренды
          </Link>
        </div>
      </section>

      {/* 2. KEY HIGHLIGHTS STRIP */}
      <section className="highlights-strip" aria-label="Ключевые правила сервиса">
        <div className="container">
          <div className="highlights-grid">
            <div className="highlight-card">
              <p className="highlight-value">1-е фото бесплатно</p>
              <p className="highlight-desc">Собирается до регистрации, не пропадает на входе + 2 бесплатных варианта.</p>
            </div>
            <div className="highlight-card">
              <p className="highlight-value">от 3 фото в наборе</p>
              <p className="highlight-desc">Полноценная фотосессия в одном образе и разных ракурсах с одной загрузки.</p>
            </div>
            <div className="highlight-card">
              <p className="highlight-value">{formatTokens(TOKENS.welcome)}</p>
              <p className="highlight-desc">После подтверждения почты — одно фото. Пробный кадр скачивается без знака.</p>
            </div>
            <div className="highlight-card">
              <p className="highlight-value">Без промптов</p>
              <p className="highlight-desc">Выбирайте готовые образы для себя, пары или семьи — текст писать не нужно.</p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. COLLECTIONS BY THEME — Facee #trend-tags 3-photo collage grid */}
      <section id="collections" className="section-block">
        <div className="container">
          <div className="section-header">
            <h2>Подборки образов по темам</h2>
            <p>
              Готовые тематические коллекции — выберите сценарий и создайте ИИ-фото по собственному снимку без студии и
              визажиста
            </p>
          </div>

          <div className="collage-grid-3">
            {COLLECTIONS.map((col) => {
              const count = templates.filter((item) => item.audience === col.audience).length;
              const mainArt = getTemplateArt(col.photos[0].slug)[col.photos[0].slot];
              const topArt = getTemplateArt(col.photos[1].slug)[col.photos[1].slot];
              const bottomArt = getTemplateArt(col.photos[2].slug)[col.photos[2].slot];

              return (
                <Link key={col.audience} href={`/templates?audience=${col.audience}`} className="collage-card">
                  <div className="collage-frame">
                    <div className="collage-badge">{count} образов</div>
                    <div className="collage-main">
                      <ArtCanvas palette={mainArt} id={`col-${col.audience}-m`} label={col.title} />
                    </div>
                    <div className="collage-side">
                      <div className="collage-thumb">
                        <ArtCanvas palette={topArt} id={`col-${col.audience}-t`} compact />
                      </div>
                      <div className="collage-thumb">
                        <ArtCanvas palette={bottomArt} id={`col-${col.audience}-b`} compact />
                      </div>
                    </div>
                  </div>
                  <div className="collage-caption">
                    <h3 className="collage-title">{col.title}</h3>
                    <p className="collage-sub">{col.subtitle}</p>
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="section-footer-cta">
            <Link className="btn btn-outline btn-lg" href="/templates">
              Смотреть все готовые образы ({templates.length})
            </Link>
          </div>
        </div>
      </section>

      {/* 4. SINGLE LOOKS WITH INTERACTIVE TABS — Facee .home-tabs */}
      <section id="single-looks" className="section-block">
        <div className="container">
          <div className="section-header">
            <h2>Одиночные ИИ-фото по вашему снимку</h2>
            <p>
              Один выразительный кадр для соцсети или близких — {formatTokens(TOKENS.photo)} после входа, а самый первый
              кадр бесплатно
            </p>
          </div>

          <HomeLooksTabs items={singleTemplates} imageVersions={imageVersions} />
        </div>
      </section>

      {/* 5. PHOTOSHOOT PACKS — Facee #packs */}
      <section id="packs" className="section-block">
        <div className="container">
          <div className="section-header">
            <h2>Готовые ИИ-фотосессии от 3 фото</h2>
            <p>
              Каждая фотосессия — серия от 3 фото одного образа в разных планах и ракурсах. Списывает от{" "}
              {formatTokens(PHOTOSHOOT_SHOTS_MIN * TOKENS.photo)} целиком, без доплат за отдельные кадры.
            </p>
          </div>

          <div className="collage-grid-packs">
            {photoshootTemplates.map((pack) => {
              const art = getTemplateArt(pack.slug);
              return (
                <Link key={pack.slug} href={`/templates/${pack.slug}`} className="collage-card">
                  <div className="collage-frame">
                    <div className="collage-badge">от 3 фото в наборе</div>
                    <div className="collage-main">
                      <ArtCanvas palette={art.main} id={`pack-${pack.slug}-m`} label={pack.title} />
                    </div>
                    <div className="collage-side">
                      <div className="collage-thumb">
                        <ArtCanvas palette={art.sideTop} id={`pack-${pack.slug}-t`} compact />
                      </div>
                      <div className="collage-thumb">
                        <ArtCanvas palette={art.sideBottom} id={`pack-${pack.slug}-b`} compact />
                      </div>
                    </div>
                  </div>
                  <div className="collage-caption">
                    <div className="pack-meta-row">
                      <span className="pack-price-chip">от {formatTokens(PHOTOSHOOT_SHOTS_MIN * TOKENS.photo)}</span>
                      <span className="pack-audience-chip">{audienceLabel[pack.audience]}</span>
                    </div>
                    <h3 className="collage-title">{pack.title}</h3>
                    <p className="collage-sub">{pack.summary}</p>
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="section-footer-cta">
            <Link className="btn btn-rose btn-lg" href="/templates?kind=photoshoot">
              Выбрать фотосессию
            </Link>
          </div>
        </div>
      </section>

      {/* 6. HOW IT WORKS — Facee 3-step staggered editorial section */}
      <section id="how-it-works" className="section-block">
        <div className="container">
          <div className="section-header">
            <h2>Как создать свои ИИ фото?</h2>
            <p>Три простых шага к персональной онлайн-фотосессии без подготовки и поездок в студию</p>
          </div>

          <div className="steps-grid">
            <div className="step-card">
              <div className="step-meta">
                <span className="step-num">01</span>
                <h3 className="step-title">Выберите образ</h3>
                <p className="step-text">
                  Личный портрет, парный кадр или готовую фотосессию от 3 фото — писать промпты не нужно.
                </p>
              </div>
              <div className="step-visual">
                <StepChooseIllustration />
              </div>
            </div>

            <div className="step-card step-card--reversed">
              <div className="step-meta">
                <span className="step-num">02</span>
                <h3 className="step-title">Загрузите свои фото</h3>
                <p className="step-text">
                  Одно фото для личного образа, два для парного или столько, сколько допускает выбранный семейный образ.
                </p>
              </div>
              <div className="step-visual">
                <StepUploadIllustration />
              </div>
            </div>

            <div className="step-card">
              <div className="step-meta">
                <span className="step-num">03</span>
                <h3 className="step-title">Заберите результат</h3>
                <p className="step-text">
                  Пробный кадр готов сразу с двумя вариантами. Войдите по почте — снимем водяной знак и начислим 50
                  токенов.
                </p>
              </div>
              <div className="step-visual">
                <StepResultIllustration />
              </div>
            </div>
          </div>

          <div className="section-footer-cta">
            <Link className="btn btn-rose btn-lg" href="/templates">
              Создать свою фотосессию
            </Link>
          </div>
        </div>
      </section>

      {/* 7. STUDIO VS MOJKADR COMPARISON */}
      <section className="section-block">
        <div className="container">
          <div className="section-header">
            <h2>{startPhotos} готовых фото: студия и МойКадр</h2>
            <p>
              Обычный час с фотографом даёт около {startPhotos} обработанных снимков. Сравните, что вы получаете за
              сопоставимое число фото
            </p>
          </div>

          <div className="studio-compare-grid">
            <div className="editorial-card studio-compare-card">
              <div className="studio-compare-head">
                <span className="studio-compare-tag">Обычная съёмка</span>
                <h3>Фотосессия в студии</h3>
                <div className="studio-compare-price">
                  <strong>от 5 000 ₽</strong>
                  <span>за ~{startPhotos} обработанных фото</span>
                </div>
              </div>

              <ul className="studio-compare-list studio-compare-list--muted">
                <li>
                  <span>Результат</span>
                  <strong>~{startPhotos} фото за 1 час съёмки</strong>
                </li>
                <li>
                  <span>Локации и образы</span>
                  <strong>1 студия, 1–2 образа</strong>
                </li>
                <li>
                  <span>Время</span>
                  <strong>Запись, подбор одежды, дорога + ретушь 5–14 дней</strong>
                </li>
                <li>
                  <span>Подготовка</span>
                  <strong>Поиск фотографа, аренда зала, визаж</strong>
                </li>
                <li>
                  <span>Парные и семейные</span>
                  <strong>Нужно подгадывать общий день и место для всех</strong>
                </li>
              </ul>
            </div>

            <div className="editorial-card editorial-card--warm studio-compare-card studio-compare-card--featured">
              <div className="studio-compare-head">
                <span className="studio-compare-tag studio-compare-tag--accent">В 10 раз дешевле</span>
                <h3>МойКадр</h3>
                <div className="studio-compare-price">
                  <strong>от {formatRub(startPack.priceRub)}</strong>
                  <span>за {startPhotos} готовых фото</span>
                </div>
              </div>

              <ul className="studio-compare-list">
                <li>
                  <span>Результат</span>
                  <strong>{startPhotos} готовых фото по вашему снимку</strong>
                </li>
                <li>
                  <span>Локации и образы</span>
                  <strong>Любые образы: дом, город, парк, море, вечер</strong>
                </li>
                <li>
                  <span>Время</span>
                  <strong>Готово за несколько минут</strong>
                </li>
                <li>
                  <span>Подготовка</span>
                  <strong>Без студии, визажиста и поездок</strong>
                </li>
                <li>
                  <span>Парные и семейные</span>
                  <strong>Можно делать групповые фото</strong>
                </li>
              </ul>

              <div className="studio-compare-actions">
                <Link className="btn btn-rose btn-lg" href="/templates">
                  Попробовать первое фото бесплатно
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="tariffs" className="section-block">
        <div className="container">
          <div className="section-header">
            <h2>Тарифы и токены</h2>
            <p>
              Одно фото стоит {formatTokens(TOKENS.photo)}. Фотосессия — от {PHOTOSHOOT_SHOTS_MIN} до {PHOTOSHOOT_SHOTS_MAX}{" "}
              кадров, по {formatTokens(TOKENS.photo)} за кадр, от {formatTokens(PHOTOSHOOT_SHOTS_MIN * TOKENS.photo)}.
              Pro-качество удваивает цену кадра: {formatTokens(TOKENS.photoPro)} за фото и {formatTokens(TOKENS.photoPro)} за
              каждый кадр набора.
              Пакет «Старт» за 499 ₽ даёт 20 фото (24,95 ₽ за кадр), пакет «Максимум» за 990 ₽ — 50 фото (19,80 ₽ за кадр).
              После подтверждения почты начисляется {TOKENS.welcome} бесплатных токенов — одно фото.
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
                      <span>Фотосессия от 3 фото (от 30 т.)</span>
                      <strong>от {formatRub(rubForTokens(pack.priceRub, pack.tokens, PHOTOSHOOT_SHOTS_MIN * TOKENS.photo))}</strong>
                    </div>
                  </div>

                  <p className="price-note">{pack.note}</p>

                  <Link
                    className={isBest ? "btn btn-rose btn-lg" : "btn btn-dark btn-lg"}
                    href={viewer.user ? "/pricing" : "/login?next=/pricing"}
                  >
                    {viewer.user ? `Пополнить «${pack.title}»` : `Выбрать «${pack.title}»`}
                  </Link>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. FAQ — Facee accordion */}
      <section id="faq" className="section-block">
        <div className="container-narrow">
          <div className="section-header">
            <h2>Часто задаваемые вопросы</h2>
          </div>

          <div className="faq-list">
            {FAQ_ITEMS.map((item) => (
              <details key={item.q} className="faq-item">
                <summary className="faq-summary">{item.q}</summary>
                <p className="faq-answer">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* 9. DARK CONVERSION BANNER — Facee #banner */}
      <section className="section-block" style={{ paddingTop: 16 }}>
        <div className="container">
          <div className="cta-banner">
            <div className="cta-banner-body">
              <h2 className="cta-banner-title">Готовы создать свою фотосессию с ИИ?</h2>
              <p className="cta-banner-text">
                Выберите готовый образ, загрузите снимок и посмотрите первый результат бесплатно — без студии, макияжа и
                долгой подготовки.
              </p>
              <div>
                <Link className="btn btn-white btn-lg" href="/templates">
                  Создать фотосессию →
                </Link>
              </div>
            </div>

            <div className="cta-banner-visual" aria-hidden="true">
              <div className="cta-banner-slot">
                <ArtCanvas palette={getTemplateArt("mokrye-volosy-studiynyy-byuti-portret").main} id="banner-1" compact />
              </div>
              <div className="cta-banner-stack">
                <div className="cta-banner-slot">
                  <ArtCanvas palette={getTemplateArt("retro-nuar").main} id="banner-2" compact />
                </div>
                <div className="cta-banner-slot">
                  <ArtCanvas palette={getTemplateArt("vsya-semya-v-sbore").main} id="banner-3" compact />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
