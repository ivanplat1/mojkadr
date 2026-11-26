import type { Metadata } from "next";

import { DemoGrant } from "@/components/demo-grant";
import { PACKS, formatRub, rubForTokens } from "@/lib/pricing";
import { TOKENS } from "@/lib/policy";
import { readViewer } from "@/lib/viewer";
import { formatTokens } from "@/lib/words";

export const metadata: Metadata = { title: "Цена" };

export default async function PricingPage() {
  const viewer = await readViewer();

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Предварительно</p>
        <h1>Пакеты токенов</h1>
        <p className="lede">
          Одно фото стоит {formatTokens(TOKENS.photo)}, набор из шести — {formatTokens(TOKENS.photoshoot)}. Новой
          почте начисляется {formatTokens(TOKENS.welcome)}: хватает на пять одиночных кадров и не хватает на
          фотосессию. Оплаты в прототипе нет.
        </p>
      </header>
      <div className="warn">
        <p>
          В карточке проекта целевая цена кадра около 25&nbsp;₽, а себестоимость Nano Banana записана как 20–50&nbsp;₽.
          На этих пакетах кадр стоит от 19,8 до 33&nbsp;₽. Пока модель не прогнана на реальных фото, деньги лучше не
          принимать: большой пакет может оказаться дешевле самой генерации.
        </p>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Пакет</th>
              <th>Цена</th>
              <th>Токены</th>
              <th>Один кадр</th>
              <th>Набор из 6</th>
              <th>Заметка</th>
            </tr>
          </thead>
          <tbody>
            {PACKS.map((pack) => (
              <tr key={pack.id}>
                <td>{pack.title}</td>
                <td>{formatRub(pack.priceRub)}</td>
                <td>{formatTokens(pack.tokens)}</td>
                <td>{formatRub(rubForTokens(pack.priceRub, pack.tokens, TOKENS.photo))}</td>
                <td>{formatRub(rubForTokens(pack.priceRub, pack.tokens, TOKENS.photoshoot))}</td>
                <td>{pack.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="section">
        <h2>Как посмотреть набор в макете</h2>
        <p>
          {viewer.user
            ? `Вы вошли как ${viewer.user.email}, на балансе ${formatTokens(viewer.user.tokens)}.`
            : "Сначала войдите: первая почта получит 50 токенов."}{" "}
          Кнопка ниже докидывает 100 токенов, но только пока провайдер — макет. Перед настоящей генерацией её нужно
          удалить.
        </p>
        <DemoGrant />
      </section>
    </>
  );
}
