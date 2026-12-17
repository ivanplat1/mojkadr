"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { LOOK_FIELD_LABELS, LOOK_PROMPT_PLACEHOLDER, parseLookPrompt } from "@/lib/look-prompt";
import type { Audience, TemplateKind } from "@/lib/templates";

export function ModeratorCreateLook() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [promptNote, setPromptNote] = useState("");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [kind, setKind] = useState<TemplateKind>("photo");
  const [audience, setAudience] = useState<Audience>("self");
  const [gender, setGender] = useState<"male" | "female" | "">("female");
  const [trend, setTrend] = useState(false);
  const [shotCount, setShotCount] = useState(4);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  function reset() {
    setPrompt("");
    setPromptNote("");
    setTitle("");
    setSummary("");
    setKind("photo");
    setAudience("self");
    setGender("female");
    setTrend(false);
    setShotCount(4);
    setMessage("");
  }

  function applyPrompt() {
    const parsed = parseLookPrompt(prompt);
    if ("error" in parsed) {
      setPromptNote(parsed.error);
      return;
    }
    if (parsed.fields.title !== undefined) setTitle(parsed.fields.title);
    if (parsed.fields.summary !== undefined) setSummary(parsed.fields.summary);
    if (parsed.fields.kind !== undefined) setKind(parsed.fields.kind);
    if (parsed.fields.audience !== undefined) setAudience(parsed.fields.audience);
    if (parsed.fields.gender !== undefined) setGender(parsed.fields.gender);
    if (parsed.fields.trend !== undefined) setTrend(parsed.fields.trend);
    if (parsed.fields.shotCount !== undefined) setShotCount(parsed.fields.shotCount);
    setPromptNote(parsed.warnings.length > 0 ? `Поля заполнены. ${parsed.warnings.join(" ")}` : "Поля заполнены.");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/moderator/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          summary,
          kind,
          audience,
          gender: audience === "self" ? gender || undefined : undefined,
          trend,
          shotCount: kind === "photoshoot" ? shotCount : 1,
        }),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string; slug?: string } | null;
      if (!response.ok || !payload?.slug) {
        setMessage(payload?.message || "Не получилось создать образ.");
        return;
      }
      setOpen(false);
      reset();
      router.push(`/moderator/${payload.slug}`);
      router.refresh();
    } catch {
      setMessage("Не получилось создать образ.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mod-create">
      <button type="button" className="btn btn-rose" onClick={() => setOpen((value) => !value)}>
        {open ? "Закрыть форму" : "Добавить образ"}
      </button>

      {open ? (
        <form className="mod-create-form" onSubmit={submit}>
          <h2>Новый образ</h2>
          <label htmlFor="mod-create-prompt">Промпт</label>
          <textarea
            id="mod-create-prompt"
            className="field-input mod-area mod-create-prompt"
            value={prompt}
            maxLength={4000}
            placeholder={LOOK_PROMPT_PLACEHOLDER}
            aria-describedby="mod-create-prompt-hint"
            onChange={(event) => setPrompt(event.target.value)}
          />
          <p id="mod-create-prompt-hint" className="mod-note">
            Каждая строка — подпись и значение: {Object.values(LOOK_FIELD_LABELS).join(", ")}.
          </p>
          <div className="mod-photo-actions">
            <button className="btn btn-outline" type="button" disabled={pending} onClick={applyPrompt}>
              Заполнить поля
            </button>
          </div>
          {promptNote ? <p className="mod-note">{promptNote}</p> : null}

          <label htmlFor="mod-create-title">Название</label>
          <input
            id="mod-create-title"
            className="field-input"
            value={title}
            maxLength={80}
            required
            onChange={(event) => setTitle(event.target.value)}
          />

          <label htmlFor="mod-create-summary">Короткое описание</label>
          <textarea
            id="mod-create-summary"
            className="field-input mod-area"
            value={summary}
            maxLength={280}
            required
            onChange={(event) => setSummary(event.target.value)}
          />

          <div className="mod-create-row">
            <label htmlFor="mod-create-kind">
              Формат
              <select
                id="mod-create-kind"
                className="field-input"
                value={kind}
                onChange={(event) => setKind(event.target.value as TemplateKind)}
              >
                <option value="photo">Одно фото</option>
                <option value="photoshoot">Фотосессия</option>
              </select>
            </label>
            <label htmlFor="mod-create-audience">
              Аудитория
              <select
                id="mod-create-audience"
                className="field-input"
                value={audience}
                onChange={(event) => setAudience(event.target.value as Audience)}
              >
                <option value="self">Для себя</option>
                <option value="couple">Парные</option>
                <option value="family">Семейные</option>
              </select>
            </label>
          </div>

          {audience === "self" ? (
            <label htmlFor="mod-create-gender">
              Пол
              <select
                id="mod-create-gender"
                className="field-input"
                value={gender}
                onChange={(event) => setGender(event.target.value as "male" | "female" | "")}
              >
                <option value="female">Женский</option>
                <option value="male">Мужской</option>
              </select>
            </label>
          ) : null}

          {kind === "photoshoot" ? (
            <label htmlFor="mod-create-shots">
              Число кадров
              <input
                id="mod-create-shots"
                className="field-input"
                type="number"
                min={2}
                max={8}
                value={shotCount}
                onChange={(event) => setShotCount(Number(event.target.value))}
              />
            </label>
          ) : null}

          <label className="mod-create-check">
            <input type="checkbox" checked={trend} onChange={(event) => setTrend(event.target.checked)} />
            Показать в трендах
          </label>

          <div className="mod-photo-actions">
            <button className="btn btn-outline" type="button" disabled={pending} onClick={() => setOpen(false)}>
              Отмена
            </button>
            <button className="btn btn-rose" type="submit" disabled={pending}>
              {pending ? "Создаём…" : "Создать и открыть"}
            </button>
          </div>
          {message ? <p className="mod-note">{message}</p> : null}
        </form>
      ) : null}
    </div>
  );
}
