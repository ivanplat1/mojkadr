"use client";

import { useEffect, useState, type DragEvent, type FormEvent } from "react";

import { validateUpload } from "@/lib/input";

type Preview = { url: string; name: string };

export function CreateForm(props: {
  templateSlug: string;
  mode: "trial" | "set" | "photo";
  min: number;
  max: number;
  submitLabel: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [previews, setPreviews] = useState<Preview[]>([]);

  useEffect(() => {
    return () => {
      for (const preview of previews) URL.revokeObjectURL(preview.url);
    };
  }, [previews]);

  function onFiles(files: FileList | null) {
    setPreviews((current) => {
      for (const preview of current) URL.revokeObjectURL(preview.url);
      return Array.from(files ?? []).map((file) => ({
        url: URL.createObjectURL(file),
        name: file.name,
      }));
    });
    setError(null);
  }

  function handleDrag(event: DragEvent<HTMLLabelElement>, state: boolean) {
    event.preventDefault();
    setDragging(state);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const files = data
      .getAll("photos")
      .filter((item): item is File => item instanceof File && item.size > 0)
      .map((file) => ({ name: file.name, type: file.type, size: file.size }));
    const problem = validateUpload(files, { min: props.min, max: props.max }, data.get("consent") === "on");
    if (problem) {
      setError(problem);
      return;
    }

    setPending(true);
    setError(null);
    const response = await fetch("/api/jobs", { method: "POST", body: data });
    const payload = (await response.json().catch(() => null)) as { id?: string; message?: string } | null;
    if (!response.ok || !payload?.id) {
      setPending(false);
      setError(payload?.message ?? "Не получилось собрать кадр.");
      return;
    }
    window.location.href = `/g/${payload.id}`;
  }

  return (
    <form className="form-stack" onSubmit={onSubmit}>
      <input type="hidden" name="templateSlug" value={props.templateSlug} />
      <input type="hidden" name="mode" value={props.mode} />

      <label
        className={`dropzone${dragging ? " is-dragging" : ""}`}
        onDragOver={(event) => handleDrag(event, true)}
        onDragLeave={(event) => handleDrag(event, false)}
        onDrop={() => setDragging(false)}
      >
        <input
          name="photos"
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif"
          multiple={props.max > 1}
          required
          onChange={(event) => onFiles(event.target.files)}
        />
        <div className="dropzone-icon" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 16V4m0 0-4 4m4-4 4 4M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <p className="dropzone-title">
          {props.max > 1
            ? `Выберите от ${props.min} до ${props.max} фото или перетащите сюда`
            : "Перетащите своё фото сюда или выберите с устройства"}
        </p>
        <p className="dropzone-hint">JPG, PNG, WEBP или HEIC с iPhone · до 8 МБ</p>
      </label>

      {previews.length > 0 ? (
        <div className="previews-row">
          {previews.map((preview) => (
            <div key={preview.url} className="preview-item">
              <img src={preview.url} alt={preview.name} />
              <span>{preview.name}</span>
            </div>
          ))}
        </div>
      ) : null}

      <label className="consent-row">
        <input name="consent" type="checkbox" required />
        <span>
          Люди на фото согласны, что я загружаю снимок. В прототипе он не сохраняется и не уходит в нейросеть.{" "}
          <a href="/privacy">Как обращаемся с фото</a>
        </span>
      </label>

      {error ? (
        <div className="alert alert-error">
          <p>{error}</p>
        </div>
      ) : null}

      <button className="btn btn-rose btn-lg" type="submit" disabled={pending}>
        {pending ? "Собираем кадр…" : props.submitLabel}
      </button>
    </form>
  );
}
