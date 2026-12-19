import { refinementClause, type FrameRefinement } from "./refinements";
import type { Template, TemplateShot } from "./templates";

/** Scene text stays in the catalog's own words. The identity lock is fixed. */
export function shotPrompt(template: Template, shot: TemplateShot, refine?: FrameRefinement): string {
  const keepAge = refine?.age === undefined;
  const identity =
    template.audience === "couple"
      ? keepAge
        ? "Сохрани лица обоих людей с исходных фото, их возраст и узнаваемость. Не подменяй их другими людьми. В кадре должны быть оба."
        : "Сохрани лица обоих людей с исходных фото и узнаваемость. Не подменяй их другими людьми. В кадре должны быть оба."
      : template.audience === "family"
        ? keepAge
          ? "Сохрани лица всех загруженных людей с исходных фото, их возраст, причёски и узнаваемость. Не подменяй их другими людьми, не смешивай и не дублируй лица. В кадре должны быть все загруженные люди, каждое лицо полностью видно."
          : "Сохрани лица всех загруженных людей с исходных фото и узнаваемость. Не подменяй их другими людьми, не смешивай и не дублируй лица. В кадре должны быть все загруженные люди, каждое лицо полностью видно."
        : keepAge
          ? "Сохрани лицо, возраст и узнаваемость человека с исходного фото. Не подменяй его другим человеком."
          : "Сохрани лицо и узнаваемость человека с исходного фото. Не подменяй его другим человеком.";
  const extras =
    template.audience === "couple"
      ? "Не добавляй текст, логотипы, водяные знаки и третьего человека."
      : template.audience === "family"
        ? `Используй ровно загруженных людей, не больше ${template.input.max}. Не добавляй посторонних и не дублируй лица. Не сжимай лишних людей в кадр. Не обрезай лица и головы. Не добавляй текст, логотипы и водяные знаки.`
        : "Не добавляй текст, логотипы, водяные знаки и лишних людей.";

  return [
    template.audience === "couple"
      ? "Собери один фотореалистичный кадр по двум загруженным фото."
      : template.audience === "family"
        ? "Собери один фотореалистичный кадр по всем загруженным фото."
        : "Собери один фотореалистичный кадр по загруженному фото.",
    identity,
    extras,
    `Образ: ${template.title}. ${template.summary}`,
    `Кадр: ${shot.title}. ${shot.note}`,
    refinementClause(refine),
  ]
    .filter((part): part is string => Boolean(part))
    .join(" ");
}
