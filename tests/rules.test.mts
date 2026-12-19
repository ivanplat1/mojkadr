import assert from "node:assert/strict";
import { test } from "node:test";

import { peopleCountMessage, safeNextPath, validEmail, validPassword, validateUpload } from "../src/lib/input.ts";
import { canAccessJob } from "../src/lib/ownership.ts";
import { hashPassword, hashSessionId, verifyPassword } from "../src/lib/password.ts";
import { PACKS, rubForTokens } from "../src/lib/pricing.ts";
import {
  PHOTOSHOOT_SHOTS_MAX,
  PHOTOSHOOT_SHOTS_MIN,
  SHOTS_IN_SET,
  TOKENS,
  attachSessionJobs,
  decideEdit,
  decideStart,
  parseBuyerShotCount,
  parseChosenShot,
  photoshootShotList,
  photoshootTokenCost,
  photoshootUsesSeries,
  TRIAL_REUSE_CHECK_DISABLED,
} from "../src/lib/policy.ts";
import { filterTemplates, templates } from "../src/lib/templates.ts";

const guest = { isAuthenticated: false, tokens: 0, trialUsed: false };

test("гость получает одно пробное фото с водяным знаком", () => {
  const decision = decideStart("single", guest);
  assert.equal(decision.ok, true);
  if (decision.ok) {
    assert.equal(decision.mode, "trial_photo");
    assert.equal(decision.tokensToCharge, 0);
    assert.equal(decision.watermark, true);
    assert.equal(decision.shotCount, 1);
  }
});

test("когда дневной лимит закрыт, новый пробный кадр не выдаётся", () => {
  const decision = decideStart("single", { ...guest, freeFramesClosed: true });
  if (TRIAL_REUSE_CHECK_DISABLED) {
    assert.equal(decision.ok, true);
    return;
  }
  assert.equal(decision.ok, false);
  if (!decision.ok) assert.equal(decision.reason, "free_frames_closed");
});

test("второе пробное фото в той же сессии не выдаётся", () => {
  const decision = decideStart("single", { ...guest, trialUsed: true });
  if (TRIAL_REUSE_CHECK_DISABLED) {
    assert.equal(decision.ok, true);
    if (decision.ok) {
      assert.equal(decision.mode, "trial_photo");
      assert.equal(decision.tokensToCharge, 0);
      assert.equal(decision.watermark, true);
      assert.equal(decision.shotCount, 1);
    }
    return;
  }
  assert.equal(decision.ok, false);
  if (!decision.ok) assert.equal(decision.reason, "trial_used");
});

test("набор гостю не отдаётся", () => {
  const decision = decideStart("photoshoot", guest);
  assert.equal(decision.ok, false);
  if (!decision.ok) assert.equal(decision.reason, "need_account");
});

test("приветственных токенов не хватает на набор", () => {
  assert.ok(TOKENS.welcome < TOKENS.photoshoot);
  const decision = decideStart("photoshoot", {
    isAuthenticated: true,
    tokens: TOKENS.welcome,
    trialUsed: true,
  });
  assert.equal(decision.ok, false);
  if (!decision.ok) {
    assert.equal(decision.reason, "not_enough_tokens");
    assert.equal(decision.required, 60);
    assert.equal(decision.balance, TOKENS.welcome);
  }
});

