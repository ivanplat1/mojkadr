import Link from "next/link";

export default function NotFound() {
  return (
    <header className="page-header">
      <h1>Такой страницы нет</h1>
      <p className="lede">
        Вернитесь к <Link href="/templates">шаблонам</Link>.
      </p>
    </header>
  );
}
