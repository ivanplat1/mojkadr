import Link from "next/link";

import { BrandMark, BrandWordmark } from "./header-nav";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Link className="site-logo" href="/">
              <BrandMark />
              <BrandWordmark />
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
                <Link href="/templates?kind=photoshoot">Фотосессия от 3 фото (от 30 токенов)</Link>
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
              <li>
                <Link href="/templates?gender=male">Мужские</Link>
              </li>
              <li>
                <Link href="/templates?gender=female">Женские</Link>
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
                <Link href="/login">Регистрация и вход</Link>
              </li>
            </ul>
          </div>

          <div className="footer-col">
            <h3>Информация</h3>
            <ul className="footer-links">
              <li>
                <Link href="/offer">Оферта</Link>
              </li>
              <li>
                <Link href="/legal/consent">Согласие на обработку</Link>
              </li>
              <li>
                <Link href="/legal/cross-border">Передача фото за рубеж</Link>
              </li>
              <li>
                <Link href="/privacy">Как обращаемся с фото</Link>
              </li>
              <li>
                <Link href="/pricing">Тарифы и оплата</Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© МойКадр · Сервис ИИ-фото и нейрофотосессий</span>
          <span>Личные, парные и семейные образы по вашему снимку</span>
        </div>
      </div>
    </footer>
  );
}
