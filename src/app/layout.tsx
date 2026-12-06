import type { Metadata } from "next";
import { Lora, Manrope } from "next/font/google";
import Link from "next/link";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

import "./globals.css";

const lora = Lora({
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  subsets: ["cyrillic", "latin"],
  variable: "--font-lora",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["cyrillic", "latin"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "МойКадр — ИИ фото и нейрофотосессия по одному селфи без студии",
    template: "%s — МойКадр",
  },
  description:
    "Сделайте ИИ фото или фотосессию из 6 кадров по своему снимку — личные, парные и семейные образы без фотографа и студии. Первое фото бесплатно и до регистрации.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru" className={`${lora.variable} ${manrope.variable}`}>
      <body>
        <div className="proto-bar">
          <div className="container proto-bar-inner">
            <span className="proto-dot" aria-hidden="true" />
            <span>
              Каркас МойКадр в режиме прототипа: правила токенов и пробника настоящие, на выходе макет, пиксели фото не
              сохраняются. <Link href="/privacy">Подробнее</Link>
            </span>
          </div>
        </div>
        <SiteHeader />
        <main>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
