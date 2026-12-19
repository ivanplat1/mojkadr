import type { Template } from "./templates";

const SOLE_LOOK = "den-rozhdeniya-birthday-in-black";

/** Split age digits across two shoe soles, left to right. Extra digits stay on the left sole. */
export function splitAgeDigitsForSoles(age: number): { left: string; right: string } {
  const digits = String(age);
  if (digits.length <= 1) return { left: digits, right: "" };
  if (digits.length === 2) return { left: digits[0] ?? "", right: digits[1] ?? "" };
  const leftCount = Math.ceil(digits.length / 2);
  return { left: digits.slice(0, leftCount), right: digits.slice(leftCount) };
}

function soleTokens(age: number | undefined): { left: string; right: string } {
  if (age === undefined) return { left: "", right: "" };
  return splitAgeDigitsForSoles(age);
}

function hasAgePlaceholder(text: string): boolean {
  return text.includes("{AGE}") || text.includes("{AGE_LEFT}") || text.includes("{AGE_RIGHT}");
}

function substituteAgeTokens(text: string, age: number | undefined, missing: string): string {
  if (!hasAgePlaceholder(text)) return text;
  const soles = soleTokens(age);
  const full = age === undefined ? missing : String(age);
  const left = age === undefined ? missing : soles.left;
  const right = age === undefined ? missing : soles.right;
  return text.split("{AGE_LEFT}").join(left).split("{AGE_RIGHT}").join(right).split("{AGE}").join(full);
}

/** Substitute {AGE} with the entered digits, or drop the placeholder when age is missing. */
export function applySceneAge(text: string, age: number | undefined): string {
  if (!hasAgePlaceholder(text)) return text;
  if (age !== undefined) return substituteAgeTokens(text, age, "");
  return text
    .replace(/[«"']?\{AGE_LEFT\}[»"']?/g, "")
    .replace(/[«"']?\{AGE_RIGHT\}[»"']?/g, "")
    .replace(/[«"']?\{AGE\}[»"']?/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/«\s*»/g, "")
    .replace(/"\s*"/g, "")
    .replace(/,\s*$/g, "")
    .trim();
}

export function sceneAgeClause(
  needed: boolean | undefined,
  age: number | undefined,
  slug?: string,
): string | null {
  if (!needed) return null;
  if (age === undefined) {
    return "Не добавляй цифры возраста и не подставляй никакое число возраста.";
  }
  if (slug === SOLE_LOOK) {
    const { left, right } = splitAgeDigitsForSoles(age);
    if (!right) {
      return `На левой подошве только цифра ${left}. Не пиши другие числа возраста. Цифры крупные, плотные и красивые, не тонкие.`;
    }
    const oneEach = left.length === 1 && right.length === 1;
    const split = oneEach
      ? `На левой подошве только цифра ${left}, на правой подошве только цифра ${right}.`
      : `Цифр больше двух, поэтому на левой подошве «${left}», на правой «${right}»: цифры идут слева направо, лишние остаются на левой подошве.`;
    return `${split} Не пиши число ${age} целиком ни на одной подошве. Цифры крупные, плотные и красивые, не тонкие.`;
  }
  return `Цифра возраста на кадре — ровно ${age}. Подставь именно это значение. Не меняй его и не добавляй другие числа возраста.`;
}

/** Text a person can read. {AGE} stays only in the generation prompt source. */
export function displaySceneAge(text: string, age?: number): string {
  if (!hasAgePlaceholder(text)) return text;
  if (age === undefined) {
    return substituteAgeTokens(text, undefined, "возраст");
  }
  return substituteAgeTokens(text, age, "");
}

export function visitorTemplate(template: Template, age?: number): Template {
  return {
    ...template,
    title: displaySceneAge(template.title, age),
    summary: displaySceneAge(template.summary, age),
    shots: template.shots.map((shot) => ({
      ...shot,
      title: displaySceneAge(shot.title, age),
      note: displaySceneAge(shot.note, age),
    })),
  };
}
