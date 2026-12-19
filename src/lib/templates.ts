export type Audience = "self" | "couple" | "family";
export type TemplateKind = "photo" | "photoshoot";
export type Gender = "male" | "female";
/** Scene themes taken from catalog titles, summaries, and art motifs. */
export type Theme = "home" | "city" | "park" | "sea" | "holiday" | "flowers";
export type ArtMotif = "window" | "city" | "floral" | "water" | "festive" | "couple" | "family" | "walk";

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
  /** Shown in the home carousel and the «Тренды» catalog filter. */
  trend?: boolean;
  /** Set for a solo look. Couple and family templates stay out of these filters. */
  gender?: Gender;
  /** Scene theme for the catalog «Тематика» filter. */
  theme?: Theme;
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

export const genderLabel: Record<Gender, string> = {
  male: "Мужской",
  female: "Женский",
};

export const THEMES: Theme[] = ["home", "city", "park", "sea", "holiday", "flowers"];

export const themeLabel: Record<Theme, string> = {
  home: "Дом",
  city: "Город",
  park: "Парк",
  sea: "Море",
  holiday: "Праздник",
  flowers: "Цветы",
};

export function isTheme(value: string | undefined): value is Theme {
  return THEMES.includes(value as Theme);
}

/** Fallback for a look without an explicit theme, using the catalog art motif. */
export function themeFromMotif(motif: ArtMotif, audience?: Audience): Theme {
  if (motif === "city") return "city";
  if (motif === "floral") return "flowers";
  if (motif === "water") return "sea";
  if (motif === "festive") return "holiday";
  if (motif === "walk") return "park";
  if (motif === "couple" || motif === "family") return "home";
  if (audience === "couple" || audience === "family") return "home";
  return "home";
}

export function themeOf(template: Template): Theme {
  return template.theme ?? themeFromMotif("window", template.audience);
}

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
  hint: "От двух до четырёх фотографий лиц, которые будут в кадре. Если среди них несовершеннолетний, загрузку подтверждает отметка о согласии изображённых лиц.",
};

/** Looks whose composition is built for up to five people. Other family looks stay at four. */
const familyInputFive = {
  min: 2,
  max: 5,
  hint: "От двух до пяти фотографий лиц, которые будут в кадре. Больше пяти человек в один кадр не собираем: разделите семью на несколько кадров или групп. Если среди них несовершеннолетний, загрузку подтверждает отметка о согласии изображённых лиц.",
};

function photo(
  slug: string,
  title: string,
  audience: Audience,
  summary: string,
  shot: TemplateShot,
  input: Template["input"],
  trend = false,
): Template {
  return { slug, title, kind: "photo", audience, summary, input, shots: [shot], ...(trend ? { trend: true } : {}) };
}

function shoot(
  slug: string,
  title: string,
  audience: Audience,
  summary: string,
  shots: TemplateShot[],
  input: Template["input"],
  trend = false,
): Template {
  return { slug, title, kind: "photoshoot", audience, summary, input, shots, ...(trend ? { trend: true } : {}) };
}

