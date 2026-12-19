import { photoshootRangeMessage, type JobMode, type StartDecision } from "./policy";
import { formatTokens } from "./words";

export function resultLede(input: {
  status: "ready" | "queued" | "failed";
  error?: string;
  mode: JobMode;
  tokensCharged: number;
  loggedIn: boolean;
  watermark: boolean;
}): string {
  if (input.status === "queued") return "Кадр собирается. Страницу можно не закрывать.";
  if (input.status === "failed") return input.error ?? "Кадр не собрался.";
  if (input.mode === "paid_photoshoot") return `Фотосессия готова. Списано ${formatTokens(input.tokensCharged)}.`;
  if (input.mode === "paid_photo") return `Кадр готов. Списано ${formatTokens(input.tokensCharged)}.`;
  if (input.loggedIn && !input.watermark) return "Пробный кадр готов. Водяной знак снят, фото можно скачать.";
  if (input.loggedIn) return "Пробный кадр готов.";
  return "Пробный кадр готов. Вы можете пересобрать вариант или войти, чтобы скачать фото без водяного знака.";
}

export const FREE_FRAMES_GONE_MESSAGE = "Бесплатные кадры на сегодня закончились.";

export const HIDDEN_LOOK_MESSAGE = "Этот образ сейчас недоступен.";

export function startErrorMessage(decision: Extract<StartDecision, { ok: false }>): string {
  switch (decision.reason) {
    case "need_account":
      return "Фотосессия открывается после входа. Один кадр из этого образа можно собрать бесплатно и с водяным знаком.";
    case "shot_count":
      return photoshootRangeMessage();
    case "trial_used":
      return "Бесплатное фото с этого подключения уже собрано. Войдите, чтобы продолжить за токены.";
    case "free_frames_closed":
      return FREE_FRAMES_GONE_MESSAGE;
    case "not_enough_tokens":
      return `Нужно ${formatTokens(decision.required ?? 0)}, на балансе ${formatTokens(decision.balance ?? 0)}.`;
  }
}

/** Family looks can include a child. The user marks that on the form; the service does not inspect the photo. */
export function familyModelHold(audience: "self" | "couple" | "family", childPhotoConfirmed = false): string | null {
  if (audience !== "family" || childPhotoConfirmed) return null;
  return "Подтвердите согласие изображённых лиц на обработку фотографии. При наличии несовершеннолетнего это подтверждается той же отметкой.";
}

export function editErrorMessage(reason: "edit_closed" | "edit_limit"): string {
  if (reason === "edit_limit") {
    return "Два бесплатных варианта уже использованы. После входа новый кадр стоит 10 токенов.";
  }
  return "Бесплатные варианты есть только у пробного фото до входа. Дальше новый кадр списывает токены.";
}
