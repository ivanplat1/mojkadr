import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Фото и конфиденциальность" };

export default function PrivacyPage() {
  return (
    <div className="container-narrow" style={{ paddingBottom: 56 }}>
      <header className="page-hero">
        <nav className="breadcrumbs" aria-label="Хлебные крошки">
          <Link href="/">Главная</Link>
          <span>/</span>
          <span>Фото и данные</span>
        </nav>
        <p className="page-eyebrow">Конфиденциальность</p>
        <h1 className="page-title">Как мы обращаемся с вашими фото</h1>
        <p className="page-lede">
          Понятные правила хранения, обработки и удаления снимков в сервисе МойКадр.
        </p>
      </header>

      <section className="prose-card">
        <h2>Ваши исходные снимки</h2>
        <p>
          Загруженные фотографии в форматах JPG, PNG, WEBP и HEIC (до 8 МБ) используются исключительно для создания
          выбранного вами образа или фотосессии. Мы не передаём снимки третьим лицам и не используем фотографии
          пользователей для обучения нейросетей.
        </p>
        <p>
          Доступ к результатам есть только у вашего аккаунта. Любой готовый кадр или серию можно полностью удалить
          прямо со страницы результата в один клик.
        </p>
      </section>

      <section className="prose-card">
        <h2>Согласие и безопасность аккаунта</h2>
        <p>
          Загружая парные или семейные снимки, вы подтверждаете согласие всех людей на фото на обработку изображения.
          Отдельные детские образы в сервисе не создаются.
        </p>
        <p>
          Аккаунт защищён паролем с надёжным хэшированием <code>scrypt</code> — сам пароль нигде не хранится в
          открытом виде. Баланс токенов и личная галерея привязаны к вашей защищённой сессии.
        </p>
      </section>
    </div>
  );
}
