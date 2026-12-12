const EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"];
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", ""];

export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MIN_PASSWORD_LEN = 8;
export const MAX_PASSWORD_LEN = 128;

export type IncomingFile = {
  name: string;
  type: string;
  size: number;
};

export function validEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validPassword(password: string): boolean {
  return password.length >= MIN_PASSWORD_LEN && password.length <= MAX_PASSWORD_LEN;
}

export function fileAllowed(file: IncomingFile): boolean {
  const name = file.name.toLowerCase();
  const extensionOk = EXTENSIONS.some((extension) => name.endsWith(extension));
  return extensionOk && TYPES.includes(file.type) && file.size > 0 && file.size <= MAX_FILE_BYTES;
}

export function validateUpload(
  files: IncomingFile[],
  input: { min: number; max: number },
  consent: boolean,
): string | null {
  if (!consent) {
    return "Нужно подтвердить согласие изображённых на фотографии лиц на обработку изображения.";
  }
  if (files.length < input.min) {
    return input.min === 1 ? "Загрузите фото." : `Нужно минимум ${input.min} фото.`;
  }
  if (files.length > input.max) {
    return `Можно загрузить не больше ${input.max} фото.`;
  }
  if (files.some((file) => !fileAllowed(file))) {
    return "Подойдут JPG, PNG, WEBP и HEIC, каждое фото до 8 МБ.";
  }
  return null;
}

const ALLOWED_NEXT_PREFIXES = [
  "/gallery",
  "/pricing",
  "/templates",
  "/create/",
  "/g/",
  "/privacy",
  "/offer",
  "/legal",
];

export function safeNextPath(value: string | null | undefined): string {
  if (!value) return "/gallery";
  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return "/gallery";
  }

  try {
    const parsed = new URL(value, "http://localhost");
    if (parsed.origin !== "http://localhost") return "/gallery";
    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) {
      return "/gallery";
    }
    if (parsed.pathname === "/") return "/";
    const allowed = ALLOWED_NEXT_PREFIXES.some((prefix) =>
      prefix.endsWith("/")
        ? parsed.pathname.startsWith(prefix)
        : parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`),
    );
    if (!allowed) return "/gallery";
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return "/gallery";
  }
}
