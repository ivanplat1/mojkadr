import { refinementClause, type FrameRefinement } from "./refinements";
import { applySceneAge, sceneAgeClause } from "./scene-age";
import type { Template, TemplateShot } from "./templates";

/** Scene text stays in the catalog's own words. The identity lock is fixed. */
export function shotPrompt(template: Template, shot: TemplateShot, refine?: FrameRefinement): string {
  const sceneAge = template.sceneAge ? refine?.age : undefined;
  const keepAge = refine?.age === undefined && !template.sceneAge;
  const identity =
    template.audience === "couple"
      ? keepAge
        ? "Сохрани лица обоих людей с исходных фото, их возраст и узнаваемость. Не подменяй их другими людьми. В кадре должны быть оба."
        : "Сохрани лица обоих людей с исходных фото и узнаваемость. Не подменяй их другими людьми. В кадре должны быть оба."
      : keepAge
        ? "Сохрани лицо, возраст и узнаваемость человека с исходного фото. Не подменяй его другим человеком."
        : "Сохрани лицо и узнаваемость человека с исходного фото. Не подменяй его другим человеком.";
  const extras = template.sceneAge
    ? template.audience === "couple"
      ? "Не добавляй логотипы, водяные знаки и третьего человека. Текст на кадре — только указанная праздничная надпись."
      : "Не добавляй логотипы, водяные знаки и лишних людей. Текст на кадре — только указанная праздничная надпись."
    : template.audience === "couple"
      ? "Не добавляй текст, логотипы, водяные знаки и третьего человека."
      : "Не добавляй текст, логотипы, водяные знаки и лишних людей.";

  const title = applySceneAge(template.title, sceneAge);
  const summary = applySceneAge(template.summary, sceneAge);
  const shotTitle = applySceneAge(shot.title, sceneAge);
  const shotNote = applySceneAge(shot.note, sceneAge);

  return [
    template.audience === "couple"
      ? "Собери один фотореалистичный кадр по двум загруженным фото."
      : "Собери один фотореалистичный кадр по загруженному фото.",
    identity,
    extras,
    `Образ: ${title}. ${summary}`,
    `Кадр: ${shotTitle}. ${shotNote}`,
    sceneAgeClause(template.sceneAge, sceneAge),
    refinementClause(refine),
  ]
    .filter((part): part is string => Boolean(part))
    .join(" ");
}
