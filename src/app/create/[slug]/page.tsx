import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CreateAgeScope, SceneAgeText } from "@/components/create-age-scope";
import { CreateForm } from "@/components/create-form";
import { UnavailableLook } from "@/components/unavailable-look";
import { ArtCanvas } from "@/components/template-artwork";
import { FREE_FRAMES_GONE_MESSAGE } from "@/lib/messages";
import {
  PHOTOSHOOT_SHOTS_MAX,
  PHOTOSHOOT_SHOTS_MIN,
  SHOTS_IN_SET,
  TOKENS,
  isPhotoshootShotCount,
  parseChosenShot,
  photoshootTokenCost,
} from "@/lib/policy";
import { readProviderConfig } from "@/lib/provider-config";
import { paintArt } from "@/lib/catalog-edit";
import { readImageVersions } from "@/lib/catalog-store";
import { loadTemplate } from "@/lib/live-catalog";
import { visitorTemplate } from "@/lib/scene-age";
import { artForTemplate } from "@/lib/template-art";
import { audienceLabel, genderLabel, isPublicTemplate, kindLabel, lookAsksAge } from "@/lib/templates";
import { readViewer } from "@/lib/viewer";
import { formatTokens } from "@/lib/words";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mode?: string; shot?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const template = await loadTemplate((await params).slug);
  if (template && !isPublicTemplate(template)) return { title: "Образ недоступен" };
  return { title: template ? `Собрать «${visitorTemplate(template).title}»` : "Собрать фото" };
}

