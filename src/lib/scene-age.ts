import type { Template } from "./templates";

/** Substitute {AGE} with the entered digits, or drop the placeholder when age is missing. */
export function applySceneAge(text: string, age: number | undefined): string {
  if (!text.includes("{AGE}")) return text;
  if (age !== undefined) return text.split("{AGE}").join(String(age));
  return text
    .replace(/[«"']?\{AGE\}[»"']?/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/«\s*»/g, "")
    .replace(/"\s*"/g, "")
    .replace(/,\s*$/g, "")
    .trim();
}

export function sceneAgeClause(needed: boolean | undefined, age: number | undefined): string | null {
  if (!needed) return null;
  if (age === undefined) {
    return "Не добавляй цифры возраста и не подставляй никакое число возраста.";
  }
  return `Цифра возраста на кадре — ровно ${age}. Подставь именно это значение. Не меняй его и не добавляй другие числа возраста.`;
}

/** Text a person can read. {AGE} stays only in the generation prompt source. */
export function displaySceneAge(text: string, age?: number): string {
  if (!text.includes("{AGE}")) return text;
  return text.split("{AGE}").join(age === undefined ? "возраст" : String(age));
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
