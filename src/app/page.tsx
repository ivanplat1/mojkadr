import Link from "next/link";

import { HomeLooksTabs } from "@/components/home-looks-tabs";
import {
  StepChooseIllustration,
  StepResultIllustration,
  StepUploadIllustration,
} from "@/components/step-illustrations";
import { ArtCanvas } from "@/components/template-artwork";
import { TOKENS } from "@/lib/policy";
import { PACKS, formatRub, rubForTokens } from "@/lib/pricing";
import { getTemplateArt } from "@/lib/template-art";
import { audienceLabel, templates } from "@/lib/templates";
import { formatTokens } from "@/lib/words";

const COLLECTIONS = [
  {
    audience: "self" as const,
    title: "Идеи для личных ИИ-фото",
    subtitle: "Свет у окна, вечер в городе, цветы, прогулка и нарядные образы для ленты",
    photos: [
      { slug: "svet-u-okna", slot: "main" as const },
      { slug: "obraz-s-tsvetami", slot: "main" as const },
      { slug: "vecher-v-gorode", slot: "main" as const },
    ],
  },
  {
    audience: "couple" as const,
    title: "Идеи для парных ИИ-фото",
    subtitle: "Совместный кадр или серия из 6 фото по двум отдельным снимкам",
    photos: [
      { slug: "vyhodnye-vdvoem", slot: "main" as const },
      { slug: "kadr-vdvoem", slot: "main" as const },
      { slug: "vyhodnye-vdvoem", slot: "sideTop" as const },
    ],
  },
  {
    audience: "family" as const,
    title: "Идеи для семейных ИИ-фото",
    subtitle: "Тёплый домашний портрет и серия выходного дня без сборов в студию",
    photos: [
      { slug: "semeynye-vyhodnye", slot: "main" as const },
      { slug: "semeyny-portret", slot: "main" as const },
      { slug: "semeynye-vyhodnye", slot: "sideTop" as const },
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: "Что такое МойКадр и как он работает?",
    a: "МойКадр — веб-сервис для создания одиночных ИИ-фото и готовых фотосессий из 6 кадров по вашим снимкам. Вы выбираете готовый образ из каталога, загружаете фото анфас и получаете серию кадров без фотографа, студии и написания промптов.",
  },
  {
    q: "Правда ли можно сделать первое фото бесплатно и до регистрации?",
    a: "Да. Гость может выбрать образ, загрузить фото и сразу получить пробный кадр с водяным знаком. До входа можно сделать ещё 2 варианта, чтобы довести кадр. При входе этот результат не пропадает — водяной знак снимается, а на баланс начисляются 50 приветственных токенов.",
  },
  {
    q: "Чем отличается одно фото от фотосессии?",
    a: "Одиночное фото — это один готовый кадр за 10 токенов. Фотосессия — целая серия из 6 кадров одного образа в разных ракурсах и крупностях с одной загрузки за 60 токенов.",
  },
  {
    q: "Нужно ли придумывать и писать текстовые промпты?",
    a: "Нет. В сервисе нет свободной генерации по тексту: вы всегда выбираете проверенный образ из каталога, а сценарий света и ракурсов уже собран внутри шаблона.",
  },
  {
    q: "Какие фото подойдут для загрузки?",
    a: "Обычные чёткие снимки анфас при хорошем свете в форматах JPG, PNG, WEBP или HEIC (включая фото с iPhone) размером до 8 МБ. Для личного образа нужно 1 фото, для парного — 2, для семейного — от 2 до 4.",
  },
  {
    q: "Почему сейчас на картинке макет, а не моё лицо?",
    a: "Текущая сборка — рабочий каркас продукта. В нём полностью работают правила пробника, вариантов, токенов и галереи, но нейросеть пока не подключена и пиксели ваших фото никуда не отправляются. Оплата и боевая генерация включатся после тестового прогона модели и замера себестоимости.",
  },
  {
    q: "Что происходит с моими фотографиями?",
    a: "В прототипе проверяются только формат и размер файла, а сами пиксели не сохраняются на диск. Перед подключением реальной модели появятся отдельное согласие на обработку, автоматическое удаление исходников и запрет на использование фото в обучении.",
  },
];

export default function HomePage() {
  const singleTemplates = templates.filter((item) => item.kind === "photo");
  const photoshootTemplates = templates.filter((item) => item.kind === "photoshoot");
  const marqueeTemplates = [...templates.slice(0, 8), ...templates.slice(0, 8)];

  const startPack = PACKS[0];
  const maxPack = PACKS[PACKS.length - 1];
  const startPhotos = Math.floor(startPack.tokens / TOKENS.photo);
  const startSets = Math.floor(startPack.tokens / TOKENS.photoshoot);
  const startExtraPhotos = Math.floor((startPack.tokens % TOKENS.photoshoot) / TOKENS.photo);
  const startSetPrice = rubForTokens(startPack.priceRub, startPack.tokens, TOKENS.photoshoot);
  const startPhotoPrice = rubForTokens(startPack.priceRub, startPack.tokens, TOKENS.photo);
  const maxPhotos = Math.floor(maxPack.tokens / TOKENS.photo);
  const maxSets = Math.floor(maxPack.tokens / TOKENS.photoshoot);
  const maxSetPrice = rubForTokens(maxPack.priceRub, maxPack.tokens, TOKENS.photoshoot);
  const maxPhotoPrice = rubForTokens(maxPack.priceRub, maxPack.tokens, TOKENS.photo);

  return (
    <>
      {/* 1. HERO + MARQUEE */}
      <section id="hero" className="hero-section">
        <div className="container">
          <div className="hero-top">
            <div className="hero-eyebrow">
              <span className="hero-eyebrow-dot" aria-hidden="true" />
              <span>Нейрофотосессия по вашему фото · Россия</span>
            </div>

            <h1 className="hero-title">
              <span className="hero-highlight">ИИ фото</span> с вашим лицом{" "}
              <span className="hero-italic">без фотографа и студии</span>
            </h1>

            <p className="hero-subtitle">
              Загрузите своё фото и получите один кадр или готовую фотосессию из 6 снимков — личные, парные и семейные
              образы за пару минут. Первое фото собирается бесплатно и до регистрации.
            </p>

            <div className="hero-actions">
              <Link className="btn btn-rose btn-lg" href="/templates?kind=photo">
                Создать фото бесплатно
              </Link>
              <Link className="btn btn-outline btn-lg" href="/templates?kind=photoshoot">
                Смотреть фотосессии (6 фото)
              </Link>
            </div>

            <p className="hero-micro">
              1-й кадр бесплатно с двумя вариантами · {formatTokens(TOKENS.welcome)} после входа · JPG, PNG, WEBP, HEIC
            </p>
          </div>
        </div>

        <div className="hero-marquee" aria-label="Примеры готовых образов">
          <div className="hero-marquee-track">
            {marqueeTemplates.map((template, index) => {
              const art = getTemplateArt(template.slug);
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
                    {template.kind === "photoshoot" ? "6 фото · набор" : art.badge ?? "1 фото"}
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
              <p className="highlight-value">6 кадров в наборе</p>
              <p className="highlight-desc">Полноценная фотосессия в одном образе и разных ракурсах с одной загрузки.</p>
            </div>
            <div className="highlight-card">
              <p className="highlight-value">{formatTokens(TOKENS.welcome)}</p>
              <p className="highlight-desc">Приветственный баланс на первую почту + чистое скачивание пробного кадра.</p>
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

          <HomeLooksTabs items={singleTemplates} />
        </div>
      </section>

      {/* 5. PHOTOSHOOT PACKS (6 SHOTS) — Facee #packs */}
      <section id="packs" className="section-block">
        <div className="container">
          <div className="section-header">
            <h2>Готовые ИИ-фотосессии из 6 кадров</h2>
            <p>
              Каждая фотосессия — серия из 6 кадров одного образа в разных планах и ракурсах. Списывает{" "}
              {formatTokens(TOKENS.photoshoot)} целиком, без доплат за отдельные кадры.
            </p>
          </div>

          <div className="collage-grid-packs">
            {photoshootTemplates.map((pack) => {
              const art = getTemplateArt(pack.slug);
              return (
                <Link key={pack.slug} href={`/templates/${pack.slug}`} className="collage-card">
                  <div className="collage-frame">
                    <div className="collage-badge">{pack.shots.length} фото в наборе</div>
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
                      <span className="pack-price-chip">{formatTokens(TOKENS.photoshoot)}</span>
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
            <p>Три простых шага к персональной онлайн-фотосессии без сборов и поездок в студию</p>
          </div>

          <div className="steps-grid">
            <div className="step-card">
              <div className="step-meta">
                <span className="step-num">01</span>
                <h3 className="step-title">Выберите образ</h3>
                <p className="step-text">
                  Личный портрет, парный кадр или готовую фотосессию из 6 снимков — писать промпты не нужно.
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
                  Одно фото для личного образа, два для парного или от двух до четырёх для семейного кадра.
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
            <h2>20 готовых фото: студия vs МойКадр</h2>
            <p>
              Обычный час с фотографом даёт около 20 обработанных снимков. Вот сколько те же {startPhotos} кадров
              стоят и сколько времени занимают у нас
            </p>
          </div>

          <div className="studio-compare-grid">
            <div className="editorial-card studio-compare-card">
              <div className="studio-compare-head">
                <span className="studio-compare-tag">Обычная съёмка</span>
                <h3>Фотосессия в студии · 1 час</h3>
                <div className="studio-compare-price">
                  <strong>5 000–8 000 ₽</strong>
                  <span>≈ 250–400 ₽ за 1 готовое фото</span>
                </div>
              </div>

              <ul className="studio-compare-list studio-compare-list--muted">
                <li>
                  <span>Объём на выходе</span>
                  <strong>~20 обработанных кадров</strong>
                </li>
                <li>
                  <span>Образы и локации</span>
                  <strong>1 студия, 1–2 образа</strong>
                </li>
                <li>
                  <span>Срок и усилия</span>
                  <strong>Сборы, дорога + ретушь 5–14 дней</strong>
                </li>
                <li>
                  <span>Доп. расходы</span>
                  <strong>Аренда зала, визаж, укладка</strong>
                </li>
              </ul>
            </div>

            <div className="editorial-card editorial-card--warm studio-compare-card studio-compare-card--featured">
              <div className="studio-compare-head">
                <span className="studio-compare-tag studio-compare-tag--accent">В 10 раз выгоднее</span>
                <h3>МойКадр · пакет «{startPack.title}»</h3>
                <div className="studio-compare-price">
                  <strong>{formatRub(startPack.priceRub)}</strong>
                  <span>
                    {formatRub(startPhotoPrice)} за фото · {formatRub(startSetPrice)} за серию из 6 кадров
                  </span>
                </div>
              </div>

              <ul className="studio-compare-list">
                <li>
                  <span>Объём на выходе</span>
                  <strong>
                    {startPhotos} фото ({startSets} фотосессии по 6 кадров + {startExtraPhotos} фото)
                  </strong>
                </li>
                <li>
                  <span>Образы и локации</span>
                  <strong>3+ разных образа: дом, город, парк, море, вечер</strong>
                </li>
                <li>
                  <span>Срок и усилия</span>
                  <strong>Готово за пару минут прямо с телефона</strong>
                </li>
                <li>
                  <span>Парные и семейные</span>
                  <strong>Можно собирать кадры вдвоём и семьёй без сборов</strong>
                </li>
              </ul>

              <div className="studio-compare-bonus">
                <span>
                  Пакет «{maxPack.title}»: <strong>{maxPhotos} фото</strong> ({maxSets} фотосессий по 6 кадров) за{" "}
                  <strong>{formatRub(maxPack.priceRub)}</strong> — от {formatRub(maxSetPrice)} за фотосессию (
                  {formatRub(maxPhotoPrice)} / фото)
                </span>
              </div>

              <div className="studio-compare-actions">
                <Link className="btn btn-rose btn-lg" href="/templates">
                  Попробовать первое фото бесплатно
                </Link>
                <Link className="btn btn-outline" href="/pricing">
                  Все тарифы
                </Link>
              </div>
            </div>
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
                долгих сборов.
              </p>
              <div>
                <Link className="btn btn-white btn-lg" href="/templates">
                  Создать фотосессию →
                </Link>
              </div>
            </div>

            <div className="cta-banner-visual" aria-hidden="true">
              <div className="cta-banner-slot">
                <ArtCanvas palette={getTemplateArt("prazdnichny-vyhod").main} id="banner-1" compact />
              </div>
              <div className="cta-banner-stack">
                <div className="cta-banner-slot">
                  <ArtCanvas palette={getTemplateArt("svet-u-okna").main} id="banner-2" compact />
                </div>
                <div className="cta-banner-slot">
                  <ArtCanvas palette={getTemplateArt("vyhodnye-vdvoem").main} id="banner-3" compact />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