export default async function CreatePage({ params, searchParams }: Props) {
  const template = await loadTemplate((await params).slug);
  if (!template) notFound();
  if (!isPublicTemplate(template)) return <UnavailableLook />;

  const query = await searchParams;
  const requested = query.mode;
  const viewer = await readViewer();
  const art = paintArt(artForTemplate(template), await readImageVersions());
  const visible = visitorTemplate(template);
  const chosenShot = parseChosenShot(query.shot, visible.shots) ?? visible.shots[0];

  const intent: "trial" | "set" | "photo" =
    template.kind === "photoshoot" && requested === "trial"
      ? "trial"
      : template.kind === "photoshoot" && requested === "photo"
        ? "photo"
        : template.kind === "photoshoot"
          ? "set"
          : "photo";

  const trialAvailable = !viewer.user && !viewer.trialUsed && !viewer.freeFramesClosed;
  const seriesFrames = isPhotoshootShotCount(template.shots.length) ? template.shots.length : SHOTS_IN_SET;
  const oneFromSeries = template.kind === "photoshoot" && intent !== "set";
  let block: string | null = null;
  let submitLabel = "Собрать";

  if (intent === "trial" || (intent === "photo" && template.kind !== "photoshoot" && !viewer.user && !viewer.trialUsed)) {
    if (viewer.user) block = "Пробный кадр доступен только до регистрации.";
    else if (viewer.freeFramesClosed) block = FREE_FRAMES_GONE_MESSAGE;
    else if (viewer.trialUsed) block = "Бесплатное фото с этого подключения уже собрано.";
    else submitLabel = "Собрать бесплатно с водяным знаком";
  } else if (!viewer.user) {
    block =
      intent === "set"
        ? `Фотосессия откроется после входа по почте. Число кадров выбирается от ${PHOTOSHOOT_SHOTS_MIN} до ${PHOTOSHOOT_SHOTS_MAX}.`
        : intent === "photo" && template.kind === "photoshoot"
          ? `Один кадр из серии откроется после входа и стоит ${formatTokens(TOKENS.photo)}.`
          : "Бесплатное фото уже использовано. Войдите, чтобы продолжить за токены.";
  } else {
    const floor = intent === "set" ? photoshootTokenCost(PHOTOSHOOT_SHOTS_MIN) : TOKENS.photo;
    if (viewer.user.tokens < floor) {
      block = `Нужно ${formatTokens(floor)}, на балансе ${formatTokens(viewer.user.tokens)}.`;
    } else if (intent !== "set") {
      submitLabel = `Списать ${formatTokens(TOKENS.photo)} и собрать фото`;
    }
  }

  const provider = readProviderConfig();
  const crossBorder = provider.provider === "fal";
  const showTrial =
    intent === "trial" || (template.kind !== "photoshoot" && intent === "photo" && !viewer.user && trialAvailable);
  const createPath =
    intent === "set"
      ? `/create/${template.slug}?mode=set`
      : intent === "photo" && template.kind === "photoshoot"
        ? `/create/${template.slug}?mode=photo${chosenShot ? `&shot=${encodeURIComponent(chosenShot.id)}` : ""}`
        : `/create/${template.slug}`;
  const loginHref = `/login?next=${encodeURIComponent(createPath)}`;

  return (
    <CreateAgeScope>
    <div className="container">
      <header className="page-hero">
        <nav className="breadcrumbs" aria-label="Хлебные крошки">
          <Link href="/">Главная</Link>
          <span>/</span>
          <Link href="/templates">Образы</Link>
          <span>/</span>
          <Link href={`/templates/${template.slug}`}>
            <SceneAgeText text={visitorTemplate(template).title} />
          </Link>
          <span>/</span>
          <span>Загрузка</span>
        </nav>
        <p className="page-eyebrow">
          {kindLabel[template.kind]} · {audienceLabel[template.audience]}
          {template.gender ? ` · ${genderLabel[template.gender]}` : ""}
        </p>
        <h1 className="page-title">
          {showTrial
            ? "Собрать пробное фото"
            : intent === "set"
              ? "Собрать фотосессию"
              : template.kind === "photoshoot"
                ? "Собрать один кадр"
                : "Собрать новое фото"}
        </h1>
        <p className="page-lede">{template.input.hint}</p>
      </header>

      <div className="studio-layout">
        <div className="studio-card">
          {showTrial && template.kind === "photoshoot" ? (
            <div className="alert alert-info" style={{ marginBottom: 18 }}>
              <p>
                Бесплатно откроется один выбранный кадр набора. Остальные кадры и вся серия — после входа,
                от {PHOTOSHOOT_SHOTS_MIN} до {PHOTOSHOOT_SHOTS_MAX}, от{" "}
                {formatTokens(photoshootTokenCost(PHOTOSHOOT_SHOTS_MIN))}. Один кадр после входа стоит{" "}
                {formatTokens(TOKENS.photo)}.
              </p>
            </div>
          ) : null}

          {block ? (
            <div className="alert alert-warn">
              <p>{block}</p>
              <div className="action-bar" style={{ marginBottom: 0 }}>
                {!viewer.user ? (
                  <Link className="btn btn-rose" href={loginHref}>
                    Войти по почте
                  </Link>
                ) : (
                  <Link className="btn btn-rose" href="/pricing">
                    Посмотреть пакеты токенов
                  </Link>
                )}
                {template.kind === "photoshoot" && trialAvailable ? (
                  <Link className="btn btn-outline" href={`/create/${template.slug}?mode=trial`}>
                    Сначала один кадр бесплатно
                  </Link>
                ) : null}
                {template.kind === "photoshoot" && intent === "set" && viewer.user && viewer.user.tokens >= TOKENS.photo ? (
                  <Link className="btn btn-outline" href={`/create/${template.slug}?mode=photo`}>
                    Собрать один кадр за {formatTokens(TOKENS.photo)}
                  </Link>
                ) : null}
              </div>
            </div>
          ) : (
            <CreateForm
              templateSlug={template.slug}
              mode={intent === "set" ? "set" : showTrial ? "trial" : "photo"}
              min={template.input.min}
              max={template.input.max}
              submitLabel={submitLabel}
              crossBorder={crossBorder}
              askAge={lookAsksAge(template.audience)}
              askSceneAge={Boolean(template.sceneAge)}
              frameChoice={
                viewer.user && intent === "set" && !block
                  ? {
                      min: PHOTOSHOOT_SHOTS_MIN,
                      max: PHOTOSHOOT_SHOTS_MAX,
                      initial: seriesFrames,
                      baseEach: TOKENS.photo,
                      proEach: TOKENS.photoPro,
                      balance: viewer.user.tokens,
                    }
                  : undefined
              }
              shotChoice={
                oneFromSeries && !block && chosenShot
                  ? {
                      shots: visible.shots.map((shot) => ({ id: shot.id, title: shot.title })),
                      initial: chosenShot.id,
                    }
                  : undefined
              }
              proChoice={
                viewer.user && !showTrial && intent !== "set"
                  ? {
                      base: TOKENS.photo,
                      pro: TOKENS.photoPro,
                      balance: viewer.user.tokens,
                    }
                  : undefined
              }
            />
          )}
        </div>

        <aside className="detail-sidebar">
          <div style={{ borderRadius: 16, overflow: "hidden", aspectRatio: "4 / 4.2" }}>
            <ArtCanvas palette={art.main} id={`studio-${template.slug}`} label={visitorTemplate(template).title} />
          </div>
          <div>
            <h2 className="display-title" style={{ fontSize: "1.4rem", marginBottom: 6 }}>
              <SceneAgeText text={visitorTemplate(template).title} />
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>
              {template.summary}
            </p>
          </div>
          <ul className="check-list" style={{ marginTop: 4 }}>
            <li>
              <span className="check-icon" aria-hidden="true">1</span>
              <span>Снимок анфас, лицо хорошо освещено и не закрыто очками или волосами.</span>
            </li>
            <li>
              <span className="check-icon" aria-hidden="true">2</span>
              <span>Поддерживаются JPG, PNG, WEBP и HEIC с iPhone, до 8 МБ каждый файл.</span>
            </li>
            <li>
              <span className="check-icon" aria-hidden="true">3</span>
              <span>
                {crossBorder
                  ? "Снимок уходит в fal.ai в США, чтобы собрать кадр, и не используется для обучения модели МойКадра."
                  : "Пока включён макет, снимок на модель не отправляется."}
              </span>
            </li>
          </ul>
        </aside>
      </div>
    </div>
    </CreateAgeScope>
  );
}
