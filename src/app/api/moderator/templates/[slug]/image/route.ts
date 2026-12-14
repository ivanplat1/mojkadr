import { NextResponse } from "next/server";

import { cleanPrompt, isCandidateId, isTemplateImagePath, moderatorSameOrigin } from "@/lib/catalog-edit";
import { generateTemplateCandidate, replaceWithCandidate } from "@/lib/catalog-generate";
import { CatalogUnavailable, listImageCandidates, MAX_IMAGE_CANDIDATES, readImageCandidate } from "@/lib/catalog-store";
import { FalRequestError } from "@/lib/fal";
import { moderatorSignedIn } from "@/lib/moderator-session";
import { templateImageSlots } from "@/lib/template-art";
import { getTemplate } from "@/lib/templates";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

function candidateSrc(slug: string, id: string, createdAt: string): string {
  return `/api/moderator/templates/${encodeURIComponent(slug)}/image?candidate=${encodeURIComponent(id)}&v=${encodeURIComponent(createdAt)}`;
}

export async function GET(request: Request, { params }: Props) {
  if (!(await moderatorSignedIn())) {
    return NextResponse.json({ message: "Нужен вход модератора." }, { status: 401 });
  }
  const slug = (await params).slug;
  if (!getTemplate(slug)) return NextResponse.json({ message: "Такого образа нет." }, { status: 404 });

  const url = new URL(request.url);
  const candidateId = url.searchParams.get("candidate") ?? "";
  if (!isCandidateId(candidateId)) return new NextResponse(null, { status: 404 });

  const candidate = await readImageCandidate(candidateId);
  if (!candidate || !templateImageSlots(slug).some((slot) => slot.path === candidate.path)) {
    return new NextResponse(null, { status: 404 });
  }

  const version = url.searchParams.get("v");
  return new NextResponse(new Uint8Array(candidate.bytes), {
    headers: {
      "Content-Type": candidate.mime === "image/webp" ? "image/webp" : "image/webp",
      "Cache-Control": version ? "private, max-age=31536000, immutable" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function POST(request: Request, { params }: Props) {
  if (!moderatorSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён." }, { status: 403 });
  }
  if (!(await moderatorSignedIn())) {
    return NextResponse.json({ message: "Нужен вход модератора." }, { status: 401 });
  }
  const slug = (await params).slug;
  if (!getTemplate(slug)) return NextResponse.json({ message: "Такого образа нет." }, { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Не получилось прочитать промпт." }, { status: 400 });
  }
  const record = body && typeof body === "object" ? (body as { path?: unknown; prompt?: unknown }) : {};
  const imagePath = typeof record.path === "string" ? record.path : "";
  if (!isTemplateImagePath(imagePath) || !templateImageSlots(slug).some((slot) => slot.path === imagePath)) {
    return NextResponse.json({ message: "Это фото шаблона нельзя заменить." }, { status: 400 });
  }
  const prompt = cleanPrompt(record.prompt);
  if (typeof prompt !== "string") return NextResponse.json({ message: prompt.error }, { status: 400 });

  try {
    const candidate = await generateTemplateCandidate(imagePath, prompt);
    return NextResponse.json({
      ok: true,
      candidate: {
        id: candidate.id,
        path: candidate.path,
        prompt: candidate.prompt,
        createdAt: candidate.createdAt,
        src: candidateSrc(slug, candidate.id, candidate.createdAt),
      },
    });
  } catch (error) {
    if (error instanceof CatalogUnavailable || error instanceof FalRequestError) {
      return NextResponse.json({ message: error.message }, { status: error instanceof CatalogUnavailable ? 503 : 502 });
    }
    if (error instanceof Error && error.message.includes(`${MAX_IMAGE_CANDIDATES} вариантов`)) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }
    console.error(error instanceof Error ? error.message : "template image");
    return NextResponse.json({ message: "Не получилось собрать вариант." }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: Props) {
  if (!moderatorSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён." }, { status: 403 });
  }
  if (!(await moderatorSignedIn())) {
    return NextResponse.json({ message: "Нужен вход модератора." }, { status: 401 });
  }
  const slug = (await params).slug;
  if (!getTemplate(slug)) return NextResponse.json({ message: "Такого образа нет." }, { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Не получилось прочитать замену." }, { status: 400 });
  }
  const record = body && typeof body === "object" ? (body as { path?: unknown; candidateId?: unknown }) : {};
  const imagePath = typeof record.path === "string" ? record.path : "";
  const candidateId = typeof record.candidateId === "string" ? record.candidateId : "";
  if (!isTemplateImagePath(imagePath) || !templateImageSlots(slug).some((slot) => slot.path === imagePath)) {
    return NextResponse.json({ message: "Это фото шаблона нельзя заменить." }, { status: 400 });
  }
  if (!isCandidateId(candidateId)) {
    return NextResponse.json({ message: "Выберите вариант для замены." }, { status: 400 });
  }

  try {
    const version = await replaceWithCandidate(imagePath, candidateId);
    const candidates = await listImageCandidates(imagePath);
    return NextResponse.json({
      ok: true,
      version,
      src: `/api/catalog-image?path=${encodeURIComponent(imagePath)}&v=${encodeURIComponent(version)}`,
      candidates: candidates.map((item) => ({
        ...item,
        src: candidateSrc(slug, item.id, item.createdAt),
      })),
    });
  } catch (error) {
    if (error instanceof CatalogUnavailable) {
      return NextResponse.json({ message: error.message }, { status: 503 });
    }
    if (error instanceof Error && error.message === "Такого варианта нет.") {
      return NextResponse.json({ message: error.message }, { status: 404 });
    }
    console.error(error instanceof Error ? error.message : "template replace");
    return NextResponse.json({ message: "Не получилось заменить фото." }, { status: 500 });
  }
}
