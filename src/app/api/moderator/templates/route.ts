import { NextResponse } from "next/server";

import { buildCreatedShots, moderatorSameOrigin, parseCreateTemplate } from "@/lib/catalog-edit";
import { CatalogUnavailable, saveCustomTemplate } from "@/lib/catalog-store";
import { loadTemplate, loadTemplates } from "@/lib/live-catalog";
import {
  createLookFingerprint,
  decideLookCreate,
  duplicateTitleMessage,
  similarLookMessage,
  toLookRecord,
  type SimilarLookView,
} from "@/lib/look-similarity";
import { moderatorSignedIn } from "@/lib/moderator-session";
import { slugifyTitle } from "@/lib/slugify";
import { getTemplate, type Template } from "@/lib/templates";

export const dynamic = "force-dynamic";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function publicMatch(match: SimilarLookView) {
  return {
    slug: match.slug,
    title: match.title,
    summary: match.summary,
    kind: match.kind,
    audience: match.audience,
    gender: match.gender ?? null,
    shotCount: match.shotCount,
    source: match.source,
    percent: match.percent,
    exactTitle: match.exactTitle,
  };
}

async function uniqueSlug(base: string): Promise<string | { error: string }> {
  const root = base.slice(0, 48).replace(/-$/g, "") || "obraz";
  if (!SLUG_RE.test(root)) return { error: "Не получилось собрать адрес образа из названия." };
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const slug = attempt === 0 ? root : `${root.slice(0, 40)}-${attempt + 1}`;
    if (await loadTemplate(slug)) continue;
    return slug;
  }
  return { error: "Такой адрес уже занят. Измените название." };
}

export async function POST(request: Request) {
  if (!moderatorSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён." }, { status: 403 });
  }
  if (!(await moderatorSignedIn())) {
    return NextResponse.json({ message: "Нужен вход модератора." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Не получилось прочитать форму." }, { status: 400 });
  }

  const parsed = parseCreateTemplate(body);
  if ("error" in parsed) return NextResponse.json({ message: parsed.error }, { status: 400 });

  const confirmSimilar =
    body !== null && typeof body === "object" && (body as { confirmSimilar?: unknown }).confirmSimilar === true;
  const catalog = await loadTemplates();
  const decision = decideLookCreate(
    createLookFingerprint(parsed),
    catalog.map((template) => toLookRecord(template, getTemplate(template.slug) ? "catalog" : "moderator")),
    confirmSimilar,
  );
  if (!decision.ok) {
    const closest = decision.matches[0];
    const message =
      decision.code === "duplicate_title"
        ? duplicateTitleMessage(closest?.title ?? parsed.title)
        : similarLookMessage(closest?.title ?? parsed.title, closest?.percent ?? 0);
    return NextResponse.json(
      {
        message,
        code: decision.code,
        matches: decision.matches.map(publicMatch),
      },
      { status: 409 },
    );
  }

  const requested = parsed.slug?.trim() ? slugifyTitle(parsed.slug) : slugifyTitle(parsed.title);
  const slugResult = await uniqueSlug(requested);
  if (typeof slugResult !== "string") {
    return NextResponse.json({ message: slugResult.error }, { status: 400 });
  }

  const shots = buildCreatedShots(parsed.kind, parsed.shotCount);
  const input =
    parsed.audience === "couple"
      ? { min: 2, max: 2, hint: "Два фото: вы и второй человек. Оба кадра анфас, лицо не закрыто." }
      : parsed.audience === "family"
        ? {
            min: 2,
            max: 4,
            hint: "От двух до четырёх фотографий лиц, которые будут в кадре. Если среди них несовершеннолетний, загрузку подтверждает отметка о согласии изображённых лиц.",
          }
        : { min: 1, max: 1, hint: "Одно своё фото анфас, где лицо хорошо видно. JPG, PNG, WEBP или HEIC." };

  const template: Template = {
    slug: slugResult,
    title: parsed.title,
    summary: parsed.summary,
    kind: parsed.kind,
    audience: parsed.audience,
    input,
    shots,
    ...(parsed.trend ? { trend: true } : {}),
    ...(parsed.audience === "self" && parsed.gender ? { gender: parsed.gender } : {}),
  };

  try {
    await saveCustomTemplate(template);
    return NextResponse.json({ ok: true, slug: template.slug, template });
  } catch (error) {
    if (error instanceof CatalogUnavailable) {
      return NextResponse.json({ message: error.message }, { status: 503 });
    }
    console.error(error instanceof Error ? error.message : "create template");
    return NextResponse.json({ message: "Не получилось создать образ." }, { status: 500 });
  }
}
