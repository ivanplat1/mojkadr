import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container" style={{ padding: "56px 0" }}>
      <div className="empty-state">
        <p className="page-eyebrow">Ошибка 404</p>
        <h2>Такой страницы нет</h2>
        <p>Возможно, ссылка устарела или результат был удалён из галереи.</p>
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
