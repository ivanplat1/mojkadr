import { SHOTS_IN_SET, TOKENS, isPhotoshootShotCount, photoshootTokenCost } from "./policy";

export type TokenPack = {
  id: string;
  title: string;
  priceRub: number;
  tokens: number;
  note: string;
};

/** Стартовая линейка из двух тарифов. Оплата не подключена до замера себестоимости. */
export const PACKS: TokenPack[] = [
  {
    id: "start",
    title: "Старт",
    priceRub: 499,
    tokens: 200,
    note: "20 одиночных фото или 3 фотосессии по 6 кадров и ещё 2 фото.",
  },
  {
    id: "max",
    title: "Максимум",
    priceRub: 990,
    tokens: 500,
    note: "50 одиночных фото или 8 фотосессий по 6 кадров и ещё 2 фото. Самая низкая цена кадра.",
  },
];

export function rubForTokens(
  priceRub: number,
  packTokens: number,
  spendTokens: number,
): number {
  return Math.round((priceRub * spendTokens * 100) / packTokens) / 100;
}

export function formatRub(value: number): string {
  return `${value.toLocaleString("ru-RU", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  })} ₽`;
}

export function tokenCost(kind: "photo" | "photoshoot", frames?: number): number {
  if (kind === "photo") return TOKENS.photo;
  const count = frames !== undefined && isPhotoshootShotCount(frames) ? frames : SHOTS_IN_SET;
  return photoshootTokenCost(count);
}

export function findPack(id: string): TokenPack | undefined {
  return PACKS.find((pack) => pack.id === id);
}
