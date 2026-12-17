/**
 * Paste format for the moderator "new look" form.
 * One label per field already on that form. Values for format, audience,
 * and gender use the same words as the form's options.
 */

import { PHOTOSHOOT_SHOTS_MAX, PHOTOSHOOT_SHOTS_MIN, SHOTS_IN_SET } from "./policy";

export const LOOK_FIELD_LABELS = {
  title: "Название",
  summary: "Короткое описание",
  kind: "Формат",
  audience: "Аудитория",
  gender: "Пол",
  shotCount: "Число кадров",
  trend: "Показать в трендах",
} as const;

export type LookFieldKey = keyof typeof LOOK_FIELD_LABELS;

export type LookPromptFields = {
  title?: string;
  summary?: string;
  kind?: "photo" | "photoshoot";
  audience?: "self" | "couple" | "family";
  gender?: "male" | "female";
  trend?: boolean;
  shotCount?: number;
};

export type LookPromptParsed = {
  fields: LookPromptFields;
  warnings: string[];
};

const TITLE_MAX = 80;
const SUMMARY_MAX = 280;

const KIND_OPTIONS = [
  { value: "photo" as const, label: "Одно фото" },
  { value: "photoshoot" as const, label: "Фотосессия" },
];

const AUDIENCE_OPTIONS = [
  { value: "self" as const, label: "Для себя" },
  { value: "couple" as const, label: "Парные" },
  { value: "family" as const, label: "Семейные" },
];

const GENDER_OPTIONS = [
  { value: "female" as const, label: "Женский" },
  { value: "male" as const, label: "Мужской" },
];

const FIELDS = (Object.entries(LOOK_FIELD_LABELS) as [LookFieldKey, string][])
  .map(([key, label]) => ({ key, label, folded: fold(label) }))
  .sort((a, b) => b.folded.length - a.folded.length);

export const LOOK_PROMPT_PLACEHOLDER = [
  `${LOOK_FIELD_LABELS.title}: Зимний свет у окна`,
  `${LOOK_FIELD_LABELS.summary}: Портрет в тёплом свете, спокойный вечер дома.`,
  `${LOOK_FIELD_LABELS.kind}: ${KIND_OPTIONS[0].label}`,
  `${LOOK_FIELD_LABELS.audience}: ${AUDIENCE_OPTIONS[0].label}`,
  `${LOOK_FIELD_LABELS.gender}: ${GENDER_OPTIONS[0].label}`,
  `${LOOK_FIELD_LABELS.shotCount}: ${SHOTS_IN_SET}`,
  `${LOOK_FIELD_LABELS.trend}: нет`,
].join("\n");

function fold(value: string): string {
  return value.toLocaleLowerCase("ru").replace(/ё/g, "е");
}