test("покупатель выбирает от 3 до 10 кадров, по умолчанию шесть", () => {
  assert.equal(photoshootTokenCost(SHOTS_IN_SET), TOKENS.photoshoot);
  assert.equal(photoshootTokenCost(SHOTS_IN_SET, true), TOKENS.photoshootPro);
  assert.equal(parseBuyerShotCount(null), SHOTS_IN_SET);
  assert.equal(parseBuyerShotCount(""), SHOTS_IN_SET);
  assert.equal(parseBuyerShotCount("3"), PHOTOSHOOT_SHOTS_MIN);
  assert.equal(parseBuyerShotCount("10"), PHOTOSHOOT_SHOTS_MAX);
  assert.equal(parseBuyerShotCount("2"), null);
  assert.equal(parseBuyerShotCount("11"), null);
  assert.equal(parseBuyerShotCount("6 кадров"), null);

  const three = decideStart("photoshoot", { isAuthenticated: true, tokens: 30, trialUsed: true }, false, 3);
  assert.equal(three.ok, true);
  if (three.ok) {
    assert.equal(three.shotCount, 3);
    assert.equal(three.tokensToCharge, 30);
    assert.equal(three.watermark, false);
  }
  const ten = decideStart("photoshoot", { isAuthenticated: true, tokens: 200, trialUsed: true }, true, 10);
  assert.equal(ten.ok, true);
  if (ten.ok) {
    assert.equal(ten.shotCount, 10);
    assert.equal(ten.tokensToCharge, 200);
  }
  const short = decideStart("photoshoot", { isAuthenticated: true, tokens: TOKENS.welcome, trialUsed: true }, false, 3);
  assert.equal(short.ok, false);
  if (!short.ok) {
    assert.equal(short.reason, "not_enough_tokens");
    assert.equal(short.required, 30);
  }
  const low = decideStart("photoshoot", { isAuthenticated: true, tokens: 200, trialUsed: true }, false, 2);
  assert.equal(low.ok, false);
  if (!low.ok) assert.equal(low.reason, "shot_count");

  const shots = [
    { id: "a", title: "Один" },
    { id: "b", title: "Два" },
    { id: "c", title: "Три" },
  ];
  assert.deepEqual(
    photoshootShotList(shots, 3).map((shot) => shot.title),
    ["Один", "Два", "Три"],
  );
  const extra = photoshootShotList(shots, 4);
  assert.equal(extra[3]?.id, "a");
  assert.equal(extra[3]?.title, "Один · 4");
  assert.equal(photoshootShotList(shots, 2).length, 0);
  assert.equal(photoshootShotList([], 6).length, 0);
});

test("набор списывает 60 токенов и шесть кадров без знака", () => {
  const decision = decideStart("photoshoot", {
    isAuthenticated: true,
    tokens: 60,
    trialUsed: false,
  });
  assert.equal(decision.ok, true);
  if (decision.ok) {
    assert.equal(decision.mode, "paid_photoshoot");
    assert.equal(decision.tokensToCharge, 60);
    assert.equal(decision.watermark, false);
    assert.equal(decision.shotCount, SHOTS_IN_SET);
  }
});

test("Pro-качество списывает вдвое больше и не отдаётся гостю", () => {
  const photo = decideStart("single", { isAuthenticated: true, tokens: 20, trialUsed: true }, true);
  assert.equal(photo.ok, true);
  if (photo.ok) assert.equal(photo.tokensToCharge, TOKENS.photoPro);
  const set = decideStart("photoshoot", { isAuthenticated: true, tokens: 120, trialUsed: true }, true);
  assert.equal(set.ok, true);
  if (set.ok) assert.equal(set.tokensToCharge, TOKENS.photoshootPro);
  const poor = decideStart("single", { isAuthenticated: true, tokens: TOKENS.photo, trialUsed: true }, true);
  assert.equal(poor.ok, false);
  if (!poor.ok) assert.equal(poor.required, TOKENS.photoPro);
  const guestPro = decideStart("single", guest, true);
  assert.equal(guestPro.ok, false);
  if (!guestPro.ok) assert.equal(guestPro.reason, "need_account");
});

test("из фотосессии можно собрать один выбранный кадр по цене одного фото", () => {
  assert.equal(photoshootUsesSeries("photoshoot", "set"), true);
  assert.equal(photoshootUsesSeries("photoshoot", ""), true);
  assert.equal(photoshootUsesSeries("photoshoot", "trial"), false);
  assert.equal(photoshootUsesSeries("photoshoot", "photo"), false);
  assert.equal(photoshootUsesSeries("photo", "photo"), false);

  const shots = [
    { id: "window", title: "У окна" },
    { id: "street", title: "На улице" },
  ];
  assert.equal(parseChosenShot(null, shots)?.id, "window");
  assert.equal(parseChosenShot("", shots)?.id, "window");
  assert.equal(parseChosenShot("street", shots)?.id, "street");
  assert.equal(parseChosenShot("missing", shots), null);
  assert.equal(parseChosenShot("street", []), null);

  const one = decideStart("single", { isAuthenticated: true, tokens: TOKENS.photo, trialUsed: true });
  assert.equal(one.ok, true);
  if (one.ok) {
    assert.equal(one.mode, "paid_photo");
    assert.equal(one.tokensToCharge, TOKENS.photo);
    assert.equal(one.shotCount, 1);
    assert.equal(one.watermark, false);
  }
  const series = decideStart("photoshoot", { isAuthenticated: true, tokens: TOKENS.photo, trialUsed: true }, false, 3);
  assert.equal(series.ok, false);
  if (!series.ok) {
    assert.equal(series.reason, "not_enough_tokens");
    assert.equal(series.required, 30);
  }
});

