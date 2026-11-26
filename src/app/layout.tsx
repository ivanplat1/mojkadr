import type { Metadata } from "next";

import { SiteHeader } from "@/components/site-header";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "ИИ-фото — кадр или фотосессия по своему снимку",
    template: "%s — ИИ-фото",
  },
  description:
    "Одно фото или набор из шести кадров по вашему снимку. Первое фото собирается до регистрации и остаётся доступным для скачивания.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body>
        <div className="ribbon">
          <p className="shell">
            Прототип. Нейросеть не подключена: кнопки проходят сценарий продукта, а на выходе макет. Пиксели фото
            не сохраняются.
          </p>
        </div>
        <SiteHeader />
        <main className="shell">{children}</main>
        <footer className="footer shell">
          <p>
            Имя продукта не выбрано, в интерфейсе пока стоит подпись «ИИ-фото». Запуск задуман для России. Это не
            копия Facee: чужие тексты, шаблоны и картинки сюда не переносились.
          </p>
        </footer>
      </body>
    </html>
  );
}
