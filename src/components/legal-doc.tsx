import type { ReactNode } from "react";
import Link from "next/link";

import { LEGAL_UPDATED, operatorReady, readOperator } from "@/lib/operator";

export function LegalDoc({
  eyebrow,
  title,
  lede,
  children,
}: {
  eyebrow: string;
  title: string;
  lede: string;
  children: ReactNode;
}) {
  const operator = readOperator();
  const ready = operatorReady(operator);

  return (
    <div className="container-narrow" style={{ paddingBottom: 56 }}>
      <header className="page-hero">
        <nav className="breadcrumbs" aria-label="Хлебные крошки">
          <Link href="/">Главная</Link>
          <span>/</span>
          <span>{eyebrow}</span>
        </nav>
        <p className="page-eyebrow">Редакция от {LEGAL_UPDATED}</p>
        <h1 className="page-title">{title}</h1>
        <p className="page-lede">{lede}</p>
      </header>

      <section className="prose-card">
        <h2>Кто оказывает сервис</h2>
        {ready ? (
          <p>
            Оператор персональных данных и сторона оферты: {operator.name}, ИНН {operator.inn}, адрес:{" "}
            {operator.address}. Почта для обращений и отзыва согласия:{" "}
            <a href={`mailto:${operator.email}`}>{operator.email}</a>. Сервис работает под именем «МойКадр».
          </p>
        ) : (
          <p>
            Сервис работает под именем «МойКадр». Наименование, ИНН, адрес и почта оператора публикуются в этом блоке
            до начала платной генерации. Пока реквизиты не заполнены, приём оплаты не подключается.
          </p>
        )}
        <p>
          Связанные документы: <Link href="/offer">оферта</Link>, <Link href="/legal/consent">согласие на обработку</Link>,{" "}
          <Link href="/legal/cross-border">согласие на трансграничную передачу</Link>,{" "}
          <Link href="/privacy">как обращаемся с фото</Link>.
        </p>
      </section>
      {children}
    </div>
  );
}
