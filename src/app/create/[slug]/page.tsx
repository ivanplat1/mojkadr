import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CreateForm } from "@/components/create-form";
import { ArtCanvas } from "@/components/template-artwork";
import { FREE_FRAMES_GONE_MESSAGE } from "@/lib/messages";
import { TOKENS } from "@/lib/policy";
import { readProviderConfig } from "@/lib/provider-config";
import { tokenCost } from "@/lib/pricing";
import { paintArt } from "@/lib/catalog-edit";
import { readImageVersions } from "@/lib/catalog-store";
import { loadTemplate } from "@/lib/live-catalog";
import { artForTemplate } from "@/lib/template-art";
import { audienceLabel, genderLabel, kindLabel } from "@/lib/templates";
import { readViewer } from "@/lib/viewer";
import { formatTokens } from "@/lib/words";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mode?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const template = await loadTemplate((await params).slug);
  return { title: template ? `Собрать «${template.title}»` : "Собрать фото" };
}

export default async function CreatePage({ params, searchParams }: Props) {
  const template = await loadTemplate((await params).slug);
  if (!template) notFound();

  const requested = (await searchParams).mode;
  const viewer = await readViewer();
  const art = paintArt(artForTemplate(template), await readImageVersions());

  const intent: "trial" | "set" | "photo" =
    template.kind === "photoshoot" && requested === "trial"
      ? "trial"
      : template.kind === "photoshoot"
        ? "set"
        : "photo";

  const trialAvailable = !viewer.user && !viewer.trialUsed && !viewer.freeFramesClosed;
  let block: string | null = null;
  let submitLabel = "Собрать";

  if (intent === "trial" || (intent === "photo" && !viewer.user && !viewer.trialUsed)) {
    if (viewer.user) block = "Пробный кадр доступен только до регистрации.";
    else if (viewer.freeFramesClosed) block = FREE_FRAMES_GONE_MESSAGE;
    else if (viewer.trialUsed) block = "Бесплатное фото с этого подключения уже собрано.";
    else submitLabel = "Собрать бесплатно с водяным знаком";
  } else if (!viewer.user) {
    block =
      intent === "set"
        ? "Набор из 6 фото откроется после входа по почте."
        : "Бесплатное фото уже использовано. Войдите, чтобы продолжить за токены.";
  } else {
    const cost = intent === "set" ? tokenCost("photoshoot") : TOKENS.photo;
    if (viewer.user.tokens < cost) {
      block = `Нужно ${formatTokens(cost)}, на балансе ${formatTokens(viewer.user.tokens)}.`;
    } else {
      submitLabel =
        intent === "set" ? `Списать ${formatTokens(cost)} и собрать 6 фото` : `Списать ${formatTokens(cost)} и собрать фото`;
    }
  }

  const provider = readProviderConfig();
  const crossBorder = provider.provider === "fal";
  const showTrial = intent === "trial" || (intent === "photo" && !viewer.user && trialAvailable);
  const loginHref = `/login?next=${encodeURIComponent(intent === "set" ? `/create/${template.slug}?mode=set` : `/create/${template.slug}`)}`;

  return (
    <div className="container">
      <header className="page-hero">
        <nav className="breadcrumbs" aria-label="Хлебные крошки">
          <Link href="/">Главная</Link>
          <span>/</span>
          <Link href="/templates">Образы</Link>
          <span>/</span>
          <Link href={`/templates/${template.slug}`}>{template.title}</Link>
          <span>/</span>
          <span>Загрузка</span>
        </nav>
        <p className="page-eyebrow">
          {kindLabel[template.kind]} · {audienceLabel[template.audience]}
          {template.gender ? ` · ${genderLabel[template.gender]}` : ""}
        </p>
        <h1 className="page-title">
          {showTrial ? "Собрать пробное фото" : intent === "set" ? "Собрать фотосессию из 6 кадров" : "Собрать новое фото"}
        </h1>
        <p className="page-lede">{template.input.hint}</p>
      </header>

      <div className="studio-layout">
        <div className="studio-card">
          {showTrial && template.kind === "photoshoot" ? (
            <div className="alert alert-info" style={{ marginBottom: 18 }}>
              <p>
                Бесплатно откроется первый кадр набора: «{template.shots[0]?.title}». Остальные пять кадров — после
                входа за {formatTokens(TOKENS.photoshoot)}.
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
              proChoice={
                viewer.user && !showTrial
                  ? {
                      base: intent === "set" ? TOKENS.photoshoot : TOKENS.photo,
                      pro: intent === "set" ? TOKENS.photoshootPro : TOKENS.photoPro,
                      balance: viewer.user.tokens,
                      kind: intent === "set" ? "set" : "photo",
                    }
                  : undefined
              }
            />
          )}
        </div>

        <aside className="detail-sidebar">
          <div style={{ borderRadius: 16, overflow: "hidden", aspectRatio: "4 / 4.2" }}>
            <ArtCanvas palette={art.main} id={`studio-${template.slug}`} label={template.title} />
          </div>
          <div>
            <h2 className="display-title" style={{ fontSize: "1.4rem", marginBottom: 6 }}>
              {template.title}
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
  );
}
