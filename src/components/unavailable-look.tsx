import Link from "next/link";

import { HIDDEN_LOOK_MESSAGE } from "@/lib/messages";

export function UnavailableLook() {
  return (
    <div className="container" style={{ padding: "56px 0" }}>
      <div className="empty-state">
        <p className="page-eyebrow">Образ недоступен</p>
        <h1 className="page-title">{HIDDEN_LOOK_MESSAGE}</h1>
        <p>Его нет в каталоге. Можно выбрать другой готовый образ.</p>
        <div className="action-bar" style={{ justifyContent: "center", marginBottom: 0 }}>
          <Link className="btn btn-rose" href="/templates">
            Перейти к образам
          </Link>
          <Link className="btn btn-outline" href="/">
            На главную
          </Link>
        </div>
      </div>
    </div>
  );
}
