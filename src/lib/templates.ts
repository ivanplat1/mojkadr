export type Audience = "self" | "couple" | "family";
export type TemplateKind = "photo" | "photoshoot";

export type TemplateShot = {
  id: string;
  title: string;
  note: string;
};

export type Template = {
  slug: string;
  title: string;
  kind: TemplateKind;
  audience: Audience;
  summary: string;
  input: { min: number; max: number; hint: string };
  shots: TemplateShot[];
};

export const audienceLabel: Record<Audience, string> = {
  self: "Для себя",
  couple: "Парные",
  family: "Семейные",
};

export const kindLabel: Record<TemplateKind, string> = {
  photo: "Одно фото",
  photoshoot: "Фотосессия",
};

const selfInput = {
  min: 1,
  max: 1,
  hint: "Одно своё фото анфас, где лицо хорошо видно. JPG, PNG, WEBP или HEIC.",
};

const coupleInput = {
  min: 2,
  max: 2,
  hint: "Два фото: вы и второй человек. Оба кадра анфас, лицо не закрыто.",
};

const familyInput = {
  min: 2,
  max: 4,
  hint: "От двух до четырёх фото людей, которые будут в кадре. Детские образы отдельно не делаем.",
};

function photo(
  slug: string,
  title: string,
  audience: Audience,
  summary: string,
  shot: TemplateShot,
  input: Template["input"],
): Template {
  return { slug, title, kind: "photo", audience, summary, input, shots: [shot] };
}

function shoot(
  slug: string,
  title: string,
  audience: Audience,
  summary: string,
  shots: TemplateShot[],
  input: Template["input"],
): Template {
  return { slug, title, kind: "photoshoot", audience, summary, input, shots };
}

