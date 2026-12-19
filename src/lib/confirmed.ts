import { TOKENS } from "./policy";
import { trialAttemptSpent } from "./spend-guards";
import { formatTokens } from "./words";

export const GALLERY_BUTTON_LABEL = "Перейти в галерею";
export const LOOKS_BUTTON_LABEL = "К образам";

type FreePhotoJob = {
  mode: string;
  status: string;
  shots: { ready?: boolean; falRequestId?: string; resultUrl?: string }[];
};

/** Пробный кадр, который реально собирался. Сбой до модели бесплатным фото не считается. */
export function generatedFreePhoto(jobs: readonly FreePhotoJob[]): boolean {
  return jobs.some((job) => trialAttemptSpent(job));
}

export type ConfirmedAction = {
  href: string;
  label: string;
  variant: "primary" | "secondary";
};

export function confirmedPagePath(gift: "0" | "1" | null): string {
  const params = new URLSearchParams({ status: "ok" });
  if (gift === "0" || gift === "1") params.set("gift", gift);
  return `/auth/confirmed?${params.toString()}`;
}

/** Абсолютный адрес страницы после ссылки из письма. Origin тот же, что у письма. */
export function confirmedRedirectUrl(
  origin: string,
  status: "ok" | "bad" | "taken",
  gift: "0" | "1" | null,
): string {
  const url = new URL("/auth/confirmed", origin);
  url.search = "";
  url.searchParams.set("status", status);
  if (gift) url.searchParams.set("gift", gift);
  return url.toString();
}

export function confirmedScreen(input: {
  status?: string;
  gift?: string | null;
  freePhoto: boolean;
}): { title: string; text: string; actions: ConfirmedAction[] } {
  const status = input.status === "ok" || input.status === "taken" ? input.status : "bad";
  const freePhoto = status === "ok" && input.freePhoto;
  const looks: ConfirmedAction = {
    href: "/templates",
    label: LOOKS_BUTTON_LABEL,
    variant: freePhoto || status !== "ok" ? "secondary" : "primary",
  };

  const title =
    status === "ok" ? "Почта подтверждена" : status === "taken" ? "Эта почта уже занята" : "Ссылка не подошла";
  const text =
    status === "ok"
      ? input.gift === "1"
        ? freePhoto
          ? `Аккаунт создан. Начислили ${formatTokens(TOKENS.welcome)} — это одно фото. Пробный кадр остаётся в галерее.`
          : `Аккаунт создан. Начислили ${formatTokens(TOKENS.welcome)} — это одно фото.`
        : input.gift === "0"
          ? freePhoto
            ? "Аккаунт создан. Бесплатные кадры на сегодня закончились. Пробный кадр остаётся в галерее."
            : "Аккаунт создан. Бесплатные кадры на сегодня закончились."
          : freePhoto
            ? "Почта уже подтверждена. Можно переходить в галерею."
            : "Почта уже подтверждена."
      : status === "taken"
        ? "Такой ящик уже зарегистрирован. Войдите с паролем, который задавали при регистрации."
        : "Ссылка не подошла или устарела. Вернитесь ко входу и введите код из письма либо отправьте письмо ещё раз.";

  const actions: ConfirmedAction[] = [];
  if (status === "ok" && freePhoto) {
    actions.push({ href: "/gallery", label: GALLERY_BUTTON_LABEL, variant: "primary" });
  } else if (status !== "ok") {
    actions.push({
      href: "/login",
      label: status === "taken" ? "Войти" : "Вернуться ко входу",
      variant: "primary",
    });
  }
  actions.push(looks);
  return { title, text, actions };
}