function plain(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tidyEnum(value: string): string {
  return plain(value).replace(/[.。]\s*$/, "");
}

function stripFence(text: string): string {
  const trimmed = text.replace(/^\uFEFF/, "").trim();
  const fenced = trimmed.match(/^```[^\n]*\n([\s\S]*?)\n?```$/);
  return fenced ? fenced[1].trim() : trimmed;
}

function matchHeader(line: string): { key: LookFieldKey; rest: string } | null {
  let text = line.trim().replace(/^(?:[-*•]\s+)+/, "");
  text = text.replace(/^#{1,6}\s+/, "");
  text = text.replace(/^(?:\*\*|__)/, "");
  const folded = fold(text);
  for (const field of FIELDS) {
    if (!folded.startsWith(field.folded)) continue;
    let rest = text.slice(field.label.length);
    rest = rest.replace(/^(?:\*\*|__)/, "");
    const sep = rest.match(/^\s*[:：—–\-]\s*/);
    if (!sep) continue;
    return { key: field.key, rest: rest.slice(sep[0].length) };
  }
  return null;
}

function clip(value: string, max: number): string {
  const text = plain(value);
  if (text.length <= max) return text;
  return text.slice(0, max).trim();
}

function quote(value: string): string {
  const text = plain(value);
  const shown = text.length > 60 ? `${text.slice(0, 60).trim()}…` : text;
  return `«${shown}»`;
}

function parseChoice<T extends string>(
  value: string,
  options: { value: T; label: string }[],
  loose: { value: T; test: string }[],
): T | null {
  const text = fold(tidyEnum(value));
  if (!text) return null;
  const exact = options.find((option) => fold(option.label) === text || fold(option.value) === text);
  if (exact) return exact.value;
  const hits = loose.filter((item) => text.includes(fold(item.test)));
  const unique = [...new Set(hits.map((item) => item.value))];
  return unique.length === 1 ? unique[0] : null;
}

function parseGender(value: string): "male" | "female" | null {
  const text = fold(tidyEnum(value));
  if (!text) return null;
  const female =
    text === fold(GENDER_OPTIONS[0].label) || text === "female" || text === "жен" || text === "женщина" || text.startsWith("женск");
  const male =
    text === fold(GENDER_OPTIONS[1].label) || text === "male" || text === "муж" || text === "мужчина" || text.startsWith("мужск");
  if (female === male) return null;
  return female ? "female" : "male";
}

function parseTrend(value: string): boolean | null {
  const text = fold(tidyEnum(value));
  if (!text) return null;
  if (text === "да" || text === "yes" || text === "true" || text === "1" || text === "показать") return true;
  if (text === "нет" || text === "no" || text === "false" || text === "0" || text === "скрыть" || text === "не показывать") return false;
  if (text.startsWith("да ") || text.startsWith("да,")) return true;
  if (text.startsWith("нет ") || text.startsWith("нет,")) return false;
  return null;
}

function parseShotCount(value: string): number | null {
  const text = fold(tidyEnum(value));
  const match = text.match(/^(\d{1,2})(?:\s*кадр(?:а|ов)?)?$/);
  if (!match) return null;
  const count = Number(match[1]);
  if (count < PHOTOSHOOT_SHOTS_MIN || count > PHOTOSHOOT_SHOTS_MAX) return null;
  return count;
}

function expectedList(options: { label: string }[]): string {
  return options.map((option) => quote(option.label)).join(" или ");
}

export function parseLookPrompt(raw: string): LookPromptParsed | { error: string } {
  const text = stripFence(raw);
  if (!text.trim()) return { error: "Вставьте промпт." };

  const preamble: string[] = [];
  const sections: { key: LookFieldKey; lines: string[] }[] = [];
  let current: { key: LookFieldKey; lines: string[] } | null = null;

  for (const line of text.split(/\r\n|\n|\r/)) {
    const header = matchHeader(line);
    if (header) {
      current = { key: header.key, lines: header.rest.trim() ? [header.rest.trim()] : [] };
      sections.push(current);
      continue;
    }
    if (!current) {
      if (line.trim()) preamble.push(line.trim());
      continue;
    }
    if (!line.trim()) continue;
    current.lines.push(line.trim());
  }

  if (sections.length === 0) {
    const labels = Object.values(LOOK_FIELD_LABELS).join(", ");
    return { error: `Не нашёл подписи полей. Каждая строка начинается с подписи и двоеточия: ${labels}.` };
  }

  const fields: LookPromptFields = {};
  const warnings: string[] = [];
  if (preamble.length > 0) warnings.push("Текст до первой подписи не использован.");

  for (const section of sections) {
    const value = section.lines.join(" ");
    const label = LOOK_FIELD_LABELS[section.key];
    if (!plain(value)) {
      warnings.push(`${quote(label)} пустое.`);
      continue;
    }

    if (section.key === "title") {
      const title = clip(value, TITLE_MAX);
      if (plain(value).length > TITLE_MAX) warnings.push(`${quote(label)} обрезано до ${TITLE_MAX} символов.`);
      fields.title = title;
      continue;
    }
    if (section.key === "summary") {
      const summary = clip(value, SUMMARY_MAX);
      if (plain(value).length > SUMMARY_MAX) warnings.push(`${quote(label)} обрезано до ${SUMMARY_MAX} символов.`);
      fields.summary = summary;
      continue;
    }
    if (section.key === "kind") {
      const kind = parseChoice(value, KIND_OPTIONS, [
        { value: "photoshoot", test: "фотосесс" },
        { value: "photo", test: "одно фото" },
      ]);
      if (!kind) {
        warnings.push(`${quote(label)}: не понял ${quote(value)}. Нужно ${expectedList(KIND_OPTIONS)}.`);
        continue;
      }
      fields.kind = kind;
      continue;
    }
    if (section.key === "audience") {
      const audience = parseChoice(value, AUDIENCE_OPTIONS, [
        { value: "family", test: "семейн" },
        { value: "couple", test: "парн" },
        { value: "self", test: "для себя" },
      ]);
      if (!audience) {
        warnings.push(`${quote(label)}: не понял ${quote(value)}. Нужно ${expectedList(AUDIENCE_OPTIONS)}.`);
        continue;
      }
      fields.audience = audience;
      continue;
    }
    if (section.key === "gender") {
      const gender = parseGender(value);
      if (!gender) {
        warnings.push(`${quote(label)}: не понял ${quote(value)}. Нужно ${expectedList(GENDER_OPTIONS)}.`);
        continue;
      }
      fields.gender = gender;
      continue;
    }
    if (section.key === "shotCount") {
      const shotCount = parseShotCount(value);
      if (shotCount === null) {
        warnings.push(`${quote(label)}: не понял ${quote(value)}. Нужно число от ${PHOTOSHOOT_SHOTS_MIN} до ${PHOTOSHOOT_SHOTS_MAX}.`);
        continue;
      }
      fields.shotCount = shotCount;
      continue;
    }
    const trend = parseTrend(value);
    if (trend === null) {
      warnings.push(`${quote(label)}: не понял ${quote(value)}. Нужно «да» или «нет».`);
      continue;
    }
    fields.trend = trend;
  }

  if (Object.keys(fields).length === 0) {
    return { error: warnings.join(" ") || "Не удалось заполнить поля." };
  }
  return { fields, warnings };
}
