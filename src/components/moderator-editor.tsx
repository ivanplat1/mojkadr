"use client";

import { useState } from "react";

import { shotPrompt } from "@/lib/prompts";
import type { Audience, Template, TemplateKind, TemplateShot } from "@/lib/templates";
import type { UserStat } from "@/lib/catalog-edit";

type Slot = {
  path: string;
  label: string;
  prompt: string;
  src: string;
};

export function ModeratorEditor({
  slug,
  initialTitle,
  initialSummary,
  initialShots,
  kind,
  audience,
  slots,
  people,
}: {
  slug: string;
  initialTitle: string;
  initialSummary: string;
  initialShots: TemplateShot[];
  kind: TemplateKind;
  audience: Audience;
  slots: Slot[];
  people: UserStat[];
}) {
  const [title, setTitle] = useState(initialTitle);
  const [summary, setSummary] = useState(initialSummary);
  const [shots, setShots] = useState(initialShots);
  const [prompts, setPrompts] = useState<Record<string, string>>(Object.fromEntries(slots.map((slot) => [slot.path, slot.prompt])));
  const [sources, setSources] = useState<Record<string, string>>(Object.fromEntries(slots.map((slot) => [slot.path, slot.src])));
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState("");

  const draft = {
    slug,
    title,
    summary,
    kind,
    audience,
    input: { min: 1, max: 1, hint: "" },
    shots,
  } as Template;

  function updateShot(id: string, field: "title" | "note", value: string) {
    setShots((current) => current.map((shot) => (shot.id === id ? { ...shot, [field]: value } : shot)));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setPending("save");
    setMessage("");
    try {
      const response = await fetch(`/api/moderator/templates/${slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, summary, shots }),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      setMessage(response.ok ? "Название и тексты сохранены." : payload?.message || "Не получилось сохранить.");
    } catch {
      setMessage("Не получилось сохранить.");
    } finally {
      setPending("");
    }
  }

  async function generate(path: string) {
    setPending(path);
    setMessage("");
    try {
      const response = await fetch(`/api/moderator/templates/${slug}/image`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path, prompt: prompts[path] ?? "" }),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string; version?: string } | null;
      if (!response.ok || !payload?.version) {
        setMessage(payload?.message || "Не получилось заменить фото.");
        return;
      }
      setSources((current) => ({
        ...current,
        [path]: `/api/catalog-image?path=${encodeURIComponent(path)}&v=${encodeURIComponent(payload.version ?? "")}`,
      }));
      setMessage("Фото шаблона заменено.");
    } catch {
      setMessage("Не получилось заменить фото.");
    } finally {
      setPending("");
    }
  }

  return (
    <div className="mod-editor">
      <form className="mod-text" onSubmit={save}>
        <label htmlFor="mod-title">Название</label>
        <input id="mod-title" className="field-input" value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} />
        <label htmlFor="mod-summary">Короткое описание</label>
        <textarea id="mod-summary" className="field-input mod-area" value={summary} maxLength={280} onChange={(event) => setSummary(event.target.value)} />
        {shots.map((shot) => (
          <fieldset key={shot.id} className="mod-shot">
            <legend>Кадр «{shot.title || shot.id}»</legend>
            <label htmlFor={`shot-title-${shot.id}`}>Название кадра</label>
            <input
              id={`shot-title-${shot.id}`}
              className="field-input"
              value={shot.title}
              maxLength={60}
              onChange={(event) => updateShot(shot.id, "title", event.target.value)}
            />
            <label htmlFor={`shot-note-${shot.id}`}>Текст кадра</label>
            <textarea
              id={`shot-note-${shot.id}`}
              className="field-input mod-area"
              value={shot.note}
              maxLength={400}
              onChange={(event) => updateShot(shot.id, "note", event.target.value)}
            />
            <p className="mod-prompt">Промпт для посетителя: {shotPrompt(draft, shot)}</p>
          </fieldset>
        ))}
        <button className="btn btn-rose" type="submit" disabled={pending !== ""}>
          {pending === "save" ? "Сохраняем…" : "Сохранить тексты"}
        </button>
      </form>

      <section className="mod-photos">
        <h2>Фото шаблона</h2>
        <p className="mod-note">Промпт ниже собирает только пример в каталоге. На генерации посетителей он не влияет.</p>
        {slots.map((slot) => (
          <article key={slot.path} className="mod-photo">
            <img src={sources[slot.path] || slot.src} alt={slot.label} />
            <div>
              <h3>{slot.label}</h3>
              <label htmlFor={`prompt-${slot.path}`}>Промпт примера</label>
              <textarea
                id={`prompt-${slot.path}`}
                className="field-input mod-area"
                value={prompts[slot.path] ?? ""}
                maxLength={800}
                onChange={(event) => setPrompts((current) => ({ ...current, [slot.path]: event.target.value }))}
              />
              <button className="btn btn-outline" type="button" disabled={pending !== ""} onClick={() => generate(slot.path)}>
                {pending === slot.path ? "Собираем…" : "Сгенерировать и заменить"}
              </button>
            </div>
          </article>
        ))}
      </section>

      <section>
        <h2>Кто собирал этот образ</h2>
        {people.length === 0 ? <p className="mod-note">Пока нет готовых кадров с этой версии.</p> : null}
        {people.length > 0 ? (
          <ul className="mod-people">
            {people.map((person) => (
              <li key={person.key}>
                {person.label}: {person.photos} фото, {person.jobs} {person.jobs === 1 ? "генерация" : "генерации"}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      {message ? <p className="mod-note">{message}</p> : null}
    </div>
  );
}
