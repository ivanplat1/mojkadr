const MAP: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "e",
  ж: "zh",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "h",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "sch",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
};

/** Lowercase latin slug for custom looks: letters, digits, hyphens. */
export function slugifyTitle(value: string, max = 48): string {
  const lower = value.trim().toLowerCase();
  let out = "";
  for (const char of lower) {
    if (MAP[char] !== undefined) out += MAP[char];
    else if (/[a-z0-9]/.test(char)) out += char;
    else if (/\s|_/.test(char) || char === "-") out += "-";
  }
  return out
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, max)
    .replace(/-$/g, "");
}
