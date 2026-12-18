import assert from "node:assert/strict";
import test from "node:test";

import {
  GALLERY_BUTTON_LABEL,
  LOOKS_BUTTON_LABEL,
  confirmedPagePath,
  confirmedScreen,
  generatedFreePhoto,
} from "../src/lib/confirmed.ts";
import { TOKENS } from "../src/lib/policy.ts";
import { formatTokens } from "../src/lib/words.ts";

const readyTrial = {
  mode: "trial_photo",
  status: "ready",
  shots: [{ ready: true }],
};

test("кнопка галереи есть только после собранного бесплатного фото", () => {
  const withPhoto = confirmedScreen({ status: "ok", gift: "1", freePhoto: true });
  assert.equal(
    withPhoto.actions.some((action) => action.href === "/gallery" && action.label === GALLERY_BUTTON_LABEL),
    true,
  );
  assert.equal(withPhoto.text, `Аккаунт создан. Начислили ${formatTokens(TOKENS.welcome)} — это одно фото. Пробный кадр остаётся в галерее.`);

  const withoutPhoto = confirmedScreen({ status: "ok", gift: "1", freePhoto: false });
  assert.equal(withoutPhoto.actions.some((action) => action.href === "/gallery"), false);
  assert.doesNotMatch(withoutPhoto.text, /галере/);
  assert.match(withoutPhoto.text, /Аккаунт создан/);

  const replay = confirmedScreen({ status: "ok", freePhoto: false });
  assert.equal(replay.actions.some((action) => action.href === "/gallery"), false);
  assert.equal(replay.text, "Почта уже подтверждена.");

  const closed = confirmedScreen({ status: "ok", gift: "0", freePhoto: false });
  assert.equal(closed.actions.some((action) => action.href === "/gallery"), false);
  assert.equal(closed.text, "Аккаунт создан. Бесплатные кадры на сегодня закончились.");
});

test("кнопка «К образам» есть всегда и ведёт в каталог", () => {
  for (const status of ["ok", "taken", "bad", "other"]) {
    for (const freePhoto of [true, false]) {
      const screen = confirmedScreen({ status, gift: "1", freePhoto });
      const looks = screen.actions.filter((action) => action.label === LOOKS_BUTTON_LABEL);
      assert.equal(looks.length, 1);
      assert.equal(looks[0]?.href, "/templates");
      assert.equal(looks[0]?.label, "К образам");
    }
  }
  const taken = confirmedScreen({ status: "taken", freePhoto: true });
  assert.equal(taken.actions.some((action) => action.href === "/gallery"), false);
  assert.equal(taken.actions[0]?.label, "Войти");
});

test("код из письма открывает ту же страницу, а не галерею", () => {
  assert.equal(confirmedPagePath("1"), "/auth/confirmed?status=ok&gift=1");
  assert.equal(confirmedPagePath("0"), "/auth/confirmed?status=ok&gift=0");
  assert.equal(confirmedPagePath(null), "/auth/confirmed?status=ok");
  assert.equal(confirmedPagePath("1").includes("/gallery"), false);
});

test("бесплатным фото считается только собранный пробный кадр", () => {
  assert.equal(generatedFreePhoto([]), false);
  assert.equal(
    generatedFreePhoto([{ mode: "paid_photo", status: "ready", shots: [{ ready: true }] }]),
    false,
  );
  assert.equal(generatedFreePhoto([{ mode: "trial_photo", status: "failed", shots: [{}] }]), false);
  assert.equal(generatedFreePhoto([readyTrial]), true);
  assert.equal(generatedFreePhoto([{ mode: "trial_photo", status: "queued", shots: [{}] }]), true);
  assert.equal(
    generatedFreePhoto([
      { mode: "paid_photoshoot", status: "ready", shots: [{ ready: true }] },
      readyTrial,
    ]),
    true,
  );
});
