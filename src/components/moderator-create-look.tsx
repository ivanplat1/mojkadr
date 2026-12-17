"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { LOOK_FIELD_LABELS, LOOK_PROMPT_PLACEHOLDER, parseLookPrompt } from "@/lib/look-prompt";
import {
  createLookFingerprint,
  findSimilarLooks,
  type LookRecord,
  type SimilarLookView,
} from "@/lib/look-similarity";
import { PHOTOSHOOT_SHOTS_MAX, PHOTOSHOOT_SHOTS_MIN, SHOTS_IN_SET } from "@/lib/policy";
import { audienceLabel, genderLabel, kindLabel, type Audience, type TemplateKind } from "@/lib/templates";

const SHOWN_MATCHES = 4;

function readMatches(value: unknown): SimilarLookView[] {
  if (!Array.isArray(value)) return [];
  const matches: SimilarLookView[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    if (typeof record.slug !== "string" || typeof record.title !== "string") continue;
    const kind = record.kind === "photoshoot" ? "photoshoot" : "photo";
    const audience = record.audience === "couple" || record.audience === "family" ? record.audience : "self";
    const gender = record.gender === "male" || record.gender === "female" ? record.gender : undefined;
    const shotCount = typeof record.shotCount === "number" && Number.isFinite(record.shotCount) ? record.shotCount : 1;
    const percent = typeof record.percent === "number" && Number.isFinite(record.percent) ? record.percent : 0;
    matches.push({
      slug: record.slug,
      title: record.title,
      summary: typeof record.summary === "string" ? record.summary : "",
      kind,
      audience,
      gender,
      shotCount,
      source: record.source === "moderator" ? "moderator" : "catalog",
      percent,
      exactTitle: record.exactTitle === true,
    });
  }
  return matches;
}

export function ModeratorCreateLook({
  looks,
  onMatches,
}: {
  looks: readonly LookRecord[];
  onMatches?: (matches: SimilarLookView[]) => void;
}) {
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
  const [shotCount, setShotCount] = useState(SHOTS_IN_SET);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [remote, setRemote] = useState<{ key: string; matches: SimilarLookView[] } | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const draft = useMemo(
    () => createLookFingerprint({ title, summary, kind, audience, gender, shotCount }),
    [title, summary, kind, audience, gender, shotCount],
  );
  const draftKey = `${draft.title}\u0000${draft.summary}\u0000${draft.kind}\u0000${draft.audience}\u0000${draft.gender ?? ""}\u0000${draft.shotCount}`;
  const localMatches = useMemo(
    () => findSimilarLooks(draft, looks, { requireSubstance: true }),
    [draft, looks],
  );
  const shown = remote && remote.key === draftKey ? remote.matches : localMatches;
  const matchKey = shown.map((item) => `${item.slug}:${item.percent}:${item.exactTitle ? 1 : 0}`).join("|");
  const [seenMatchKey, setSeenMatchKey] = useState(matchKey);
  if (seenMatchKey !== matchKey) {
    setSeenMatchKey(matchKey);
    setConfirmed(false);
  }

  const duplicate = shown.some((item) => item.exactTitle);
  const needsConfirm = !duplicate && shown.length > 0;
  const blocked = duplicate || (needsConfirm && !confirmed);

  useEffect(() => {
    onMatches?.(open ? shown : []);
  }, [onMatches, open, shown]);

  function reset() {
    setPrompt("");
    setPromptNote("");
    setTitle("");
    setSummary("");
    setKind("photo");
    setAudience("self");
    setGender("female");
    setTrend(false);
    setShotCount(SHOTS_IN_SET);
    setMessage("");
    setRemote(null);
    setConfirmed(false);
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
    if (blocked) return;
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
          confirmSimilar: needsConfirm && confirmed,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        message?: string;
        slug?: string;
        code?: string;
        matches?: unknown;
      } | null;
      if (payload?.code === "duplicate_title" || payload?.code === "similar") {
        const matches = readMatches(payload.matches);
        if (matches.length > 0) {
          setRemote({ key: draftKey, matches });
          setMessage("");
        } else {
          setMessage(payload.message || "Похожий образ уже есть.");
        }
        return;
      }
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

  const closest = shown[0];
  const listed = shown.slice(0, SHOWN_MATCHES);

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
            className={`field-input${duplicate ? " is-invalid" : ""}`}
            value={title}
            maxLength={80}
            required
            aria-invalid={duplicate || undefined}
            aria-describedby={shown.length > 0 ? "mod-create-similar" : undefined}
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
                min={PHOTOSHOOT_SHOTS_MIN}
                max={PHOTOSHOOT_SHOTS_MAX}
                value={shotCount}
                onChange={(event) => setShotCount(Number(event.target.value))}
              />
              <span className="mod-note">
                От {PHOTOSHOOT_SHOTS_MIN} до {PHOTOSHOOT_SHOTS_MAX}. По умолчанию {SHOTS_IN_SET}.
              </span>
            </label>
          ) : null}

          <label className="mod-create-check">
            <input type="checkbox" checked={trend} onChange={(event) => setTrend(event.target.checked)} />
            Показать в трендах
          </label>

          {shown.length > 0 ? (
            <div id="mod-create-similar" className={`mod-similar${duplicate ? " is-duplicate" : ""}`} role="alert">
              <p className="mod-similar-title">
                {duplicate ? "Такое название уже есть" : `Похожий образ уже есть${closest ? ` · ${closest.percent}%` : ""}`}
              </p>
              <ul className="mod-similar-list">
                {listed.map((match, index) => (
                  <li key={match.slug} className={`mod-similar-item${index === 0 ? " is-top" : ""}`}>
                    <Link href={`/moderator/${match.slug}`}>«{match.title}»</Link>
                    <span className="mod-similar-percent">{match.exactTitle ? "то же название" : `${match.percent}%`}</span>
                    <span className="mod-similar-meta">
                      {match.source === "moderator" ? "создан модератором" : "в каталоге"}
                      {" · "}
                      {kindLabel[match.kind]}
                      {" · "}
                      {audienceLabel[match.audience]}
                      {match.gender ? ` · ${genderLabel[match.gender]}` : ""}
                      {" · "}
                      {match.shotCount} кадр.
                    </span>
                  </li>
                ))}
              </ul>
              {shown.length > listed.length ? <p className="mod-similar-more">Ещё {shown.length - listed.length}.</p> : null}
              {duplicate ? (
                <p className="mod-similar-more">Сохранить с тем же названием нельзя.</p>
              ) : (
                <label className="mod-create-check" htmlFor="mod-create-confirm">
                  <input
                    id="mod-create-confirm"
                    type="checkbox"
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                  />
                  Это другой образ — сохранить всё равно
                </label>
              )}
            </div>
          ) : null}

          <div className="mod-photo-actions">
            <button className="btn btn-outline" type="button" disabled={pending} onClick={() => setOpen(false)}>
              Отмена
            </button>
            <button className="btn btn-rose" type="submit" disabled={pending || blocked}>
              {pending
                ? "Создаём…"
                : duplicate
                  ? "Название уже есть"
                  : needsConfirm && !confirmed
                    ? "Подтвердите сохранение"
                    : "Создать и открыть"}
            </button>
          </div>
          {message ? <p className="mod-note">{message}</p> : null}
        </form>
      ) : null}
    </div>
  );
}