test("после входа одиночное фото платное", () => {
  const decision = decideStart("single", {
    isAuthenticated: true,
    tokens: 10,
    trialUsed: false,
  });
  assert.equal(decision.ok, true);
  if (decision.ok) {
    assert.equal(decision.mode, "paid_photo");
    assert.equal(decision.tokensToCharge, 10);
    assert.equal(decision.watermark, false);
  }
});

test("у пробного фото два бесплатных варианта, потом дверь закрывается", () => {
  assert.deepEqual(decideEdit({ mode: "trial_photo", watermark: true, editsUsed: 0 }), { ok: true });
  assert.deepEqual(decideEdit({ mode: "trial_photo", watermark: true, editsUsed: 1 }), { ok: true });
  assert.equal(decideEdit({ mode: "trial_photo", watermark: true, editsUsed: 2 }).ok, false);
  assert.equal(decideEdit({ mode: "trial_photo", watermark: false, editsUsed: 0 }).ok, false);
  assert.equal(decideEdit({ mode: "paid_photo", watermark: false, editsUsed: 0 }).ok, false);
});

test("чистое пробное фото открывается один раз на аккаунт", () => {
  const jobs = [
    { sessionId: "old", userId: "user", mode: "trial_photo" as const, watermark: false },
    { sessionId: "new", userId: null, mode: "trial_photo" as const, watermark: true },
    { sessionId: "other", userId: "stranger", mode: "paid_photo" as const, watermark: false },
  ];
  const attached = attachSessionJobs(jobs, "new", "user", true);
  assert.equal(attached[0]?.watermark, false);
  assert.equal(attached[1]?.watermark, !TRIAL_REUSE_CHECK_DISABLED);
  assert.equal(attached[1]?.userId, "user");
  assert.equal(attached[2]?.userId, "stranger");

  const repeat = attachSessionJobs(
    [
      { sessionId: "new", userId: null, mode: "trial_photo" as const, watermark: true },
      { sessionId: "new", userId: null, mode: "trial_photo" as const, watermark: true },
    ],
    "new",
    "user",
    true,
  );
  assert.equal(repeat[0]?.watermark, !TRIAL_REUSE_CHECK_DISABLED);
  assert.equal(repeat[1]?.watermark, !TRIAL_REUSE_CHECK_DISABLED);
});

test("первый вход снимает водяной знак только с пробника этой сессии", () => {
  const jobs = [
    { sessionId: "new", userId: null, mode: "trial_photo" as const, watermark: true },
    { sessionId: "new", userId: null, mode: "paid_photo" as const, watermark: false },
  ];
  const attached = attachSessionJobs(jobs, "new", "user", false);
  assert.equal(attached[0]?.watermark, false);
  assert.equal(attached[0]?.userId, "user");
  assert.equal(attached[1]?.userId, "user");
});

