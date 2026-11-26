import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CreateForm } from "@/components/create-form";
import { tokenCost } from "@/lib/pricing";
import { TOKENS } from "@/lib/policy";
import { getTemplate } from "@/lib/templates";
import { readViewer } from "@/lib/viewer";
import { formatTokens } from "@/lib/words";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mode?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const template = getTemplate((await params).slug);
  return { title: template ? `Собрать «${template.title}»` : "Собрать фото" };
}

export default async function CreatePage({ params, searchParams }: Props) {
  const template = getTemplate((await params).slug);
  if (!template) notFound();

  const requested = (await searchParams).mode;
  const viewer = await readViewer();
  const intent: "trial" | "set" | "photo" =
    template.kind === "photoshoot" && requested === "trial"
      ? "trial"
      : template.kind === "photoshoot"
        ? "set"
        : "photo";

  const trialAvailable = !viewer.user && !viewer.trialUsed;
  let block: string | null = null;
  let submitLabel = "Собрать";

  if (intent === "trial" || (intent === "photo" && trialAvailable)) {
    if (viewer.user) block = "Пробный кадр доступен только до регистрации.";
    else if (viewer.trialUsed) block = "Бесплатное фото в этой сессии уже собрано.";
    else submitLabel = "Собрать бесплатно, с водяным знаком";
  } else if (!viewer.user) {
    block =
      intent === "set"
        ? "Набор из 6 фото откроется после входа."
        : "Бесплатное фото уже использовано. Войдите, чтобы продолжить за токены.";
  } else {
    const cost = intent === "set" ? tokenCost("photoshoot") : TOKENS.photo;
    if (viewer.user.tokens < cost) {
      block = `Нужно ${formatTokens(cost)}, на балансе ${formatTokens(viewer.user.tokens)}.`;
    } else {
      submitLabel = intent === "set" ? `Списать ${formatTokens(cost)} и собрать набор` : `Списать ${formatTokens(cost)}`;
    }
  }

  const showTrial = intent === "trial" || (intent === "photo" && !viewer.user && trialAvailable);
  const loginHref = `/login?next=${encodeURIComponent(intent === "set" ? `/create/${template.slug}?mode=set` : `/create/${template.slug}`)}`;

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">{template.title}</p>
        <h1>{showTrial ? "Пробное фото" : intent === "set" ? "Фотосессия из 6 кадров" : "Новое фото"}</h1>
        <p className="lede">{template.input.hint}</p>
      </header>
      {showTrial && template.kind === "photoshoot" ? (
        <p className="note">
          Бесплатно откроется первый кадр набора: «{template.shots[0]?.title}». Остальные пять — после входа и{" "}
          {formatTokens(TOKENS.photoshoot)}.
        </p>
      ) : null}
      {block ? (
        <div className="warn">
          <p>{block}</p>
          <div className="actions">
            {!viewer.user ? (
              <Link className="button" href={loginHref}>
                Войти
              </Link>
            ) : (
              <Link className="button" href="/pricing">
                Как устроены пакеты
              </Link>
            )}
            {template.kind === "photoshoot" && trialAvailable ? (
              <Link className="button secondary" href={`/create/${template.slug}?mode=trial`}>
                Один кадр бесплатно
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
        />
      )}
    </>
  );
}
