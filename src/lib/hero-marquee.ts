/** Доля ширины карусели: левее листаем назад, правее — вперёд. */
export const MARQUEE_CENTER_START = 0.38;
export const MARQUEE_CENTER_END = 0.62;
export const MARQUEE_LOOP_SECONDS = 104;
export const MARQUEE_BROWSE_MAX_PX = 420;

export function wrapMarqueeOffset(offset: number, halfWidth: number): number {
  if (!(halfWidth > 0) || !Number.isFinite(offset)) return 0;
  let next = offset;
  while (next <= -halfWidth) next += halfWidth;
  while (next > 0) next -= halfWidth;
  return next;
}

export function marqueeAutoSpeed(halfWidth: number): number {
  if (!(halfWidth > 0)) return 0;
  return halfWidth / MARQUEE_LOOP_SECONDS;
}

/**
 * Скорость ленты в px/с. Минус двигает кадры влево, плюс — вправо.
 * `ratio` — положение курсора от 0 (левый край) до 1 (правый край).
 * `null` — курсора нет, карусель едет сама.
 */
export function marqueeSpeed(ratio: number | null, halfWidth: number, reduceMotion: boolean): number {
  const auto = reduceMotion ? 0 : -marqueeAutoSpeed(halfWidth);
  if (ratio === null || !Number.isFinite(ratio)) return auto;
  const x = Math.min(1, Math.max(0, ratio));
  if (x >= MARQUEE_CENTER_START && x <= MARQUEE_CENTER_END) return 0;
  if (x < MARQUEE_CENTER_START) {
    const t = (MARQUEE_CENTER_START - x) / MARQUEE_CENTER_START;
    return MARQUEE_BROWSE_MAX_PX * t;
  }
  const t = (x - MARQUEE_CENTER_END) / (1 - MARQUEE_CENTER_END);
  return -MARQUEE_BROWSE_MAX_PX * t;
}
