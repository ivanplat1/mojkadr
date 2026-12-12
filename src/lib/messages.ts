import type { StartDecision } from "./policy";
import { formatTokens } from "./words";

export function startErrorMessage(decision: Extract<StartDecision, { ok: false }>): string {
  switch (decision.reason) {
    case "need_account":
      return "Набор из 6 фото открывается после входа. Один кадр из этого образа можно собрать бесплатно и с водяным знаком.";
    case "trial_used":
      return "Бесплатный пробный кадр с этого подключения уже собран или пробные места на сервис разобраны. Войдите, чтобы продолжить за токены.";
    case "not_enough_tokens":
      return `Нужно ${formatTokens(decision.required ?? 0)}, на балансе ${formatTokens(decision.balance ?? 0)}.`;
  }
}

export function editErrorMessage(reason: "edit_closed" | "edit_limit"): string {
  if (reason === "edit_limit") {
    return "Два бесплатных варианта уже использованы. После входа новый кадр стоит 10 токенов.";
  }
  return "Бесплатные варианты есть только у пробного фото до входа. Дальше новый кадр списывает токены.";
}