export const templates: Template[] = [
  photo(
    "svet-u-okna",
    "Свет у окна",
    "self",
    "Спокойный домашний портрет при дневном свете. Для аватара и личной ленты.",
    { id: "window", title: "У окна", note: "Мягкий дневной свет, спокойный портрет по грудь." },
    selfInput,
  ),
  photo(
    "vecher-v-gorode",
    "Вечер в городе",
    "self",
    "Городской вечерний кадр без студии и визажиста.",
    { id: "city", title: "На вечерней улице", note: "Тёплый городской свет, портрет в три четверти." },
    selfInput,
  ),
  photo(
    "obraz-s-tsvetami",
    "Образ с цветами",
    "self",
    "Один праздничный образ, если хочется красивое фото без повода идти в студию.",
    { id: "flowers", title: "С букетом", note: "Крупный портрет, цветы рядом с лицом, светлый фон." },
    selfInput,
  ),
  photo(
    "u-vody",
    "Кадр у воды",
    "self",
    "Курортное или морское настроение с вашего обычного снимка.",
    { id: "water", title: "У воды", note: "Портрет на открытом воздухе, спокойная вода на заднем плане." },
    selfInput,
  ),
  photo(
    "prazdnichny-portret",
    "Праздничный портрет",
    "self",
    "Нарядный кадр, которым можно поделиться с близкими.",
    { id: "party", title: "Праздничный портрет", note: "Нарядный портрет, тёплый свет, без реквизита резюме и офиса." },
    selfInput,
  ),
  photo(
    "kadr-vdvoem",
    "Кадр вдвоём",
    "couple",
    "Совместный портрет по двум отдельным фото: для пары или чтобы примерить общий кадр.",
    { id: "together", title: "Портрет вдвоём", note: "Два человека рядом, кафе или спокойный интерьер." },
    coupleInput,
  ),
  photo(
    "chb-portret",
    "Ч/б портрет",
    "self",
    "Чёрно-белый студийный портрет в стиле журнальной съёмки.",
    { id: "bw", title: "Ч/б портрет", note: "Мягкий студийный свет, чёрная водолазка, спокойный взгляд." },
    selfInput,
  ),
  photo(
    "parizhskoe-kafe",
    "Парижское кафе",
    "self",
    "Утренний кадр за столиком уличного кафе: кофе, круассан и городской свет.",
    { id: "cafe", title: "За столиком", note: "Тренч, чашка кофе, мягкое утреннее солнце." },
    selfInput,
  ),
  photo(
    "semeyny-portret",
    "Семейный портрет",
    "family",
    "Общий домашний портрет — не нужно ждать, пока вся семья освободится в один день.",
    { id: "family", title: "Домашний портрет", note: "Небольшая группа в светлой комнате, лица видны." },
    familyInput,
  ),
  shoot(
    "utro-doma",
    "Утро дома",
    "self",
    "Шесть кадров одного домашнего утра. Одна загрузка, один образ, разные позы и ракурсы.",
    [
      { id: "window", title: "У окна", note: "Свет сбоку, портрет по грудь." },
      { id: "cup", title: "С чашкой", note: "Руки и лицо, бытовой жест." },
      { id: "close", title: "Крупно", note: "Лицо крупно, спокойное выражение." },
      { id: "turn", title: "Вполоборота", note: "Поворот корпуса, тот же свет." },
      { id: "sit", title: "Сидя", note: "Сидит у окна, кадр по колено." },
      { id: "hands", title: "Деталь", note: "Крупно руки и ткань одежды." },
    ],
    selfInput,
  ),
  shoot(
    "progulka",
    "Прогулка",
    "self",
    "Шесть кадров одной прогулки: для ленты, где нужен не один удачный снимок, а серия.",
    [
      { id: "walk", title: "На ходу", note: "Идёт по аллее, кадр в рост." },
      { id: "stop", title: "Остановилась", note: "Смотрит в камеру, поясной портрет." },
      { id: "close", title: "Крупно", note: "Лицо на фоне зелени." },
      { id: "side", title: "Сбоку", note: "Профиль в три четверти." },
      { id: "bench", title: "На скамейке", note: "Сидит, тот же образ." },
      { id: "detail", title: "Деталь", note: "Обувь или край одежды на дорожке." },
    ],
    selfInput,
  ),
  shoot(
    "prazdnichny-vyhod",
    "Праздничный выход",
    "self",
    "Набор из шести нарядных кадров вместо долгой подготовки и съёмки перед праздником.",
    [
      { id: "door", title: "Перед выходом", note: "Портрет в прихожей, нарядный образ." },
      { id: "light", title: "В тёплом свете", note: "Поясной портрет, ламповый свет." },
      { id: "close", title: "Крупно", note: "Лицо и украшение, если оно есть на исходнике — не выдумывать новое." },
      { id: "turn", title: "Поворот", note: "Вполоборота, тот же наряд." },
      { id: "table", title: "У стола", note: "Сидит за накрытым столом." },
      { id: "hands", title: "Руки", note: "Крупно руки на ткани платья или блузы." },
    ],
    selfInput,
  ),
  shoot(
    "vyhodnye-vdvoem",
    "Выходные вдвоём",
    "couple",
    "Шесть совместных кадров по двум фото. Без отдельного инструмента «склеить снимки».",
    [
      { id: "walk", title: "Прогулка", note: "Два человека идут рядом." },
      { id: "cafe", title: "За столиком", note: "Сидят напротив друг друга." },
      { id: "close", title: "Крупно вдвоём", note: "Лица рядом, спокойный фон." },
      { id: "look", title: "Смотрят в кадр", note: "Оба смотрят в камеру." },
      { id: "side", title: "Сбоку", note: "Общий план сбоку." },
      { id: "hands", title: "Руки", note: "Крупно две руки." },
    ],
    coupleInput,
  ),
  shoot(
    "zolotoy-chas",
    "Золотой час",
    "self",
    "Шесть кадров в поле на закате: одно платье, тёплый свет и разные позы.",
    [
      { id: "walk", title: "На ходу", note: "Идёт по полю, смотрит через плечо." },
      { id: "flowers", title: "С цветами", note: "Сидит с полевыми цветами в руках." },
      { id: "close", title: "Крупно", note: "Лицо в тёплом контровом свете." },
      { id: "turn", title: "Вполоборота", note: "Поворот корпуса, тот же закат." },
      { id: "sit", title: "В траве", note: "Сидит среди ромашек, кадр по колено." },
      { id: "detail", title: "Деталь", note: "Крупно руки и ткань платья." },
    ],
    selfInput,
  ),
  shoot(
    "semeynye-vyhodnye",
    "Семейные выходные",
    "family",
    "Шесть домашних кадров небольшой семьёй. Это не детская фотосессия и не школьный альбом.",
    [
      { id: "sofa", title: "На диване", note: "Группа сидит вместе, лица видны." },
      { id: "window", title: "У окна", note: "Общий портрет при дневном свете." },
      { id: "close", title: "Ближе", note: "Крупнее лица, тот же интерьер." },
      { id: "kitchen", title: "На кухне", note: "Стоят рядом у стола." },
      { id: "laugh", title: "Общий план", note: "Чуть шире, все в кадре." },
      { id: "detail", title: "Деталь", note: "Руки или чашки на столе, без нового человека в кадре." },
    ],
    familyInput,
  ),
];

export function getTemplate(slug: string): Template | undefined {
  return templates.find((template) => template.slug === slug);
}

export function filterTemplates(filters: {
  kind?: string;
  audience?: string;
}): Template[] {
  return templates.filter((template) => {
    if (filters.kind === "photo" || filters.kind === "photoshoot") {
      if (template.kind !== filters.kind) return false;
    }
    if (filters.audience === "self" || filters.audience === "couple" || filters.audience === "family") {
      if (template.audience !== filters.audience) return false;
    }
    return true;
  });
}
