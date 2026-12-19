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
