import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { tokenCost } from "@/lib/pricing";
import { TOKENS } from "@/lib/policy";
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
  const trialAvailable = !viewer.user && !viewer.trialUsed;
  const cost = tokenCost(template.kind);
  const loginSet = `/login?next=${encodeURIComponent(`/create/${template.slug}?mode=set`)}`;
  const loginPhoto = `/login?next=${encodeURIComponent(`/create/${template.slug}`)}`;

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">
          {kindLabel[template.kind]} · {audienceLabel[template.audience]}
        </p>
        <h1>{template.title}</h1>
        <p className="lede">{template.summary}</p>
      </header>
      <div className="grid">
        <section className="panel" style={{ padding: 16 }}>
          <h2>Что получится</h2>
          <ol>
            {template.shots.map((shot) => (
              <li key={shot.id}>
                <strong>{shot.title}. </strong>
                {shot.note}
              </li>
            ))}
          </ol>
          <p>{template.input.hint}</p>
          <p>
            Стоимость после входа: {formatTokens(cost)}. Одно фото всегда {formatTokens(TOKENS.photo)}, набор всегда{" "}
            {formatTokens(TOKENS.photoshoot)}.
          </p>
        </section>
        <section className="panel" style={{ padding: 16 }}>
          <h2>Дальше</h2>
          {template.kind === "photo" ? (
            trialAvailable ? (
              <Link className="button" href={`/create/${template.slug}`}>
                Создать бесплатно
              </Link>
            ) : viewer.user ? (
              <Link className="button" href={`/create/${template.slug}`}>
                Собрать за {formatTokens(TOKENS.photo)}
              </Link>
            ) : (
              <Link className="button" href={loginPhoto}>
                Войти и продолжить
              </Link>
            )
          ) : (
            <div className="actions">
              {viewer.user ? (
                <Link className="button" href={`/create/${template.slug}?mode=set`}>
                  Собрать 6 фото за {formatTokens(TOKENS.photoshoot)}
                </Link>
              ) : (
                <Link className="button" href={loginSet}>
                  Войти, чтобы собрать набор
                </Link>
              )}
              {trialAvailable ? (
                <Link className="button secondary" href={`/create/${template.slug}?mode=trial`}>
                  Сначала один кадр бесплатно
                </Link>
              ) : null}
            </div>
          )}
          {!viewer.user ? (
            <p className="muted">После первой почты начисляется {formatTokens(TOKENS.welcome)}. На набор этого мало.</p>
          ) : (
            <p className="muted">Сейчас на балансе {formatTokens(viewer.user.tokens)}.</p>
          )}
        </section>
      </div>
    </>
  );
}