const catalog: Template[] = [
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
    { id: "city", title: "На вечерней улице", note: "Пальто, вечерняя улица, тёплый свет фонарей." },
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
    "muzhskoy-portret",
    "Портрет в пиджаке",
    "self",
    "Спокойный студийный портрет в пиджаке — для профиля и личной ленты.",
    { id: "portrait", title: "В пиджаке", note: "Мягкий боковой свет, тёмный фон, кадр по грудь." },
    selfInput,
  ),
  photo(
    "delovoy-portret",
    "Деловой портрет",
    "self",
    "Тёмный пиджак, светлая рубашка, спокойный офисный фон.",
    { id: "office", title: "В пиджаке", note: "Мужчина по грудь, пиджак и рубашка без галстука, ровный свет, нейтральный фон." },
    selfInput,
  ),
  photo(
    "muzhskoy-u-okna",
    "Портрет у окна",
    "self",
    "Рубашка у окна, мягкий дневной свет, без студийного грима.",
    { id: "window", title: "У окна", note: "Мужчина у окна, светлая рубашка, дневной свет сбоку, кадр по грудь." },
    selfInput,
  ),
  photo(
    "muzhskoy-palto",
    "Пальто на улице",
    "self",
    "Тёмное пальто, спокойная улица и тёплый свет.",
    { id: "coat", title: "В пальто", note: "Мужчина в тёмном пальто, вечерняя улица, тёплые фонари, кадр по пояс." },
    selfInput,
  ),
  photo(
    "chernyy-sviter",
    "Чёрный свитер",
    "self",
    "Домашний портрет в чёрном свитере на спокойном фоне.",
    { id: "sweater", title: "В свитере", note: "Мужчина в чёрном свитере, мягкий домашний свет, нейтральная стена, кадр по грудь." },
    selfInput,
  ),
  photo(
    "muzhskoy-vecher",
    "Вечерний портрет",
    "self",
    "Тёмная рубашка и приглушённый тёплый свет.",
    { id: "evening", title: "Вечерний свет", note: "Мужчина в тёмной рубашке, тёплый боковой свет, тёмный фон, спокойный взгляд." },
    selfInput,
  ),
  shoot(
    "muzhskoy-den",
    "Один день",
    "self",
    "От 3 фото одного дня: окно, пиджак, улица, свитер, крупный план и вечер.",
    [
      { id: "window", title: "У окна", note: "Мужчина у окна, светлая рубашка, дневной свет, кадр по грудь." },
      { id: "jacket", title: "В пиджаке", note: "Тот же мужчина в тёмном пиджаке, нейтральный фон, мягкий студийный свет." },
      { id: "street", title: "На улице", note: "Тот же мужчина в пальто, городская улица днём, кадр по пояс." },
      { id: "sweater", title: "В свитере", note: "Тот же мужчина в чёрном свитере, домашний свет, спокойный фон." },
      { id: "close", title: "Крупный план", note: "Крупный портрет того же мужчины, лицо и плечи, мягкий свет." },
      { id: "evening", title: "Вечер", note: "Тот же мужчина в тёмной рубашке, тёплый вечерний свет, тёмный фон." },
    ],
    selfInput,
  ),
  photo(
    "den-rozhdeniya",
    "День рождения",
    "self",
    "Праздничный кадр с тортом и свечами, которым можно поделиться с близкими.",
    { id: "cake", title: "Со свечами", note: "Нарядное платье, торт и тёплый свет свечей." },
    selfInput,
  ),
  photo(
    "kadr-vdvoem",
    "Кадр вдвоём",
    "couple",
    "Чёрно-белый студийный портрет по двум отдельным фото.",
    { id: "together", title: "Портрет вдвоём", note: "Два человека рядом, чёрная одежда, светлая студия." },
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
    "retro-nuar",
    "Ретро-нуар",
    "self",
    "Чёрно-белый портрет в духе старого кино: тёмный фон и полосы света от жалюзи.",
    {
      id: "blinds",
      title: "У жалюзи",
      note: "Чёрная водолазка и тёмное пальто, тень жалюзи, тёмный фон, кадр по грудь.",
    },
    selfInput,
  ),
  photo(
    "v-mashine",
    "В машине",
    "self",
    "Ночной кадр за рулём: чёрная толстовка, кепка и огни города за окном.",
    { id: "wheel", title: "За рулём", note: "Сидит в машине, чёрная толстовка и кепка, ночной город за стеклом." },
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
    "alyy-atlas",
    "Алый атлас",
    "self",
    "Вечернее платье из алого атласа на тёмном студийном фоне.",
    { id: "satin", title: "В атласе", note: "Длинное алое атласное платье, мягкий направленный свет, кадр по колено." },
    selfInput,
  ),
  photo(
    "babochki-v-volosah",
    "Бабочки в волосах",
    "self",
    "Светлый портрет: несколько бабочек в волосах и мягкий дневной свет.",
    { id: "wings", title: "С бабочками", note: "Светлое платье, бабочки в волосах, спокойный фон, кадр по грудь." },
    selfInput,
  ),
  photo(
    "krasnaya-shlyapa",
    "Красная шляпа",
    "self",
    "Студийный портрет в красной шляпе и тёмном пальто.",
    { id: "hat", title: "В шляпе", note: "Красная шляпа с широкими полями, тёмное пальто, кадр по грудь." },
    selfInput,
  ),
  photo(
    "epoha-dzhaza",
    "Эпоха джаза",
    "self",
    "Образ 1920-х: платье, жемчуг и тёплый свет зала.",
    { id: "jazz", title: "С жемчугом", note: "Платье в духе 1920-х, нитка жемчуга, тёплый свет, кадр по пояс." },
    selfInput,
  ),
  photo(
    "pod-dozhdem",
    "Под дождём",
    "self",
    "Ночная мокрая улица: пальто, прозрачный зонт и фонари.",
    { id: "rain", title: "С зонтом", note: "Тёмное пальто и прозрачный зонт, мокрый асфальт, тёплые фонари, кадр по пояс." },
    selfInput,
  ),
  photo(
    "na-kryshe",
    "На крыше",
    "self",
    "Городской закат на крыше, лёгкое пальто, дома за спиной не в фокусе.",
    { id: "roof", title: "На закате", note: "Лёгкое пальто, крыша и закатный город, кадр по пояс." },
    selfInput,
  ),
  photo(
    "zakat-u-morya",
    "Закат у моря",
    "self",
    "Берег на закате и лёгкое светлое платье.",
    { id: "shore", title: "У воды", note: "Светлое платье, море и закат, кадр по колено." },
    selfInput,
  ),
  photo(
    "osenniy-park",
    "Осенний парк",
    "self",
    "Пальто и аллея с жёлтыми листьями при дневном свете.",
    { id: "alley", title: "На аллее", note: "Бежевое пальто, жёлтые листья, дневной свет, кадр по пояс." },
    selfInput,
  ),
  photo(
    "neon",
    "Неон",
    "self",
    "Ночная улица и цветные блики на куртке, без читаемых вывесок.",
    { id: "glow", title: "В неоне", note: "Тёмная куртка, ночная улица, цветные блики, кадр по грудь." },
    selfInput,
  ),
  photo(
    "v-bare",
    "В баре",
    "self",
    "Тёмная рубашка у стойки и тёплый приглушённый свет.",
    { id: "bar", title: "У стойки", note: "Тёмная рубашка, барная стойка, тёплые лампы, кадр по грудь." },
    selfInput,
  ),
  photo(
    "moroznyy-zakat",
    "Морозный закат",
    "self",
    "Зимний берег: тёмное пальто, иней на ветках и низкое розовое солнце.",
    { id: "frost", title: "На берегу", note: "Тёмное пальто, снежный берег и морозный закат, кадр по пояс." },
    selfInput,
  ),
  photo(
    "iney-na-resnitsah",
    "Иней на ресницах",
    "self",
    "Крупный зимний портрет: тонкий иней на ресницах и холодный мягкий свет.",
    { id: "lashes", title: "Крупно", note: "Иней на ресницах, светлый свитер, снежный фон не в фокусе." },
    selfInput,
  ),
  photo(
    "retro-pevitsa",
    "Ретро-певица",
    "self",
    "Сцена: вечернее платье, винтажный микрофон и тёплый свет софита.",
    { id: "mic", title: "У микрофона", note: "Вечернее платье и винтажный микрофон, тёплый свет зала, кадр по пояс. Надписей нет." },
    selfInput,
  ),
  photo(
    "igrushki-v-volosah",
    "Игрушки в волосах",
    "self",
    "Праздничный портрет: стеклянные ёлочные шары в волосах и тёплый домашний свет.",
    { id: "ornaments", title: "С шарами", note: "Светлое платье, несколько ёлочных шаров в волосах, кадр по грудь." },
    selfInput,
  ),
  photo(
    "devushka-s-podarkom",
    "Девушка с подарком",
    "self",
    "Праздничный кадр: коробка с бантом в руках и тёплый свет гирлянды.",
    { id: "box", title: "С коробкой", note: "Тёмное платье и большая коробка с бантом, огни гирлянды, кадр по пояс. На коробке нет текста." },
    selfInput,
  ),
  photo(
    "semeyny-portret",
    "Семейный портрет",
    "family",
    "Общий домашний портрет — не нужно ждать, пока вся семья освободится в один день.",
    { id: "family", title: "На диване", note: "Небольшая группа на светлом диване, лица видны." },
    familyInput,
  ),
  shoot(
    "shest-obrazov",
    "Шесть образов",
    "self",
    "От 3 фото в разных стилях по одному снимку: кафе, чёрно-белая студия, вечерний город, поле, цветы и свет у окна. В кадр попадает только стиль этого снимка.",
    [
      { id: "cafe", title: "В кафе", note: "Бежевый тренч, уличное кафе, кофе и круассан, утреннее солнце. Рядом нет другого человека." },
      { id: "studio", title: "В студии", note: "Чёрно-белый портрет, чёрная водолазка, мягкий свет и серый фон, кадр по грудь." },
      { id: "city", title: "Вечерний город", note: "Бежевое пальто, вечерняя улица, тёплый свет фонарей, кадр по грудь." },
      { id: "field", title: "В поле", note: "Светлое платье, золотой час в поле, кадр по колено." },
      { id: "flowers", title: "С цветами", note: "Светлая блуза и букет пионов у лица, мягкий дневной свет." },
      { id: "window", title: "У окна", note: "Светлый свитер, большое окно и домашний дневной свет, кадр по грудь." },
    ],
    selfInput,
  ),
  shoot(
    "novogodniy-les",
    "Новогодний лес",
    "self",
    "От 3 зимних фото в белой шубе и шапке: снежный лес, ель и букет с красными ягодами.",
    [
      { id: "close", title: "Крупно", note: "Лицо, белая меховая шапка и рыжие волосы, снег на заднем плане." },
      { id: "bouquet", title: "С букетом", note: "Стоит в шубе, в руках ель с красными ягодами." },
      { id: "snow", title: "На снегу", note: "Присела в сугробе, тот же букет и белые сапоги." },
      { id: "tree", title: "У ёлки", note: "Стоит у заснеженной ветки, букет в другой руке." },
      { id: "hands", title: "Букет", note: "Крупнее лицо и букет, руки без варежек." },
      { id: "path", title: "На тропе", note: "Идёт по снежной тропе, букет в одной руке." },
    ],
    selfInput,
  ),
  shoot(
    "zhemchug-i-vintazh",
    "Жемчуг и винтаж",
    "self",
    "От 3 фото в светлом жакете и жемчуге: кресло, окно и мягкий дневной свет.",
    [
      { id: "chair", title: "В кресле", note: "Сидит в винтажном кресле, кадр по пояс." },
      { id: "close", title: "Крупно", note: "Лицо и жемчуг, рука у подбородка." },
      { id: "window", title: "У окна", note: "Стоит у высокого окна, тот же жакет." },
      { id: "turn", title: "Вполоборота", note: "Поворот корпуса, мягкий боковой свет." },
      { id: "pearls", title: "Жемчуг", note: "Крупно колье и ворот жакета." },
      { id: "room", title: "В гостиной", note: "Чуть шире, классический интерьер." },
    ],
    selfInput,
  ),
  shoot(
    "progulka",
    "Прогулка",
    "self",
    "От 3 фото одной прогулки: для ленты, где нужен не один удачный снимок, а серия.",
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
    "ostrye-kozyrki",
    "Острые козырьки",
    "self",
    "От 3 фото в серой тройке и тёмном пальто: переулок, ретро-авто, кабинет и кирпичная стена.",
    [
      { id: "car", title: "У машины", note: "Стоит у чёрного ретро-авто, кепка, пальто и серая тройка." },
      { id: "chair", title: "В кресле", note: "Сидит в кожаном кресле, тот же костюм, бокал на столике." },
      { id: "vest", title: "Без пальто", note: "Жилет и белая рубашка, кабинет, кепка лежит рядом." },
      { id: "alley", title: "В переулке", note: "Поясной портрет в кепке на мощёной улице." },
      { id: "turn", title: "Вполоборота", note: "Стоит в кабинете, взгляд в сторону, пальто и тройка." },
      { id: "wall", title: "У кирпича", note: "Портрет у кирпичной стены, пальто и серая тройка." },
    ],
    selfInput,
  ),
  shoot(
    "prazdnichny-vyhod",
    "Праздничный выход",
    "self",
    "От 3 нарядных фото вместо долгой подготовки и съёмки перед праздником.",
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
    "От 3 совместных фото по двум снимкам. Без отдельного инструмента «склеить снимки».",
    [
      { id: "walk", title: "Прогулка", note: "Два человека идут рядом." },
      { id: "cafe", title: "За столиком", note: "Сидят рядом, две чашки кофе." },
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
    "От 3 фото в поле на закате: одно платье, тёплый свет и разные позы.",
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
    "От 3 домашних фото небольшой семьёй. Это не детская фотосессия и не школьный альбом.",
    [
      { id: "sofa", title: "На диване", note: "Группа сидит вместе, лица видны." },
      { id: "window", title: "У окна", note: "Стоят вместе у окна, лица видны." },
      { id: "close", title: "Ближе", note: "Крупнее лица, тот же интерьер." },
      { id: "kitchen", title: "На кухне", note: "Стоят рядом у стола." },
      { id: "laugh", title: "Общий план", note: "Чуть шире, все в кадре." },
      { id: "detail", title: "Деталь", note: "Руки или чашки на столе, без нового человека в кадре." },
    ],
    familyInput,
  ),
  photo(
    "u-kamina",
    "У камина",
    "self",
    "Новогодний портрет у огня: свитер с узором, свечи и ёлка за спиной.",
    { id: "hearth", title: "У камина", note: "Свитер с орнаментом, подбородок на руке, тёплый свет камина." },
    selfInput,
    true,
  ),
  photo(
    "zimniy-podarok",
    "Зимний подарок",
    "self",
    "Снежный кадр в шапке и шарфе, с коробкой в руках.",
    { id: "gift", title: "С подарком", note: "Красная шапка, шарф и подарок, снег и лес за спиной." },
    selfInput,
    true,
  ),
  photo(
    "krasnyy-sviter",
    "Красный свитер",
    "self",
    "Праздничный портрет у ёлки в красном свитере со спущенным плечом.",
    { id: "red", title: "У ёлки", note: "Красный свитер, золотая звезда и свеча, огни гирлянды." },
    selfInput,
    true,
  ),
  photo(
    "teplyy-vecher",
    "Тёплый вечер",
    "self",
    "Светлый свитер, подарки и камин — спокойный домашний кадр к празднику.",
    { id: "cream", title: "В свитере", note: "Кремовый свитер, ёлка и камин, мягкий тёплый свет." },
    selfInput,
    true,
  ),
  photo(
    "rozhdestvenskaya-yarmarka",
    "Рождественская ярмарка",
    "self",
    "Уличный кадр на ярмарке: красное пальто, шарф и горячий напиток.",
    { id: "market", title: "С какао", note: "Снег, гирлянды ярмарки, пальто и стакан с какао." },
    selfInput,
    true,
  ),
  photo(
    "semya-v-lesu",
    "Семья в лесу",
    "family",
    "Общий зимний портрет в снежном лесу: шарфы, шапки и фонарь.",
    { id: "woods", title: "В снегу", note: "Семья в зимней одежде, ели, фонарь и подарок." },
    familyInput,
    true,
  ),
  photo(
    "serebryanyy-vecher",
    "Серебряный вечер",
    "self",
    "Светлый свитер и серебряные украшения на фоне белой ёлки.",
    { id: "silver", title: "В белом", note: "Белый свитер, серебряные шары и снежинки, спокойный портрет." },
    selfInput,
    true,
  ),
  photo(
    "pod-pledom",
    "Под пледом",
    "family",
    "Семейный кадр под пледом с кружками какао и снегом за окном.",
    { id: "cocoa", title: "С какао", note: "Свитеры с орнаментом, плед и две кружки, вечерние огни." },
    familyInput,
    true,
  ),
  shoot(
    "zolotye-payetki",
    "Золотые пайетки",
    "self",
    "От 3 праздничных фото в золотом платье: ёлка, бокал, подарок и свеча.",
    [
      { id: "smile", title: "Улыбка", note: "Крупный портрет, тёплый свет гирлянды." },
      { id: "tree", title: "У ёлки", note: "Сидит, подбородок на руке, огни за спиной." },
      { id: "glass", title: "С бокалом", note: "Поворот через плечо, бокал и золотое платье." },
      { id: "laugh", title: "Смех", note: "Руки за головой, тот же образ и свет." },
      { id: "gift", title: "С подарком", note: "Коробка с золотым бантом, свечи рядом." },
      { id: "candle", title: "У свечи", note: "Крупный план, свеча и золотой шар." },
    ],
    selfInput,
    true,
  ),
  shoot(
    "serebryanyy-blesk",
    "Серебряный блеск",
    "self",
    "От 3 фото в серебряном платье: бенгальский огонь, диско-шар и конфетти.",
    [
      { id: "portrait", title: "Портрет", note: "Крупно, длинные серьги, мягкий свет." },
      { id: "sparkler", title: "Бенгальский огонь", note: "Улыбка и искра в вытянутой руке." },
      { id: "disco", title: "У шара", note: "Зеркальный шар, рука у лица." },
      { id: "gift", title: "С подарком", note: "Серебряная коробка, смеётся." },
      { id: "shoulder", title: "Через плечо", note: "Спина платья и взгляд назад." },
      { id: "confetti", title: "Конфетти", note: "Дует конфетти с ладоней." },
    ],
    selfInput,
    true,
  ),
  photo(
    "uyutnyy-zimniy-portret",
    "Уютный зимний портрет",
    "self",
    "Нежный крупный портрет в объёмном молочном свитере, рукава которого закрывают нижнюю часть лица.",
    {
      id: "gaze",
      title: "Взгляд над рукавом",
      note: "Очень крупный портрет: оба длинных рукава подняты к губам и закрывают рот почти полностью, видны глаза и верхняя часть носа.",
    },
    selfInput,
    true,
  ),
  photo(
    "zimnyaya-skazka-v-zasnezhennom-lesu",
    "Зимняя сказка в заснеженном лесу",
    "self",
    "Крупный зимний портрет вплотную к заснеженным еловым ветвям в тёплом свете заката.",
    {
      id: "forest",
      title: "Лицом среди еловых ветвей",
      note: "Очень крупный портрет: лицо почти касается заснеженной ели справа, ветви находятся перед лицом и частично перекрывают его.",
    },
    selfInput,
    true,
  ),
  photo(
    "zolotaya-osen",
    "Золотая осень",
    "self",
    "Уютный осенний портрет на природе в тёплом свитере и джинсах.",
    {
      id: "autumn",
      title: "Осеннее настроение",
      note: "Девушка сидит на ковре из осенних листьев, обнимает колени и держит кленовый лист.",
    },
    selfInput,
  ),
  photo(
    "uyutnoe-utro-s-kofe",
    "Уютное утро с кофе",
    "self",
    "Домашний крупный портрет в объёмном вязаном свитере с чашкой кофе.",
    {
      id: "coffee",
      title: "Кофейное утро",
      note: "Расслабленный крупный портрет в мягком свитере, рядом в кадре керамическая чашка кофе.",
    },
    selfInput,
  ),
  photo(
    "volshebstvo-novogodney-elki",
    "Волшебство новогодней ёлки",
    "self",
    "Атмосферный праздничный портрет у украшенной гирляндами ели.",
    {
      id: "tree",
      title: "Новогоднее украшение",
      note: "Девушка в вязаном свитере украшает еловую ветку стеклянным шаром при тёплом свете гирлянд.",
    },
    selfInput,
  ),
  photo(
    "bubblegum",
    "Bubblegum",
    "self",
    "Дерзкий студийный портрет с розовым пузырём жвачки и выразительной позой.",
    {
      id: "bubble",
      title: "Розовый пузырь",
      note: "Девушка надувает розовый пузырь из жвачки, подняв руки к волосам.",
    },
    selfInput,
  ),
  photo(
    "neonovoe-nastroenie",
    "Неоновое настроение",
    "self",
    "Яркий молодёжный портрет в кислотно-зелёной шапке и с выразительными аксессуарами.",
    {
      id: "wink",
      title: "Подмигни камере",
      note: "Крупный портрет в яркой салатовой шапке, девушка подмигивает и указывает пальцами на щёки.",
    },
    selfInput,
  ),
  photo(
    "retro-glamur",
    "Ретро-гламур",
    "self",
    "Контрастный бьюти-портрет с красной помадой, чёрной водолазкой и эффектными серьгами.",
    {
      id: "kiss",
      title: "Поцелуй",
      note: "Крупный портрет с выразительными красными губами, чёлкой и длинными серьгами на светлом фоне.",
    },
    selfInput,
  ),
  shoot(
    "semeynoe-rozhdestvo-u-elki",
    "Семейное Рождество у ёлки",
    "family",
    "Тёплый праздничный семейный портрет в уютной гостиной с украшенной ёлкой и камином.",
    [
      {
        id: "tree",
        title: "У ёлки",
        note: "Тёплый праздничный семейный портрет в уютной гостиной с украшенной ёлкой и камином.",
      },
      {
        id: "hearth",
        title: "У камина",
        note: "Та же семья у камина с праздничными носками, ёлка рядом, лица всех выбранных людей видны.",
      },
      {
        id: "gifts",
        title: "С подарками",
        note: "Семья на ковре у ёлки, рядом коробки без надписей, все лица полностью в кадре.",
      },
      {
        id: "close",
        title: "Ближе",
        note: "Крупнее лица той же семьи в вязаных свитерах, тёплый свет гирлянд.",
      },
      {
        id: "sofa",
        title: "На диване",
        note: "Семья сидит вместе на светлом диване, ёлка и камин на заднем плане.",
      },
      {
        id: "wide",
        title: "Общий план",
        note: "Чуть шире: все выбранные люди в гостиной, головы не обрезаны, лишних людей нет.",
      },
    ],
    familyInput,
  ),
  photo(
    "semeynyy-portret-v-chernom",
    "Семейный портрет в чёрном",
    "family",
    "Строгий минималистичный семейный портрет на чёрном фоне с последовательным расположением лиц.",
    {
      id: "line",
      title: "Портрет в линию",
      note: "Строгий минималистичный семейный портрет на чёрном фоне с последовательным расположением лиц.",
    },
    familyInput,
  ),
  photo(
    "minimalizm-v-chernom",
    "Минимализм в чёрном",
    "family",
    "Лаконичный семейный студийный портрет в чёрной одежде на нейтральном фоне.",
    {
      id: "studio",
      title: "Семья в студии",
      note: "Лаконичный семейный студийный портрет в чёрной одежде на нейтральном фоне.",
    },
    familyInput,
  ),
  photo(
    "cherno-belaya-klassika",
    "Чёрно-белая классика",
    "family",
    "Эмоциональный монохромный семейный портрет с близким расположением и мягким светом.",
    {
      id: "together",
      title: "Вместе",
      note: "Эмоциональный монохромный семейный портрет с близким расположением и мягким светом.",
    },
    familyInput,
  ),
  photo(
    "svetlyy-semeynyy-portret",
    "Светлый семейный портрет",
    "family",
    "Нежный семейный портрет в светлой одежде на тёплом нейтральном фоне.",
    {
      id: "light",
      title: "В светлых тонах",
      note: "Нежный семейный портрет в светлой одежде на тёплом нейтральном фоне.",
    },
    familyInput,
  ),
  photo(
    "semya-i-pitomets",
    "Семья и питомец",
    "family",
    "Тёплый домашний семейный портрет с собакой на переднем плане.",
    {
      id: "pet",
      title: "С питомцем",
      note: "Тёплый домашний семейный портрет. Собака на переднем плане только если загружено фото питомца или пользователь явно выбрал питомца.",
    },
    familyInput,
  ),
  photo(
    "bolshaya-semya-v-teplyh-ottenkah",
    "Большая семья в тёплых оттенках",
    "family",
    "Сдержанный семейный портрет нескольких поколений в гармоничной нейтральной одежде.",
    {
      id: "generations",
      title: "Несколько поколений",
      note: "Сдержанный семейный портрет нескольких поколений в гармоничной нейтральной одежде. Композиция рассчитана максимум на пять человек.",
    },
    familyInputFive,
  ),
  photo(
    "semeynyy-portret-v-tri-urovnya",
    "Семейный портрет в три уровня",
    "family",
    "Графичный портрет семьи с расположением друг за другом на нейтральном фоне.",
    {
      id: "levels",
      title: "Три уровня",
      note: "Графичный портрет семьи с расположением друг за другом на нейтральном фоне.",
    },
    familyInput,
  ),
  photo(
    "osenniy-semeynyy-portret",
    "Осенний семейный портрет",
    "family",
    "Уютный атмосферный портрет семьи на природе в тёплой осенней одежде.",
    {
      id: "autumn",
      title: "Осенняя прогулка",
      note: "Уютный атмосферный портрет семьи на природе в тёплой осенней одежде.",
    },
    familyInput,
  ),
  photo(
    "semeynyy-siluet-v-profil",
    "Семейный силуэт в профиль",
    "family",
    "Стильный студийный профильный портрет семьи на чёрном фоне.",
    {
      id: "profile",
      title: "Профиль семьи",
      note: "Стильный студийный профильный портрет семьи на чёрном фоне.",
    },
    familyInput,
  ),
  photo(
    "semya-vyglyadyvaet-iz-za-steny",
    "Семья выглядывает из-за стены",
    "family",
    "Игривый студийный семейный кадр, где члены семьи выглядывают из-за светлой вертикальной стены.",
    {
      id: "wall",
      title: "За стеной",
      note: "Игривый студийный семейный кадр, где члены семьи выглядывают из-за светлой вертикальной стены. Больше пяти человек в кадр не умещаем.",
    },
    familyInputFive,
  ),
];

