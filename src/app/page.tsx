import Link from "next/link";

import { TemplateCard } from "@/components/template-card";
import { PACKS, formatRub, rubForTokens } from "@/lib/pricing";
import { TOKENS } from "@/lib/policy";
import { templates } from "@/lib/templates";

export default function HomePage() {
  const cheapest = PACKS[PACKS.length - 1];
  const setPrice = rubForTokens(cheapest.priceRub, cheapest.tokens, TOKENS.photoshoot);

  return (
    <>
      <section className="hero">
        <div>
          <p className="eyebrow">Россия · первое фото до оплаты</p>
          <h1>Фотосессия без студии и фотографа</h1>
          <p className="lede">
            Загрузите своё фото и получите один кадр или набор из шести. Не нужно записываться, краситься и
            платить за час съёмки. Первое фото собирается сразу, с водяным знаком, и не пропадает на стене
            регистрации.
          </p>
          <div className="actions">
            <Link className="button" href="/templates?kind=photo">
              Создать фото бесплатно
            </Link>
            <Link className="button secondary" href="/templates?kind=photoshoot">
              Смотреть наборы
            </Link>
          </div>
        </div>
        <div className="stack" aria-hidden="true">
          <div className="frame self">Один кадр</div>
          <div className="frame couple">Набор из шести</div>
        </div>
      </section>

      <section className="section">
        <h2>Два действия и ничего лишнего</h2>
        <div className="grid">
          <article className="panel" style={{ padding: 16 }}>
            <h3>Одно фото</h3>
            <p>Готовый образ для соцсети или чтобы отправить близким. Первое — бесплатно и с водяным знаком.</p>
          </article>
          <article className="panel" style={{ padding: 16 }}>
            <h3>Фотосессия</h3>
            <p>Шесть кадров одного образа с одной загрузки. Набор открывается после входа и списывает 60 токенов.</p>
          </article>
        </div>
      </section>

      <section className="section">
        <h2>Как это проходит</h2>
        <ol className="steps">
          <li>Выбираете готовый образ. Свой промпт писать не нужно.</li>
          <li>Загружаете фото в JPG, PNG, WEBP или HEIC.</li>
          <li>Подтверждаете. Гость получает пробный кадр, аккаунт — кадр или набор за токены.</li>
          <li>Забираете результат в галерею. После входа пробное фото скачивается без знака.</li>
        </ol>
      </section>

      <section className="section">
        <div className="note">
          <strong>Честное первое фото. </strong>
          До регистрации можно собрать один кадр, посмотреть его и сделать ещё два варианта. Снимок не
          выбрасывается, когда просим войти. После входа этот кадр скачивается в нормальном виде, и на баланс
          падает 50 токенов. На набор из шести этих токенов не хватает: набор и есть первая покупка.
        </div>
      </section>

      <section className="section">
        <h2>Образы под ленту, пару и семью</h2>
        <div className="grid">
          {templates.slice(0, 4).map((template) => (
            <TemplateCard key={template.slug} template={template} />
          ))}
        </div>
        <p>
          <Link href="/templates">Все шаблоны</Link>
        </p>
      </section>

      <section className="section">
        <h2>Дешевле часа с фотографом</h2>
        <p className="lede">
          В карточке проекта студийная и частная семейная съёмка в Москве начинается от 2&nbsp;000–4&nbsp;000&nbsp;₽
          за час. На самом большом пакете набор из шести кадров выходит около {formatRub(setPrice)}. Это ориентир,
          не прайс: оплата включится после замера себестоимости генерации.
        </p>
        <Link className="button secondary" href="/pricing">
          Смотреть пакеты
        </Link>
      </section>

      <section className="section faq">
        <h2>Коротко о границах</h2>
        <details>
          <summary>Можно просто написать промпт?</summary>
          <p>Нет. Кадр собирается только из вашего фото и готового образа.</p>
        </details>
        <details>
          <summary>Это редактор, причёска или видео?</summary>
          <p>Нет. В первом запуске только одно фото и фотосессия-набор.</p>
        </details>
        <details>
          <summary>Сделаете фото для резюме?</summary>
          <p>Нет. Деловые портреты, LinkedIn и резюме в этот сервис не входят.</p>
        </details>
        <details>
          <summary>Почему на картинке нет моего лица?</summary>
          <p>Потому что сейчас подключён макет. Лицо появится, когда будет выбран провайдер генерации и посчитана цена кадра.</p>
        </details>
      </section>
    </>
  );
}
