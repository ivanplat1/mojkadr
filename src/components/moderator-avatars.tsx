"use client";

import { useState } from "react";

import { PhotoViewer, type ViewerPhoto } from "@/components/photo-viewer";

export type ModeratorAvatarItem = {
  id: string;
  label: string;
  createdAt: string;
  src: string;
};

const ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";

export function ModeratorAvatars({ initial, max }: { initial: ModeratorAvatarItem[]; max: number }) {
  const [avatars, setAvatars] = useState(initial);
  const [pending, setPending] = useState("");
  const [message, setMessage] = useState("");
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  const photos: ViewerPhoto[] = avatars.map((item) => ({ src: item.src, alt: item.label }));

  async function upload(file: File | null) {
    if (!file) return;
    setPending("upload");
    setMessage("");
    try {
      const data = new FormData();
      data.set("file", file, file.name);
      data.set("label", file.name);
      const response = await fetch("/api/moderator/avatars", { method: "POST", body: data });
      const payload = (await response.json().catch(() => null)) as
        | { message?: string; avatar?: ModeratorAvatarItem }
        | null;
      if (!response.ok || !payload?.avatar) {
        setMessage(payload?.message || "Не получилось загрузить аватар.");
        return;
      }
      setAvatars((current) => [payload.avatar!, ...current]);
      setMessage("Аватар добавлен в каталог.");
    } catch {
      setMessage("Не получилось загрузить аватар.");
    } finally {
      setPending("");
    }
  }

  async function remove(id: string, label: string) {
    if (!window.confirm(`Удалить аватар «${label}»?`)) return;
    setPending(`del:${id}`);
    setMessage("");
    try {
      const response = await fetch(`/api/moderator/avatars/${encodeURIComponent(id)}`, { method: "DELETE" });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setMessage(payload?.message || "Не получилось удалить.");
        return;
      }
      setAvatars((current) => current.filter((item) => item.id !== id));
      setViewerIndex(null);
      setMessage("Аватар удалён.");
    } catch {
      setMessage("Не получилось удалить.");
    } finally {
      setPending("");
    }
  }

  return (
    <div className="mod-avatars">
      <div className="mod-avatars-toolbar">
        <p className="mod-note">
          Каталог лиц для перегенерации примеров. Сейчас {avatars.length} из {max}.
        </p>
        <label className="mod-source-pick">
          <input
            type="file"
            accept={ACCEPT}
            disabled={pending !== ""}
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              event.target.value = "";
              void upload(file);
            }}
          />
          <span className="btn btn-rose">{pending === "upload" ? "Загружаем…" : "Загрузить аватар"}</span>
        </label>
      </div>

      {avatars.length === 0 ? (
        <p className="mod-note">Пока пусто — загрузите первое фото лица или сцены.</p>
      ) : (
        <ul className="mod-avatar-grid">
          {avatars.map((item, index) => (
            <li key={item.id} className="mod-avatar-card">
              <button
                type="button"
                className="photo-open"
                onClick={() => setViewerIndex(index)}
                aria-label={`Открыть «${item.label}»`}
              >
                <img src={item.src} alt={item.label} />
              </button>
              <div className="mod-avatar-meta">
                <span className="mod-avatar-label" title={item.label}>
                  {item.label}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={pending !== ""}
                  onClick={() => remove(item.id, item.label)}
                >
                  {pending === `del:${item.id}` ? "…" : "Удалить"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {message ? <p className="mod-note">{message}</p> : null}

      {viewerIndex !== null ? (
        <PhotoViewer
          photos={photos}
          index={viewerIndex}
          mark="none"
          onIndex={setViewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      ) : null}
    </div>
  );
}
