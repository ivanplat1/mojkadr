import { NextResponse } from "next/server";

import { cleanPrompt, isAvatarId, isCandidateId, isTemplateImagePath, moderatorSameOrigin } from "@/lib/catalog-edit";
import { generateTemplateCandidate, replaceWithCandidate, type SourcePhoto } from "@/lib/catalog-generate";
import {
  CatalogUnavailable,
  listImageCandidates,
  MAX_IMAGE_CANDIDATES,
  readAvatar,
  readImageCandidate,
} from "@/lib/catalog-store";
import { FalRequestError } from "@/lib/fal";
import { fileAllowed, MAX_FILE_BYTES, type IncomingFile } from "@/lib/input";
import { loadTemplate } from "@/lib/live-catalog";
import { moderatorSignedIn } from "@/lib/moderator-session";
import { PayloadTooLargeError, readFormDataWithLimit } from "@/lib/security";
import { templateImageSlots } from "@/lib/template-art";
import type { Template } from "@/lib/templates";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Props = { params: Promise<{ slug: string }> };

const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 256 * 1024;

function candidateSrc(slug: string, id: string, createdAt: string): string {
  return `/api/moderator/templates/${encodeURIComponent(slug)}/image?candidate=${encodeURIComponent(id)}&v=${encodeURIComponent(createdAt)}`;
}

function mimeOf(file: File): string {
  if (file.type === "image/png" || file.type === "image/webp" || file.type === "image/jpeg") return file.type;
  const name = file.name.toLowerCase();
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

async function readSourceFromForm(form: FormData): Promise<SourcePhoto | undefined | { error: string }> {
  const avatarId = String(form.get("avatarId") ?? "");
  if (avatarId) {
    if (!isAvatarId(avatarId)) return { error: "Выберите аватар из каталога." };
    const avatar = await readAvatar(avatarId);
    if (!avatar) return { error: "Такого аватара нет." };
    return { bytes: avatar.bytes, mime: avatar.mime };
  }

  const raw = form.get("source");
  if (!(raw instanceof File) || raw.size === 0) return undefined;
  const incoming: IncomingFile = { name: raw.name, type: raw.type, size: raw.size };
  if (!fileAllowed(incoming)) {
    return { error: "Подойдут JPG, PNG или WEBP, каждое фото до 8 МБ." };
  }
  const name = raw.name.toLowerCase();
  if (name.endsWith(".heic") || name.endsWith(".heif") || raw.type === "image/heic" || raw.type === "image/heif") {
    return { error: "Для модератора пока подойдут JPG, PNG или WEBP." };
  }
  const bytes = Buffer.from(await raw.arrayBuffer());
  if (!bytes.length) return { error: "Не получилось прочитать исходное фото." };
  return { bytes, mime: mimeOf(raw) };
}

async function requireTemplate(slug: string): Promise<Template | NextResponse> {
  const template = await loadTemplate(slug);
  if (!template) return NextResponse.json({ message: "Такого образа нет." }, { status: 404 });
  return template;
}

export async function GET(request: Request, { params }: Props) {
  if (!(await moderatorSignedIn())) {
    return NextResponse.json({ message: "Нужен вход модератора." }, { status: 401 });
  }
  const slug = (await params).slug;
  const template = await requireTemplate(slug);
  if (template instanceof NextResponse) return template;

  const url = new URL(request.url);
  const candidateId = url.searchParams.get("candidate") ?? "";
  if (!isCandidateId(candidateId)) return new NextResponse(null, { status: 404 });

  const candidate = await readImageCandidate(candidateId);
  if (!candidate || !templateImageSlots(slug, template).some((slot) => slot.path === candidate.path)) {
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
  const template = await requireTemplate(slug);
  if (template instanceof NextResponse) return template;

  let form: FormData;
  try {
    form = await readFormDataWithLimit(request, MAX_REQUEST_BYTES);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return NextResponse.json({ message: "Слишком большой запрос. Фото должно быть не больше 8 МБ." }, { status: 413 });
    }
    return NextResponse.json({ message: "Не получилось прочитать форму." }, { status: 400 });
  }

  const imagePath = String(form.get("path") ?? "");
  if (!isTemplateImagePath(imagePath) || !templateImageSlots(slug, template).some((slot) => slot.path === imagePath)) {
    return NextResponse.json({ message: "Это фото шаблона нельзя заменить." }, { status: 400 });
  }
  const prompt = cleanPrompt(String(form.get("prompt") ?? ""));
  if (typeof prompt !== "string") return NextResponse.json({ message: prompt.error }, { status: 400 });

  const source = await readSourceFromForm(form);
  if (source && "error" in source) {
    return NextResponse.json({ message: source.error }, { status: 400 });
  }

  try {
    const candidate = await generateTemplateCandidate(imagePath, prompt, source);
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
  const template = await requireTemplate(slug);
  if (template instanceof NextResponse) return template;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Не получилось прочитать замену." }, { status: 400 });
  }
  const record = body && typeof body === "object" ? (body as { path?: unknown; candidateId?: unknown }) : {};
  const imagePath = typeof record.path === "string" ? record.path : "";
  const candidateId = typeof record.candidateId === "string" ? record.candidateId : "";
  if (!isTemplateImagePath(imagePath) || !templateImageSlots(slug, template).some((slot) => slot.path === imagePath)) {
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