const maleSlugs = new Set([
  "muzhskoy-portret",
  "delovoy-portret",
  "muzhskoy-u-okna",
  "muzhskoy-palto",
  "chernyy-sviter",
  "muzhskoy-vecher",
  "muzhskoy-den",
  "v-mashine",
  "retro-nuar",
  "ostrye-kozyrki",
  "neon",
  "v-bare",
]);

/**
 * Theme per built-in look. Motifs from template-art are the starting point;
 * a few looks follow the title when the motif disagrees (пальто на улице,
 * новогодний лес, зимний подарок). Couple and family looks get a scene
 * theme so «Тематика» is not a copy of the audience filter.
 */
const themeBySlug: Record<string, Theme> = {
  "svet-u-okna": "home",
  "vecher-v-gorode": "city",
  "obraz-s-tsvetami": "flowers",
  "muzhskoy-portret": "home",
  "delovoy-portret": "home",
  "muzhskoy-u-okna": "home",
  "muzhskoy-palto": "city",
  "chernyy-sviter": "home",
  "muzhskoy-vecher": "home",
  "muzhskoy-den": "home",
  "den-rozhdeniya": "holiday",
  "kadr-vdvoem": "home",
  "chb-portret": "home",
  "retro-nuar": "home",
  "v-mashine": "city",
  "parizhskoe-kafe": "city",
  "alyy-atlas": "home",
  "babochki-v-volosah": "flowers",
  "krasnaya-shlyapa": "home",
  "epoha-dzhaza": "home",
  "pod-dozhdem": "city",
  "na-kryshe": "city",
  "zakat-u-morya": "sea",
  "osenniy-park": "park",
  neon: "city",
  "v-bare": "city",
  "moroznyy-zakat": "sea",
  "iney-na-resnitsah": "home",
  "retro-pevitsa": "home",
  "igrushki-v-volosah": "holiday",
  "devushka-s-podarkom": "holiday",
  "semeyny-portret": "home",
  "shest-obrazov": "city",
  "novogodniy-les": "holiday",
  "zhemchug-i-vintazh": "home",
  progulka: "park",
  "ostrye-kozyrki": "city",
  "prazdnichny-vyhod": "holiday",
  "vyhodnye-vdvoem": "city",
  "zolotoy-chas": "park",
  "semeynye-vyhodnye": "home",
  "u-kamina": "holiday",
  "zimniy-podarok": "holiday",
  "krasnyy-sviter": "holiday",
  "teplyy-vecher": "holiday",
  "rozhdestvenskaya-yarmarka": "holiday",
  "semya-v-lesu": "holiday",
  "serebryanyy-vecher": "holiday",
  "pod-pledom": "holiday",
  "zolotye-payetki": "holiday",
  "serebryanyy-blesk": "holiday",
  "uyutnyy-zimniy-portret": "home",
  "zimnyaya-skazka-v-zasnezhennom-lesu": "holiday",
  "zolotaya-osen": "park",
  "uyutnoe-utro-s-kofe": "home",
  "volshebstvo-novogodney-elki": "holiday",
  bubblegum: "home",
  "neonovoe-nastroenie": "city",
  "retro-glamur": "home",
  "semeynoe-rozhdestvo-u-elki": "holiday",
  "semeynyy-portret-v-chernom": "home",
  "minimalizm-v-chernom": "home",
  "cherno-belaya-klassika": "home",
  "svetlyy-semeynyy-portret": "home",
  "semya-i-pitomets": "home",
  "bolshaya-semya-v-teplyh-ottenkah": "home",
  "semeynyy-portret-v-tri-urovnya": "home",
  "osenniy-semeynyy-portret": "park",
  "semeynyy-siluet-v-profil": "home",
  "semya-vyglyadyvaet-iz-za-steny": "home",
};

