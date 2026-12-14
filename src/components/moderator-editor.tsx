"use client";

import { useEffect, useMemo, useState } from "react";

import { PhotoViewer, type ViewerPhoto } from "@/components/photo-viewer";
import { shotPrompt } from "@/lib/prompts";
import type { Audience, Template, TemplateKind, TemplateShot } from "@/lib/templates";
import type { UserStat } from "@/lib/catalog-edit";

type Candidate = {
  id: string;
  path: string;
  prompt: string;
  createdAt: string;
  src: string;
};

type Slot = {
  path: string;
  label: string;
  prompt: string;
  src: string;
  candidates: Candidate[];
};

type AvatarItem = {
  id: string;
  label: string;
  createdAt: string;
  src: string;
};

type SourceChoice = {
  file: File | null;
  avatarId: string | null;
};

const SOURCE_ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";

function SourcePicker({
  id,
  label,
  file,
  preview,
  avatarId,
  avatars,
  disabled,
  onPickFile,
  onPickAvatar,
  onClear,
  onOpenPreview,
}: {
  id: string;
  label: string;
  file: File | null;
  preview: string | null;
  avatarId: string | null;
  avatars: AvatarItem[];
  disabled: boolean;
  onPickFile: (file: File | null) => void;
  onPickAvatar: (id: string | null) => void;
  onClear: () => void;
  onOpenPreview?: () => void;
}) {
  const selectedAvatar = avatarId ? avatars.find((item) => item.id === avatarId) ?? null : null;
  const activePreview = selectedAvatar?.src ?? preview;
  const activeCaption = selectedAvatar?.label ?? file?.name ?? null;
  const hasSource = Boolean(selectedAvatar || file);

  return (
    <div className="mod-source">
      <p className="mod-photo-label">{label}</p>
      {avatars.length > 0 ? (
        <div className="mod-avatar-pick">
          <p className="mod-note">Из каталога аватаров</p>
          <ul className="mod-avatar-pick-list">
            {avatars.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={`mod-avatar-pick-item${avatarId === item.id ? " is-selected" : ""}`}
                  disabled={disabled}
                  onClick={() => onPickAvatar(avatarId === item.id ? null : item.id)}
                  aria-pressed={avatarId === item.id}
                  aria-label={`Аватар «${item.label}»`}
                >
                  <img src={item.src} alt="" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mod-note">
          Каталог аватаров пуст —{" "}
          <a className="mod-inline-link" href="/moderator/avatars">
            загрузите на вкладке «Аватары»
          </a>
          .
        </p>
      )}
      <div className="mod-source-row">
        <label className="mod-source-pick">
          <input
            id={id}
            type="file"
            accept={SOURCE_ACCEPT}
            disabled={disabled}
            onChange={(event) => onPickFile(event.target.files?.[0] ?? null)}
          />
          <span className="btn btn-outline">{file ? "Сменить разовое фото" : "Или разовое фото"}</span>
        </label>
        {hasSource ? (
          <button className="btn btn-ghost" type="button" disabled={disabled} onClick={onClear}>
            Убрать
          </button>
        ) : null}
      </div>
      {activePreview ? (
        <figure className="mod-source-preview">
          <button
            type="button"
            className="photo-open"
            onClick={onOpenPreview}
            aria-label="Открыть исходное фото"
          >
            <img src={activePreview} alt="Исходное фото" />
          </button>
          <figcaption>{activeCaption}</figcaption>
        </figure>
      ) : (
        <p className="mod-note">Без исходника генерация идёт от текущего фото шаблона. JPG, PNG или WEBP до 8 МБ.</p>
      )}
    </div>
  );
}

export function ModeratorEditor({
  slug,
  initialTitle,
  initialSummary,
  initialShots,
  kind,
  audience,
  slots,
  people,
  avatars,
}: {
  slug: string;
  initialTitle: string;
  initialSummary: string;
  initialShots: TemplateShot[];
  kind: TemplateKind;
  audience: Audience;
  slots: Slot[];
  people: UserStat[];
  avatars: AvatarItem[];
}) {
  const [title, setTitle] = useState(initialTitle);
  const [summary, setSummary] = useState(initialSummary);
  const [shots, setShots] = useState(initialShots);
  const [prompts, setPrompts] = useState<Record<string, string>>(Object.fromEntries(slots.map((slot) => [slot.path, slot.prompt])));
  const [sources, setSources] = useState<Record<string, string>>(Object.fromEntries(slots.map((slot) => [slot.path, slot.src])));
  const [candidatesByPath, setCandidatesByPath] = useState<Record<string, Candidate[]>>(
    Object.fromEntries(slots.map((slot) => [slot.path, slot.candidates])),
  );
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [confirmPath, setConfirmPath] = useState<string | null>(null);
  const [slotSource, setSlotSource] = useState<Record<string, SourceChoice>>({});
  const [shootSource, setShootSource] = useState<SourceChoice>({ file: null, avatarId: null });
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState("");
  const [viewer, setViewer] = useState<{ photos: ViewerPhoto[]; index: number } | null>(null);

  const draft = {
    slug,
    title,
    summary,
    kind,
    audience,
    input: { min: 1, max: 1, hint: "" },
    shots,
  } as Template;

  const uniqueSlots = useMemo(() => {
    const seen = new Set<string>();
    return slots.filter((slot) => {
      if (seen.has(slot.path)) return false;
      seen.add(slot.path);
      return true;
    });
  }, [slots]);

  const isSingle = kind === "photo";
  const isShoot = kind === "photoshoot";
  const singleSlot = slots[0];

  const shootPreview = useMemo(
    () => (shootSource.file ? URL.createObjectURL(shootSource.file) : null),
    [shootSource.file],
  );
  const slotPreviews = useMemo(() => {
    const map: Record<string, string> = {};
    for (const [path, choice] of Object.entries(slotSource)) {
      if (choice.file) map[path] = URL.createObjectURL(choice.file);
    }
    return map;
  }, [slotSource]);

  useEffect(() => {
    return () => {
      if (shootPreview) URL.revokeObjectURL(shootPreview);
      for (const url of Object.values(slotPreviews)) URL.revokeObjectURL(url);
    };
  }, [shootPreview, slotPreviews]);

  function updateShot(id: string, field: "title" | "note", value: string) {
    setShots((current) => current.map((shot) => (shot.id === id ? { ...shot, [field]: value } : shot)));
  }

  function slotForShot(index: number): Slot | undefined {
    if (slots.length === 0) return undefined;
    return slots[index] ?? slots[index % slots.length];
  }

  function sourceChoiceForPath(path: string): SourceChoice {
    if (isShoot) return shootSource;
    return slotSource[path] ?? { file: null, avatarId: null };
  }

  function hasSourceChoice(choice: SourceChoice): boolean {
    return Boolean(choice.avatarId || choice.file);
  }

  function previewForChoice(choice: SourceChoice, filePreview: string | null): string | null {
    if (choice.avatarId) {
      return avatars.find((item) => item.id === choice.avatarId)?.src ?? null;
    }
    return filePreview;
  }

  function photoSrc(path: string, fallback: string): string {
    return sources[path] || fallback || "";
  }

  function PhotoThumb({
    src,
    alt,
    onOpen,
    openLabel,
  }: {
    src: string;
    alt: string;
    onOpen?: () => void;
    openLabel?: string;
  }) {
    if (!src) {
      return <div className="mod-photo-empty" aria-label={`${alt} — фото ещё нет`}>Нет фото</div>;
    }
    if (!onOpen) {
      return <img src={src} alt={alt} />;
    }
    return (
      <button type="button" className="photo-open" onClick={onOpen} aria-label={openLabel || `Открыть фото «${alt}»`}>
        <img src={src} alt={alt} />
      </button>
    );
  }

  function openViewer(photos: ViewerPhoto[], index: number) {
    if (photos.length === 0) return;
    setViewer({ photos, index: Math.max(0, Math.min(index, photos.length - 1)) });
  }

  function catalogPhotos(): ViewerPhoto[] {
    return uniqueSlots
      .map((slot) => ({
        src: photoSrc(slot.path, slot.src),
        alt: slot.label,
      }))
      .filter((item) => item.src);
  }

  function slotPhotos(slot: Slot): ViewerPhoto[] {
    const currentSrc = photoSrc(slot.path, slot.src);
    const current: ViewerPhoto[] = currentSrc
      ? [{ src: currentSrc, alt: `${slot.label} · сейчас` }]
      : [];
    const variants = (candidatesByPath[slot.path] ?? []).map((item, index, list) => ({
      src: item.src,
      alt: `${slot.label} · вариант ${list.length - index}`,
    }));
    return [...current, ...variants];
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

  async function generateOne(path: string, choice: SourceChoice): Promise<Candidate | { error: string }> {
    const data = new FormData();
    data.set("path", path);
    data.set("prompt", prompts[path] ?? "");
    if (choice.avatarId) data.set("avatarId", choice.avatarId);
    else if (choice.file) data.set("source", choice.file, choice.file.name);
    const response = await fetch(`/api/moderator/templates/${slug}/image`, {
      method: "POST",
      body: data,
    });
    const payload = (await response.json().catch(() => null)) as { message?: string; candidate?: Candidate } | null;
    if (!response.ok || !payload?.candidate) {
      return { error: payload?.message || "Не получилось собрать вариант." };
    }
    return payload.candidate;
  }

  async function generate(path: string) {
    setPending(`gen:${path}`);
    setMessage("");
    setConfirmPath(null);
    try {
      const choice = sourceChoiceForPath(path);
      const result = await generateOne(path, choice);
      if ("error" in result) {
        setMessage(result.error);
        return;
      }
      setCandidatesByPath((current) => ({
        ...current,
        [path]: [result, ...(current[path] ?? [])],
      }));
      setSelected((current) => ({ ...current, [path]: result.id }));
      setMessage(
        hasSourceChoice(choice)
          ? "Новый вариант по исходному фото готов."
          : "Новый вариант готов. Можно собрать ещё или заменить текущее фото.",
      );
    } catch {
      setMessage("Не получилось собрать вариант.");
    } finally {
      setPending("");
    }
  }

  async function generateAllShoot() {
    if (!isShoot || uniqueSlots.length === 0) return;
    setPending("gen:all");
    setMessage("");
    setConfirmPath(null);
    let done = 0;
    try {
      for (const slot of uniqueSlots) {
        setMessage(`Собираем кадры… ${done + 1} из ${uniqueSlots.length}`);
        const result = await generateOne(slot.path, shootSource);
        if ("error" in result) {
          setMessage(result.error);
          return;
        }
        setCandidatesByPath((current) => ({
          ...current,
          [slot.path]: [result, ...(current[slot.path] ?? [])],
        }));
        setSelected((current) => ({ ...current, [slot.path]: result.id }));
        done += 1;
      }
      setMessage(
        hasSourceChoice(shootSource)
          ? `Готово: ${done} вариантов по одному исходному фото. Замените кадры по одному с подтверждением.`
          : `Готово: ${done} вариантов. Замените кадры по одному с подтверждением.`,
      );
    } catch {
      setMessage("Не получилось собрать варианты фотосессии.");
    } finally {
      setPending("");
    }
  }

  async function replace(path: string) {
    const candidateId = selected[path];
    if (!candidateId) {
      setMessage("Сначала выберите вариант.");
      return;
    }
    setPending(`put:${path}`);
    setMessage("");
    try {
      const response = await fetch(`/api/moderator/templates/${slug}/image`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path, candidateId }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { message?: string; src?: string; candidates?: Candidate[] }
        | null;
      if (!response.ok || !payload?.src) {
        setMessage(payload?.message || "Не получилось заменить фото.");
        return;
      }
      setSources((current) => ({ ...current, [path]: payload.src! }));
      if (payload.candidates) {
        setCandidatesByPath((current) => ({ ...current, [path]: payload.candidates! }));
      }
      setConfirmPath(null);
      setMessage("Фото шаблона заменено. Собранные варианты сохранены.");
    } catch {
      setMessage("Не получилось заменить фото.");
    } finally {
      setPending("");
    }
  }

  return (
    <div className="mod-editor">
      <form className={`mod-text${isSingle ? " mod-text--single" : " mod-text--shoot"}`} onSubmit={save}>
        <div className="mod-text-fields">
          <label htmlFor="mod-title">Название</label>
          <input id="mod-title" className="field-input" value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} />
          <label htmlFor="mod-summary">Короткое описание</label>
          <textarea id="mod-summary" className="field-input mod-area" value={summary} maxLength={280} onChange={(event) => setSummary(event.target.value)} />
          {shots.map((shot, index) => {
            const shotSlot = isSingle ? undefined : slotForShot(index);
            return (
              <fieldset key={shot.id} className={`mod-shot${shotSlot ? " mod-shot--with-photo" : ""}`}>
                <legend>Кадр «{shot.title || shot.id}»</legend>
                <div className={shotSlot ? "mod-shot-grid" : "mod-shot-fields"}>
                  <div className="mod-shot-fields">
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
                  </div>
                  {shotSlot ? (
                    <figure className="mod-shot-preview">
                      <PhotoThumb
                        src={photoSrc(shotSlot.path, shotSlot.src)}
                        alt={shot.title || shotSlot.label}
                        openLabel={`Открыть фото «${shot.title || shotSlot.label}»`}
                        onOpen={() => {
                          const photos = catalogPhotos().filter((item) => item.src);
                          if (photos.length === 0) return;
                          const index = uniqueSlots.findIndex((slot) => slot.path === shotSlot.path);
                          openViewer(photos, index >= 0 ? index : 0);
                        }}
                      />
                      <figcaption>{shotSlot.label}</figcaption>
                    </figure>
                  ) : null}
                </div>
              </fieldset>
            );
          })}
          <div className="mod-text-submit">
            <button className="btn btn-rose" type="submit" disabled={pending !== ""}>
              {pending === "save" ? "Сохраняем…" : "Сохранить тексты"}
            </button>
          </div>
        </div>

        {isSingle && singleSlot ? (
          <figure className="mod-text-preview">
            <figcaption className="mod-photo-label">Текущее фото</figcaption>
            <PhotoThumb
              src={photoSrc(singleSlot.path, singleSlot.src)}
              alt={title || singleSlot.label}
              openLabel={`Открыть фото «${title || singleSlot.label}»`}
              onOpen={() => {
                const photos = catalogPhotos().filter((item) => item.src);
                if (photos.length === 0) return;
                openViewer(photos, 0);
              }}
            />
          </figure>
        ) : null}
      </form>

      <section className="mod-photos">
        <h2>Фото шаблона</h2>
        <p className="mod-note">
          «Сгенерировать» только добавляет вариант. Текущее фото в каталоге меняется после подтверждения «Заменить».
          Исходник можно взять из каталога аватаров или приложить разово.
        </p>

        {isShoot ? (
          <div className="mod-shoot-source">
            <SourcePicker
              id="mod-shoot-source"
              label="Одно исходное фото для всей фотосессии"
              file={shootSource.file}
              preview={shootPreview}
              avatarId={shootSource.avatarId}
              avatars={avatars}
              disabled={pending !== ""}
              onPickFile={(file) => setShootSource({ file, avatarId: null })}
              onPickAvatar={(id) => setShootSource({ file: null, avatarId: id })}
              onClear={() => setShootSource({ file: null, avatarId: null })}
              onOpenPreview={() => {
                const preview = previewForChoice(shootSource, shootPreview);
                if (!preview) return;
                const alt =
                  avatars.find((item) => item.id === shootSource.avatarId)?.label ||
                  shootSource.file?.name ||
                  "Исходное фото";
                openViewer([{ src: preview, alt }], 0);
              }}
            />
            <div className="mod-photo-actions">
              <button className="btn btn-outline" type="button" disabled={pending !== ""} onClick={generateAllShoot}>
                {pending === "gen:all" ? "Собираем все кадры…" : `Сгенерировать все кадры (${uniqueSlots.length})`}
              </button>
            </div>
          </div>
        ) : null}

        {uniqueSlots.map((slot) => {
          const candidates = candidatesByPath[slot.path] ?? [];
          const selectedId = selected[slot.path] ?? candidates[0]?.id ?? "";
          const selectedCandidate = candidates.find((item) => item.id === selectedId) ?? null;
          const confirming = confirmPath === slot.path && selectedCandidate;

          return (
            <article key={slot.path} className="mod-photo">
              <div className="mod-photo-current">
                <p className="mod-photo-label">Сейчас в каталоге</p>
                <PhotoThumb
                  src={photoSrc(slot.path, slot.src)}
                  alt={slot.label}
                  openLabel={`Открыть фото «${slot.label}»`}
                  onOpen={() => {
                    const photos = slotPhotos(slot).filter((item) => item.src);
                    if (photos.length === 0) return;
                    openViewer(photos, 0);
                  }}
                />
              </div>
              <div className="mod-photo-controls">
                <h3>{slot.label}</h3>
                <label htmlFor={`prompt-${slot.path}`}>Промпт примера</label>
                <textarea
                  id={`prompt-${slot.path}`}
                  className="field-input mod-area"
                  value={prompts[slot.path] ?? ""}
                  maxLength={800}
                  onChange={(event) => setPrompts((current) => ({ ...current, [slot.path]: event.target.value }))}
                />

                {isSingle ? (
                  <SourcePicker
                    id={`source-${slot.path}`}
                    label="Исходное фото для генерации"
                    file={slotSource[slot.path]?.file ?? null}
                    preview={slotPreviews[slot.path] ?? null}
                    avatarId={slotSource[slot.path]?.avatarId ?? null}
                    avatars={avatars}
                    disabled={pending !== ""}
                    onPickFile={(file) =>
                      setSlotSource((current) => ({ ...current, [slot.path]: { file, avatarId: null } }))
                    }
                    onPickAvatar={(id) =>
                      setSlotSource((current) => ({ ...current, [slot.path]: { file: null, avatarId: id } }))
                    }
                    onClear={() =>
                      setSlotSource((current) => ({ ...current, [slot.path]: { file: null, avatarId: null } }))
                    }
                    onOpenPreview={() => {
                      const choice = slotSource[slot.path] ?? { file: null, avatarId: null };
                      const preview = previewForChoice(choice, slotPreviews[slot.path] ?? null);
                      if (!preview) return;
                      const alt =
                        avatars.find((item) => item.id === choice.avatarId)?.label ||
                        choice.file?.name ||
                        "Исходное фото";
                      openViewer([{ src: preview, alt }], 0);
                    }}
                  />
                ) : (
                  <p className="mod-note">
                    {hasSourceChoice(shootSource)
                      ? `Для генерации этого кадра будет использовано общее исходное фото «${
                          avatars.find((item) => item.id === shootSource.avatarId)?.label ||
                          shootSource.file?.name ||
                          "исходник"
                        }».`
                      : "Общее исходное фото задаётся выше — одно на всю фотосессию."}
                  </p>
                )}

                <div className="mod-photo-actions">
                  <button
                    className="btn btn-outline"
                    type="button"
                    disabled={pending !== ""}
                    onClick={() => generate(slot.path)}
                  >
                    {pending === `gen:${slot.path}` ? "Собираем…" : "Сгенерировать"}
                  </button>
                  <button
                    className="btn btn-rose"
                    type="button"
                    disabled={pending !== "" || !selectedCandidate}
                    onClick={() => setConfirmPath(slot.path)}
                  >
                    Заменить…
                  </button>
                </div>

                {candidates.length > 0 ? (
                  <div className="mod-candidates">
                    <p className="mod-photo-label">Собранные варианты ({candidates.length})</p>
                    <ul className="mod-candidate-list">
                      {candidates.map((item, index) => (
                        <li key={item.id}>
                          <div className={`mod-candidate${selectedId === item.id ? " is-selected" : ""}`}>
                            <button
                              type="button"
                              className="photo-open"
                              onClick={() => openViewer(slotPhotos(slot), index + 1)}
                              aria-label={`Открыть вариант ${candidates.length - index}`}
                            >
                              <img src={item.src} alt={`Вариант ${candidates.length - index}`} />
                            </button>
                            <button
                              type="button"
                              className="mod-candidate-pick"
                              onClick={() => {
                                setSelected((current) => ({ ...current, [slot.path]: item.id }));
                                setConfirmPath(null);
                              }}
                            >
                              №{candidates.length - index}
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="mod-note">Пока нет собранных вариантов — нажмите «Сгенерировать».</p>
                )}

                {confirming ? (
                  <div className="mod-confirm" role="group" aria-label="Подтверждение замены">
                    <p className="mod-photo-label">Подтвердите замену</p>
                    <div className="mod-compare">
                      <figure>
                        <button
                          type="button"
                          className="photo-open"
                          onClick={() =>
                            openViewer(
                              [
                                { src: sources[slot.path] || slot.src, alt: "Старое фото" },
                                { src: selectedCandidate.src, alt: "Новое фото" },
                              ],
                              0,
                            )
                          }
                          aria-label="Открыть старое фото"
                        >
                          <img src={sources[slot.path] || slot.src} alt="Старое фото" />
                        </button>
                        <figcaption>Старое</figcaption>
                      </figure>
                      <figure>
                        <button
                          type="button"
                          className="photo-open"
                          onClick={() =>
                            openViewer(
                              [
                                { src: sources[slot.path] || slot.src, alt: "Старое фото" },
                                { src: selectedCandidate.src, alt: "Новое фото" },
                              ],
                              1,
                            )
                          }
                          aria-label="Открыть новое фото"
                        >
                          <img src={selectedCandidate.src} alt="Новое фото" />
                        </button>
                        <figcaption>Новое</figcaption>
                      </figure>
                    </div>
                    <div className="mod-photo-actions">
                      <button className="btn btn-outline" type="button" disabled={pending !== ""} onClick={() => setConfirmPath(null)}>
                        Отмена
                      </button>
                      <button className="btn btn-rose" type="button" disabled={pending !== ""} onClick={() => replace(slot.path)}>
                        {pending === `put:${slot.path}` ? "Меняем…" : "Да, заменить"}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </article>
          );
        })}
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
      {viewer ? (
        <PhotoViewer
          photos={viewer.photos}
          index={viewer.index}
          mark="none"
          onIndex={(index) => setViewer((current) => (current ? { ...current, index } : current))}
          onClose={() => setViewer(null)}
        />
      ) : null}
    </div>
  );
}
