const EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"];
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", ""];

export const MAX_FILE_BYTES = 8 * 1024 * 1024;

export type IncomingFile = {
  name: string;
  type: string;
  size: number;
};

export function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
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
    return "Нужно подтвердить, что люди на фото согласны на обработку снимка.";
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

export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/gallery";
  }
  return value;
}