export const templates: Template[] = catalog.map((template) => {
  const theme = themeBySlug[template.slug];
  const withTheme = theme ? { ...template, theme } : template;
  if (withTheme.audience !== "self") return withTheme;
  return { ...withTheme, gender: maleSlugs.has(template.slug) ? "male" : "female" };
});

export function getTemplate(slug: string): Template | undefined {
  return templates.find((template) => template.slug === slug);
}

export function selectTemplates(
  list: Template[],
  filters: {
    kind?: string;
    audience?: string;
    gender?: string;
    trend?: boolean;
    theme?: string;
  },
): Template[] {
  return list.filter((template) => {
    if (filters.kind === "photo" || filters.kind === "photoshoot") {
      if (template.kind !== filters.kind) return false;
    }
    if (filters.audience === "self" || filters.audience === "couple" || filters.audience === "family") {
      if (template.audience !== filters.audience) return false;
    }
    if (filters.gender === "male" || filters.gender === "female") {
      if (template.gender !== filters.gender) return false;
    }
    if (filters.trend && !template.trend) return false;
    if (isTheme(filters.theme) && themeOf(template) !== filters.theme) return false;
    return true;
  });
}

export function filterTemplates(filters: {
  kind?: string;
  audience?: string;
  gender?: string;
  trend?: boolean;
  theme?: string;
}): Template[] {
  return selectTemplates(templates, filters);
}
