import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ArtCanvas } from "@/components/template-artwork";
import { TOKENS } from "@/lib/policy";
import { tokenCost } from "@/lib/pricing";
import { getTemplateArt } from "@/lib/template-art";
import { audienceLabel, getTemplate, kindLabel } from "@/lib/templates";
import { readViewer } from "@/lib/viewer";
import { formatTokens } from "@/lib/words";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const template = getTemplate((await params).slug);
  return { title: template?.title ?? "Образ" };
}

export default async function TemplatePage({ params }: Props) {
  const template = getTemplate((await params).slug);
  if (!template) notFound();

  const viewer = await readViewer();
  const art = getTemplateArt(template.slug);
  const trialAvailable = !viewer.user && !viewer.trialUsed;
  const cost = tokenCost(template.kind);
  const loginSet = `/login?next=${encodeURIComponent(`/create/${template.slug}?mode=set`)}`;
  const loginPhoto = `/login?next=${encodeURIComponent(`/create/${template.slug}`)}`;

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
        </p>
        <h1 className="page-title">{template.title}</h1>
        <p className="page-lede">{template.summary}</p>
      </header>

      <div className="detail-layout">
        <div className="detail-visual-card">
          {template.kind === "photoshoot" && art.frames && art.frames.length === template.shots.length ? (
            <div className="detail-frames">
              {art.frames.map((image, idx) => {
                const shot = template.shots[idx];
                return (
                  <figure className="detail-frame" key={shot?.id ?? image}>
                    <div className="detail-frame-photo">
                      <ArtCanvas
                        palette={{
                          ...art.main,
                          image,
                          mood: shot?.title ?? template.title,
                          imagePosition: "center 16%",
                        }}
                        id={`detail-${template.slug}-f${idx}`}
                        label={shot?.title ?? template.title}
                        compact
                      />
                    </div>
                    {shot ? <figcaption>{shot.title}</figcaption> : null}
                  </figure>
                );
              })}
            </div>
          ) : template.kind === "photoshoot" ? (
            <div className="collage-frame">
              <div className="collage-badge">{template.shots.length} фото в одном образе</div>
              <div className="collage-main">
                <ArtCanvas palette={art.main} id={`detail-${template.slug}-m`} label={template.title} />
              </div>
              <div className="collage-side">
                <div className="collage-thumb">
                  <ArtCanvas palette={art.sideTop} id={`detail-${template.slug}-t`} compact />
                </div>
                <div className="collage-thumb">
                  <ArtCanvas palette={art.sideBottom} id={`detail-${template.slug}-b`} compact />
                </div>
              </div>
            </div>
          ) : (
            <div style={{ borderRadius: 18, overflow: "hidden", aspectRatio: "4 / 4.4" }}>
              <ArtCanvas palette={art.main} id={`detail-${template.slug}`} label={template.title} />
            </div>
          )}

          <h2 className="display-title" style={{ fontSize: "1.55rem", marginTop: 24 }}>
            {template.kind === "photoshoot" ? "Какие 6 кадров входят в серию" : "Композиция кадра"}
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
              <strong>{formatTokens(cost)}</strong>
              <br />
              <span>{template.kind === "photoshoot" ? "За всю серию из 6 фото" : "За готовый кадр после входа"}</span>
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
                    Собрать 6 фото за {formatTokens(TOKENS.photoshoot)}
                  </Link>
                ) : (
                  <Link className="btn btn-rose btn-lg" href={loginSet}>
                    Войти, чтобы собрать набор
                  </Link>
                )}
                {trialAvailable ? (
                  <Link className="btn btn-outline" href={`/create/${template.slug}?mode=trial`}>
                    Сначала один кадр бесплатно
                  </Link>
                ) : null}
              </>
            )}
          </div>

          <div className="alert alert-info">
            {!viewer.user ? (
              <p>
                Первой почте начисляется <strong>{formatTokens(TOKENS.welcome)}</strong>. Пробный кадр сохраняется и
                после входа открывается без водяного знака.
              </p>
            ) : (
              <p>
                Сейчас на вашем балансе <strong>{formatTokens(viewer.user.tokens)}</strong>.{" "}
                {viewer.user.tokens < cost ? (
                  <>
                    Не хватает на этот образ — посмотрите <Link href="/pricing" style={{ color: "var(--rose-600)", textDecoration: "underline" }}>пакеты токенов</Link>.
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
