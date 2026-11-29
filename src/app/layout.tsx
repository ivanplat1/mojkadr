import type { Metadata } from "next";
import { Inter, Tenor_Sans } from "next/font/google";
import Link from "next/link";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

import "./globals.css";

const tenorSans = Tenor_Sans({
  weight: "400",
  subsets: ["cyrillic", "latin"],
  variable: "--font-tenor",
  display: "swap",
});

const inter = Inter({
  subsets: ["cyrillic", "latin"],
  variable: "--font-inter",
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
    <html lang="ru" className={`${tenorSans.variable} ${inter.variable}`}>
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
