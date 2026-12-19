import { refinementClause, withoutVisitorAge, type FrameRefinement } from "./refinements";
import { applySceneAge, sceneAgeClause } from "./scene-age";
import { lookAsksAge, type Template, type TemplateShot } from "./templates";

/** Scene text stays in the catalog's own words. The identity lock is fixed. */
export function shotPrompt(template: Template, shot: TemplateShot, refine?: FrameRefinement): string {
  const visitorRefine = lookAsksAge(template.audience) ? refine : refine ? withoutVisitorAge(refine) : refine;
  const sceneAge = template.sceneAge ? visitorRefine?.age : undefined;
  const keepAge = visitorRefine?.age === undefined && !template.sceneAge;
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
  const extras = template.sceneAge || template.slug === "den-rozhdeniya-v-chernom"
    ? template.audience === "couple"
      ? "Не добавляй логотипы, водяные знаки и третьего человека. Текст на кадре — только указанная праздничная надпись."
      : "Не добавляй логотипы, водяные знаки и лишних людей. Текст на кадре — только указанная праздничная надпись."
    : template.audience === "couple"
      ? "Не добавляй текст, логотипы, водяные знаки и третьего человека."
      : template.audience === "family"
        ? `Используй ровно загруженных людей, не больше ${template.input.max}. Не добавляй посторонних и не дублируй лица. Не сжимай лишних людей в кадр. Не обрезай лица и головы. Не добавляй текст, логотипы и водяные знаки. Питомец появляется только если загружено его фото или пользователь явно выбрал питомца.`
        : "Не добавляй текст, логотипы, водяные знаки и лишних людей.";

  const title = applySceneAge(template.title, sceneAge);
  const summary = applySceneAge(template.summary, sceneAge);
  const shotTitle = applySceneAge(shot.title, sceneAge);
  const shotNote = applySceneAge(shot.note, sceneAge);

  return [
    template.audience === "couple"
      ? "Собери один фотореалистичный кадр по двум загруженным фото."
      : template.audience === "family"
        ? "Собери один фотореалистичный кадр по всем загруженным фото."
        : "Собери один фотореалистичный кадр по загруженному фото.",
    identity,
    extras,
    `Образ: ${title}. ${summary}`,
    `Кадр: ${shotTitle}. ${shotNote}`,
    sceneAgeClause(template.sceneAge, sceneAge, template.slug),
    refinementClause(visitorRefine),
  ]
    .filter((part): part is string => Boolean(part))
    .join(" ");
}
