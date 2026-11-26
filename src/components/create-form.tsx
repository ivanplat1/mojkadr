"use client";

import { useEffect, useState, type FormEvent } from "react";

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
    <form className="form" onSubmit={onSubmit}>
      <input type="hidden" name="templateSlug" value={props.templateSlug} />
      <input type="hidden" name="mode" value={props.mode} />
      <label className="field">
        <span>{props.max > 1 ? "Фото людей в кадре" : "Ваше фото"}</span>
        <input
          name="photos"
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif"
          multiple={props.max > 1}
          required
          onChange={(event) => onFiles(event.target.files)}
        />
      </label>
      {previews.length > 0 ? (
        <div className="previews">
          {previews.map((preview) => (
            <img key={preview.url} src={preview.url} alt={preview.name} />
          ))}
        </div>
      ) : null}
      <p className="muted">HEIC с айфона принимается. В этой версии пиксели проверяются и сразу выбрасываются.</p>
      <label className="check">
        <input name="consent" type="checkbox" required />
        <span>
          Люди на фото согласны, что я загружаю снимок. В прототипе он не сохраняется и не уходит в нейросеть.{" "}
          <a href="/privacy">Как обращаемся с фото</a>
        </span>
      </label>
      {error ? <p className="error">{error}</p> : null}
      <button className="button" type="submit" disabled={pending}>
        {pending ? "Собираем кадр…" : props.submitLabel}
      </button>
    </form>
  );
}
