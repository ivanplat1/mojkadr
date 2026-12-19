import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { TemplatePhotos } from "@/components/template-photos";
import { UnavailableLook } from "@/components/unavailable-look";
import { FREE_FRAMES_GONE_MESSAGE } from "@/lib/messages";
import {
  PHOTOSHOOT_SHOTS_MAX,
  PHOTOSHOOT_SHOTS_MIN,
  TOKENS,
  photoshootTokenCost,
} from "@/lib/policy";
import { tokenCost } from "@/lib/pricing";
import { paintArt } from "@/lib/catalog-edit";
import { readImageVersions } from "@/lib/catalog-store";
import { lookPreviewBadge } from "@/lib/catalog-search";
import { loadTemplate } from "@/lib/live-catalog";
import { visitorTemplate } from "@/lib/scene-age";
import { artForTemplate } from "@/lib/template-art";
import { audienceLabel, genderLabel, isPublicTemplate, kindLabel } from "@/lib/templates";
import { readViewer } from "@/lib/viewer";
import { formatTokens } from "@/lib/words";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const template = await loadTemplate((await params).slug);
  if (template && !isPublicTemplate(template)) return { title: "Образ недоступен" };
  return { title: template ? visitorTemplate(template).title : "Образ" };
}

export default async function TemplatePage({ params }: Props) {
  const loaded = await loadTemplate((await params).slug);
  if (!loaded) notFound();
  if (!isPublicTemplate(loaded)) return <UnavailableLook />;
  const template = visitorTemplate(loaded);

  const viewer = await readViewer();
  const art = paintArt(artForTemplate(template), await readImageVersions());
  const trialAvailable = !viewer.user && !viewer.trialUsed && !viewer.freeFramesClosed;
  const cost = tokenCost("photo");
  const loginSet = `/login?next=${encodeURIComponent(`/create/${template.slug}?mode=set`)}`;
  const loginPhoto = `/login?next=${encodeURIComponent(`/create/${template.slug}`)}`;
  const loginOne = `/login?next=${encodeURIComponent(`/create/${template.slug}?mode=photo`)}`;

  return (
    <div className="container">
      <header className="page-hero">
        <nav className="breadcrumbs" aria-label="Хлебные крошки">
          <Link href="/">Главная</Link>
          <span>/</span>
          <Link href="/templates">Образы</Link>
          <span>/</span>
          <span>{template.title}</span>
        </nav>
        <p className="page-eyebrow">
          {kindLabel[template.kind]} · {audienceLabel[template.audience]}
          {template.gender ? ` · ${genderLabel[template.gender]}` : ""}
        </p>
        <h1 className="page-title">{template.title}</h1>
        <p className="page-lede">{template.summary}</p>
      </header>

      <div className="detail-layout">
        <div className="detail-visual-card">
          <TemplatePhotos
            layout={
              template.kind === "photoshoot" && art.frames && art.frames.length === template.shots.length
                ? "frames"
                : template.kind === "photoshoot"
                  ? "collage"
                  : "single"
            }
            badge={lookPreviewBadge(template)}
            shots={
              template.kind === "photoshoot" && art.frames && art.frames.length === template.shots.length
                ? art.frames.map((image, idx) => ({
                    image,
                    title: template.shots[idx]?.title ?? template.title,
                    position: "center 16%",
                    palette: art.main,
                  }))
                : template.kind === "photoshoot"
                  ? [
                      {
                        image: art.main.image,
                        title: art.main.mood,
                        position: art.main.imagePosition,
                        palette: art.main,
                      },
                      {
                        image: art.sideTop.image,
                        title: art.sideTop.mood,
                        position: art.sideTop.imagePosition,
                        palette: art.sideTop,
                      },
                      {
                        image: art.sideBottom.image,
                        title: art.sideBottom.mood,
                        position: art.sideBottom.imagePosition,
                        palette: art.sideBottom,
                      },
                    ]
                  : [
                      {
                        image: art.main.image,
                        title: template.title,
                        position: art.main.imagePosition,
                        palette: art.main,
                      },
                    ]
            }
          />

          <h2 className="display-title" style={{ fontSize: "1.55rem", marginTop: 24 }}>
            {template.kind === "photoshoot" ? "Какие кадры входят в серию" : "Композиция кадра"}
          </h2>

          <ol className="detail-shots-list">
            {template.shots.map((shot, idx) => (
              <li key={shot.id} className="detail-shot-item">
                <strong>
                  0{idx + 1}. {shot.title}
                </strong>
                <span>{shot.note}</span>
              </li>
            ))}
          </ol>
        </div>

        <aside className="detail-sidebar">
          <div className="detail-price-box">
            <div>
              <strong>
                {template.kind === "photoshoot"
                  ? `от ${formatTokens(photoshootTokenCost(PHOTOSHOOT_SHOTS_MIN))}`
                  : formatTokens(cost)}
              </strong>
              <br />
              <span>
                {template.kind === "photoshoot"
                  ? `За серию от ${PHOTOSHOOT_SHOTS_MIN} фото. Один кадр стоит ${formatTokens(TOKENS.photo)}. На сборке можно выбрать от ${PHOTOSHOOT_SHOTS_MIN} до ${PHOTOSHOOT_SHOTS_MAX}.`
                  : "За готовый кадр после входа"}
              </span>
            </div>
            {trialAvailable ? <span className="pack-price-chip">1-е фото бесплатно</span> : null}
          </div>

          <p className="muted" style={{ margin: 0 }}>
            <strong>Что понадобится:</strong> {template.input.hint}
          </p>

          <div className="form-stack" style={{ gap: 10 }}>
            {template.kind === "photo" ? (
              trialAvailable ? (
                <Link className="btn btn-rose btn-lg" href={`/create/${template.slug}`}>
                  Создать фото бесплатно
                </Link>
              ) : viewer.user ? (
                <Link className="btn btn-rose btn-lg" href={`/create/${template.slug}`}>
                  Собрать за {formatTokens(TOKENS.photo)}
                </Link>
              ) : (
                <Link className="btn btn-rose btn-lg" href={loginPhoto}>
                  Войти и продолжить
                </Link>
              )
            ) : (
              <>
                {viewer.user ? (
                  <Link className="btn btn-rose btn-lg" href={`/create/${template.slug}?mode=set`}>
                    Собрать фотосессию от {formatTokens(photoshootTokenCost(PHOTOSHOOT_SHOTS_MIN))}
                  </Link>
                ) : (
                  <Link className="btn btn-rose btn-lg" href={loginSet}>
                    Войти, чтобы собрать набор
                  </Link>
                )}
                {viewer.user ? (
                  <Link className="btn btn-outline" href={`/create/${template.slug}?mode=photo`}>
                    Собрать один кадр за {formatTokens(TOKENS.photo)}
                  </Link>
                ) : trialAvailable ? (
                  <Link className="btn btn-outline" href={`/create/${template.slug}?mode=trial`}>
                    Сначала один кадр бесплатно
                  </Link>
                ) : (
                  <Link className="btn btn-outline" href={loginOne}>
                    Войти, чтобы собрать один кадр
                  </Link>
                )}
              </>
            )}
          </div>

          <div className="alert alert-info">
            {!viewer.user ? (
              <p>
                {viewer.freeFramesClosed ? (
                  FREE_FRAMES_GONE_MESSAGE
                ) : (
                  <>
                    После ссылки или кода из письма начисляется <strong>{formatTokens(TOKENS.welcome)}</strong>. Пробный кадр
                    сохраняется и после входа открывается без водяного знака.
                  </>
                )}
              </p>
            ) : (
              <p>
                Сейчас на вашем балансе <strong>{formatTokens(viewer.user.tokens)}</strong>.{" "}
                {viewer.user.tokens < (template.kind === "photoshoot" ? TOKENS.photo : cost) ? (
                  <>
                    Не хватает на этот образ — посмотрите <Link href="/pricing" style={{ color: "var(--rose-600)", textDecoration: "underline" }}>пакеты токенов</Link>.
                  </>
                ) : template.kind === "photoshoot" &&
                  viewer.user.tokens < photoshootTokenCost(PHOTOSHOOT_SHOTS_MIN) ? (
                  <>
                    На один кадр баланса хватает. На серию от {PHOTOSHOOT_SHOTS_MIN} фото нужно от {formatTokens(photoshootTokenCost(PHOTOSHOOT_SHOTS_MIN))}.
                  </>
                ) : (
                  "Баланса хватает для запуска."
                )}
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