test("каталог держит только фото и наборы нужного размера", () => {
  assert.ok(templates.length > 0);
  const slugs = new Set<string>();
  for (const template of templates) {
    assert.equal(slugs.has(template.slug), false);
    slugs.add(template.slug);
    if (template.kind === "photo") assert.equal(template.shots.length, 1);
    if (template.kind === "photoshoot") {
      assert.ok(template.shots.length >= PHOTOSHOOT_SHOTS_MIN);
      assert.ok(template.shots.length <= PHOTOSHOOT_SHOTS_MAX);
    }
    if (template.audience === "self") assert.deepEqual([template.input.min, template.input.max], [1, 1]);
    if (template.audience === "couple") assert.deepEqual([template.input.min, template.input.max], [2, 2]);
    if (template.audience === "family") {
      assert.ok(template.input.min >= 2);
      assert.ok(template.input.max <= 15);
      assert.ok(template.input.min <= template.input.max);
      if (template.slug === "vsya-semya-v-sbore") {
        assert.deepEqual([template.input.min, template.input.max], [2, 15]);
      } else if (template.slug === "semya-v-ochkah") {
        assert.deepEqual([template.input.min, template.input.max], [4, 4]);
      } else {
        assert.equal(template.input.max, 5);
      }
    }
    if (template.audience === "self") {
      assert.ok(template.gender === "male" || template.gender === "female");
    } else {
      assert.equal(template.gender, undefined);
    }
    assert.ok(template.theme);
    const title = `${template.title} ${template.summary}`.toLowerCase();
    assert.equal(title.includes("резюме"), false);
    assert.equal(title.includes("linkedin"), false);
  }
  const men = filterTemplates({ gender: "male" });
  assert.ok(men.length > 0);
  assert.ok(men.every((template) => template.gender === "male"));
  assert.ok(men.some((template) => template.slug === "muzhskoy-den"));
  assert.equal(men.some((template) => template.slug === "svet-u-okna"), false);
  const women = filterTemplates({ gender: "female" });
  assert.ok(women.every((template) => template.gender === "female"));
  assert.equal(
    women.some((template) => template.audience === "couple" || template.audience === "family"),
    false,
  );
});

test("цены двух стартовых тарифов сходятся с расчётом", () => {
  assert.equal(PACKS.length, 2);
  const byId = Object.fromEntries(PACKS.map((pack) => [pack.id, pack]));
  assert.equal(byId.start.priceRub, 499);
  assert.equal(byId.start.tokens, 200);
  assert.equal(rubForTokens(byId.start.priceRub, byId.start.tokens, TOKENS.photo), 24.95);
  assert.equal(rubForTokens(byId.start.priceRub, byId.start.tokens, TOKENS.photoshoot), 149.7);
  assert.equal(byId.max.priceRub, 990);
  assert.equal(byId.max.tokens, 500);
  assert.equal(rubForTokens(byId.max.priceRub, byId.max.tokens, TOKENS.photo), 19.8);
  assert.equal(rubForTokens(byId.max.priceRub, byId.max.tokens, TOKENS.photoshoot), 118.8);
});

test("загрузка принимает форматы из сценария и требует согласие", () => {
  const file = { name: "face.heic", type: "", size: 1000 };
  assert.equal(validateUpload([file], { min: 1, max: 1 }, false), "Нужно подтвердить согласие изображённых на фотографии лиц на обработку изображения.");
  assert.equal(validateUpload([file], { min: 1, max: 1 }, true), null);
  assert.equal(validateUpload([{ name: "note.txt", type: "text/plain", size: 10 }], { min: 1, max: 1 }, true)?.includes("JPG"), true);
  const faces = Array.from({ length: 6 }, (_, index) => ({ name: `face-${index}.jpg`, type: "image/jpeg", size: 1000 }));
  assert.equal(
    validateUpload(faces, { min: 2, max: 5 }, true),
    "Этот образ допускает не больше 5 человек. Выберите от 2 до 5 фото.",
  );
  assert.equal(validateUpload(faces.slice(0, 5), { min: 2, max: 5 }, true), null);
  assert.equal(
    validateUpload(faces.slice(0, 5), { min: 2, max: 4 }, true),
    "Этот образ допускает не больше 4 человека. Выберите от 2 до 4 фото.",
  );
  assert.equal(validEmail("a@b.c"), true);
  assert.equal(validEmail("нет"), false);
});

