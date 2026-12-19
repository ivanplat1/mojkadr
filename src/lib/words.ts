export function tokenWord(count: number): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return "токенов";
  if (last === 1) return "токен";
  if (last >= 2 && last <= 4) return "токена";
  return "токенов";
}

export function formatTokens(count: number): string {
  return `${count} ${tokenWord(count)}`;
}

export function frameWord(count: number): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return "кадров";
  if (last === 1) return "кадр";
  if (last >= 2 && last <= 4) return "кадра";
  return "кадров";
}

export function formatFrames(count: number): string {
  return `${count} ${frameWord(count)}`;
}

/** Public catalog label: the buyer chooses the length, starting at the minimum. */
export const PHOTOSHOOT_FROM_PHOTOS = "от 3 фото";
export const PHOTOSHOOT_FROM_TOKENS = "от 30 токенов";
/** Result count for a single-photo look. Upload limits stay on the create form. */
export const PHOTO_RESULT_BADGE = "1 фото";
