import { TOKENS } from "./policy";

export type TokenPack = {
  id: string;
  title: string;
  priceRub: number;
  tokens: number;
  note: string;
};

/** Ориентир из карточки проекта. Оплата не подключена, цифры не финальные. */
export const PACKS: TokenPack[] = [
  {
    id: "trial",
    title: "Пробный",
    priceRub: 99,
    tokens: 30,
    note: "Три одиночных фото, на набор из шести не хватает.",
  },
  {
    id: "start",
    title: "Старт",
    priceRub: 299,
    tokens: 100,
    note: "Десять одиночных фото или один набор и четыре кадра.",
  },
  {
    id: "plus",
    title: "Плюс",
    priceRub: 469,
    tokens: 200,
    note: "Три набора и два одиночных фото.",
  },
  {
    id: "max",
    title: "Максимум",
    priceRub: 990,
    tokens: 500,
    note: "Самая низкая цена кадра. Отсюда ориентир «набор от 119 ₽».",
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

export function tokenCost(kind: "photo" | "photoshoot"): number {
  return kind === "photo" ? TOKENS.photo : TOKENS.photoshoot;
}