test("лимит людей принадлежит образу и останавливает лишние фото до генерации", () => {
  const faces = Array.from({ length: 16 }, (_, index) => ({
    name: `face-${index}.jpg`,
    type: "image/jpeg",
    size: 1000,
  }));
  const wholeFamily = templates.find((item) => item.slug === "vsya-semya-v-sbore");
  const warm = templates.find((item) => item.slug === "teplyy-semeynyy-portret");
  const glasses = templates.find((item) => item.slug === "semya-v-ochkah");
  assert.ok(wholeFamily && warm && glasses);
  assert.deepEqual([wholeFamily.input.min, wholeFamily.input.max], [2, 15]);
  assert.deepEqual([warm.input.min, warm.input.max], [2, 5]);
  assert.deepEqual([glasses.input.min, glasses.input.max], [4, 4]);
  assert.equal(validateUpload(faces.slice(0, 15), wholeFamily.input, true), null);
  assert.equal(
    validateUpload(faces.slice(0, 16), wholeFamily.input, true),
    "Этот образ допускает не больше 15 человек. Выберите от 2 до 15 фото.",
  );
  assert.equal(validateUpload(faces.slice(0, 5), warm.input, true), null);
  assert.equal(
    validateUpload(faces.slice(0, 6), warm.input, true),
    "Этот образ допускает не больше 5 человек. Выберите от 2 до 5 фото.",
  );
  assert.equal(validateUpload(faces.slice(0, 4), glasses.input, true), null);
  assert.equal(
    validateUpload(faces.slice(0, 3), glasses.input, true),
    "Этот образ рассчитан ровно на 4 человека. Выберите 4 фото.",
  );
  assert.equal(
    validateUpload(faces.slice(0, 5), glasses.input, true),
    "Этот образ рассчитан ровно на 4 человека. Выберите 4 фото.",
  );
  assert.equal(peopleCountMessage(16, wholeFamily.input)?.includes("15"), true);
});

test("чужой результат не виден, обратный редирект не принимается", () => {
  assert.equal(canAccessJob({ sessionId: "a", userId: null }, { sid: "a", userId: null }), true);
  assert.equal(canAccessJob({ sessionId: "a", userId: "u" }, { sid: "b", userId: "u" }), true);
  assert.equal(canAccessJob({ sessionId: "a", userId: "u" }, { sid: "b", userId: "x" }), false);
  assert.equal(canAccessJob({ sessionId: "a", userId: "u" }, { sid: "a", userId: "x" }), false);
  assert.equal(canAccessJob({ sessionId: "a", userId: "u" }, { sid: "a", userId: null }), false);
  assert.equal(safeNextPath("https://evil.test"), "/gallery");
  assert.equal(safeNextPath("//evil.test"), "/gallery");
  assert.equal(safeNextPath("/\\evil.test"), "/gallery");
  assert.equal(safeNextPath("///evil.test"), "/gallery");
  assert.equal(safeNextPath("/api/auth/logout"), "/gallery");
  assert.equal(safeNextPath("/g/1"), "/g/1");
  assert.equal(safeNextPath("/create/cafe-morning"), "/create/cafe-morning");
});

test("при смене аккаунта чужие работы из прошлой сессии не переназначаются", () => {
  const jobs = [
    { sessionId: "shared", userId: "alice", mode: "paid_photo" as const, watermark: false },
    { sessionId: "shared", userId: "alice", mode: "trial_photo" as const, watermark: false },
    { sessionId: "shared", userId: null, mode: "trial_photo" as const, watermark: true },
  ];
  const attached = attachSessionJobs(jobs, "shared", "bob", false);
  assert.equal(attached[0]?.userId, "alice");
  assert.equal(attached[1]?.userId, "alice");
  assert.equal(attached[2]?.userId, "bob");
  assert.equal(attached[2]?.watermark, false);
});

test("пароли и идентификаторы сессий хэшируются строго", () => {
  assert.equal(validPassword("1234567"), false);
  assert.equal(validPassword("12345678"), true);
  const hash1 = hashPassword("super-secret-pass");
  const hash2 = hashPassword("super-secret-pass");
  assert.notEqual(hash1, hash2);
  assert.equal(verifyPassword("super-secret-pass", hash1), true);
  assert.equal(verifyPassword("wrong-pass", hash1), false);
  assert.equal(verifyPassword("super-secret-pass", undefined), false);
  assert.equal(verifyPassword("super-secret-pass", "plain:abc"), false);

  const sidHash = hashSessionId("raw-session-token");
  assert.equal(sidHash.length, 64);
  assert.notEqual(sidHash, "raw-session-token");
  assert.equal(sidHash, hashSessionId("raw-session-token"));
});
