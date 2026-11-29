import Link from "next/link";

import { BrandMark } from "./header-nav";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Link className="site-logo" href="/">
              <BrandMark />
              <span className="site-logo-text">МойКадр</span>
            </Link>
            <p className="footer-brand-desc">
              Нейрофотосессии и ИИ-фото по вашему снимку без студии и фотографа. Готовые личные, парные и семейные
              образы для России.
            </p>
          </div>

          <div className="footer-col">
            <h3>Каталог</h3>
            <ul className="footer-links">
              <li>
                <Link href="/templates">Все готовые образы</Link>
              </li>
              <li>
                <Link href="/templates?kind=photo">Одно фото (10 токенов)</Link>
              </li>
              <li>
                <Link href="/templates?kind=photoshoot">Фотосессия 6 кадров (60 токенов)</Link>
              </li>
              <li>
                <Link href="/templates?audience=self">Для себя</Link>
              </li>
              <li>
                <Link href="/templates?audience=couple">Парные образы</Link>
              </li>
              <li>
                <Link href="/templates?audience=family">Семейные образы</Link>
              </li>
            </ul>
          </div>

          <div className="footer-col">
            <h3>Сервис</h3>
            <ul className="footer-links">
              <li>
                <Link href="/#how-it-works">Как это работает</Link>
              </li>
              <li>
                <Link href="/gallery">Моя галерея</Link>
              </li>
              <li>
                <Link href="/pricing">Тарифы и токены</Link>
              </li>
              <li>
                <Link href="/#faq">Частые вопросы</Link>
              </li>
              <li>
                <Link href="/login">Вход по почте</Link>
              </li>
            </ul>
          </div>

          <div className="footer-col">
            <h3>Данные и границы</h3>
            <ul className="footer-links">
              <li>
                <Link href="/privacy">Как обращаемся с фото</Link>
              </li>
              <li>
                <Link href="/pricing">Статус оплаты и макета</Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <span>МойКадр · рабочий каркас сервиса нейрофотосессий</span>
          <span>Режим макета: нейросеть не подключена, пиксели исходников не сохраняются</span>
        </div>
      </div>
    </footer>
  );
}
