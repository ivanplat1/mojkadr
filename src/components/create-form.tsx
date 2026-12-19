"use client";

import { useEffect, useState, type DragEvent, type FormEvent } from "react";

import { useCreateAge } from "@/components/create-age-scope";
import { peopleCountMessage, validateUpload } from "@/lib/input";
import { AGE_MAX, AGE_MIN, parseRefinement, splitAgeInput, WISH_EXAMPLES, WISH_MAX } from "@/lib/refinements";
import { formatTokens } from "@/lib/words";

type Preview = { url: string; name: string };

const MAX_PHOTO_SIDE = 1600;

function isHeic(file: File): boolean {
  const name = file.name.toLowerCase();
  return file.type === "image/heic" || file.type === "image/heif" || name.endsWith(".heic") || name.endsWith(".heif");
}

/** Two full phone photos are enough to drop the request before it reaches the model. */
async function preparePhoto(file: File): Promise<File> {
  if (isHeic(file)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob) return file;
    const base = file.name.replace(/\.[^.]+$/, "").slice(0, 80) || "photo";
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export function CreateForm(props: {
  templateSlug: string;
  mode: "trial" | "set" | "photo";
  min: number;
  max: number;
  submitLabel: string;
  crossBorder?: boolean;
  proChoice?: { base: number; pro: number; balance: number };
  frameChoice?: {
    min: number;
    max: number;
    initial: number;
    baseEach: number;
    proEach: number;
    balance: number;
  };
  shotChoice?: {
    shots: { id: string; title: string }[];
    initial: string;
  };
  askAge?: boolean;
  askSceneAge?: boolean;
}) {
  const askAge = props.askAge !== false;
  const [shotCount, setShotCount] = useState(props.frameChoice?.initial ?? 6);
  const [shotId, setShotId] = useState(props.shotChoice?.initial ?? props.shotChoice?.shots[0]?.id ?? "");
  const [pro, setPro] = useState(false);
  const frameCost = props.frameChoice ? shotCount * (pro ? props.frameChoice.proEach : props.frameChoice.baseEach) : null;
  const proCost = props.frameChoice ? shotCount * props.frameChoice.proEach : props.proChoice && pro ? props.proChoice.pro : null;
  const balance = props.frameChoice?.balance ?? props.proChoice?.balance ?? 0;
  const short = frameCost !== null ? balance < frameCost : Boolean(props.proChoice && proCost !== null && props.proChoice.balance < proCost);
  const buttonLabel =
    props.frameChoice && frameCost !== null
      ? short
        ? `Нужно ${formatTokens(frameCost)}, на балансе ${formatTokens(balance)}`
        : `Списать ${formatTokens(frameCost)} и собрать ${shotCount} фото`
      : !props.proChoice || !pro
        ? props.submitLabel
        : short
          ? `Нужно ${formatTokens(props.proChoice.pro)}, на балансе ${formatTokens(props.proChoice.balance)}`
          : `Списать ${formatTokens(props.proChoice.pro)} и собрать фото`;
  const [age, setAge] = useState("");
  const ageScope = useCreateAge();
  const [wish, setWish] = useState("");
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
    const chosen = Array.from(files ?? []);
    setPreviews((current) => {
      for (const preview of current) URL.revokeObjectURL(preview.url);
      return chosen.map((file) => ({
        url: URL.createObjectURL(file),
        name: file.name,
      }));
    });
    setError(chosen.length > props.max ? peopleCountMessage(chosen.length, { min: props.min, max: props.max }) : null);
  }

  function handleDrag(event: DragEvent<HTMLLabelElement>, state: boolean) {
    event.preventDefault();
    setDragging(state);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const original = data.getAll("photos").filter((item): item is File => item instanceof File && item.size > 0);
    const refine = parseRefinement(askAge ? age : "", false, wish);
    if ("error" in refine) {
      setError(refine.error);
      return;
    }
    if (askAge && props.askSceneAge && refine.age === undefined) {
      setError("Укажите возраст целым числом.");
      return;
    }
    setPending(true);
    setError(null);
    const prepared = await Promise.all(original.map((file) => preparePhoto(file)));
    data.delete("photos");
    for (const file of prepared) data.append("photos", file, file.name);
    const files = prepared.map((file) => ({ name: file.name, type: file.type, size: file.size }));
    const problem = validateUpload(files, { min: props.min, max: props.max }, data.get("consent") === "on");
    if (problem) {
      setPending(false);
      setError(problem);
      return;
    }
    data.set("age", askAge ? age : "");
    data.set("wish", wish);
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
          {props.min === props.max && props.max > 1
            ? `Выберите ровно ${props.max} фото или перетащите сюда`
            : props.max > 1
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

      <fieldset className="refine-box">
        <legend>
          <strong>Уточнения</strong>
          <span>Бесплатно, на цену не влияют</span>
        </legend>
        {askAge ? (
          <label className="refine-age">
            <span className="refine-label">
              Возраст
              <span>{props.askSceneAge ? "Обязательно" : "Необязательно"}</span>
            </span>
            <input
              name="age"
              className="field-input age-input"
              inputMode="numeric"
              autoComplete="off"
              min={AGE_MIN}
              max={AGE_MAX}
              maxLength={3}
              required={props.askSceneAge}
              value={age}
              placeholder={props.askSceneAge ? "Число на кадре" : "Как на фото"}
              onChange={(event) => {
                const split = splitAgeInput(event.target.value);
                setAge(split.age);
                const parsed = parseRefinement(split.age, false, "");
                ageScope?.setAge("error" in parsed ? undefined : parsed.age);
                if (!split.extra) return;
                setWish((current) => {
                  if (current.includes(split.extra)) return current;
                  const next = current.trim() ? `${current.trim()}, ${split.extra}` : split.extra;
                  return next.slice(0, WISH_MAX);
                });
              }}
            />
            <span className="refine-hint">
              {props.askSceneAge
                ? `От ${AGE_MIN} до ${AGE_MAX} лет. Это целое число появится на кадре.`
                : `От ${AGE_MIN} до ${AGE_MAX} лет. Пустое поле оставляет возраст как на фото.`}
            </span>
          </label>
        ) : null}
        <label className="refine-wish">
          <span className="refine-label">
            Пожелание
            <span>
              {wish.length}/{WISH_MAX}
            </span>
          </span>
          <textarea
            name="wish"
            className="field-input"
            maxLength={WISH_MAX}
            rows={2}
            value={wish}
            placeholder="Например: волосы в пучок, серьги кольцами"
            onChange={(event) => setWish(event.target.value.slice(0, WISH_MAX))}
          />
        </label>
        <div className="wish-examples">
          {WISH_EXAMPLES.map((example) => {
            const base = wish.trim();
            const next = base ? `${base}, ${example}` : example;
            const fits = !base.includes(example) && next.length <= WISH_MAX;
            return (
              <button
                key={example}
                type="button"
                disabled={!fits}
                onClick={() => setWish(next.slice(0, WISH_MAX))}
              >
                {example}
              </button>
            );
          })}
        </div>
      </fieldset>

      {props.frameChoice ? (
        <label className="frame-count" htmlFor="shot-count">
          <span>
            <strong>Число кадров</strong>
            <span>
              От {props.frameChoice.min} до {props.frameChoice.max} · {formatTokens(props.frameChoice.baseEach)} за кадр
            </span>
          </span>
          <select
            id="shot-count"
            name="shotCount"
            className="field-input"
            value={shotCount}
            onChange={(event) => setShotCount(Number(event.target.value))}
          >
            {Array.from({ length: props.frameChoice.max - props.frameChoice.min + 1 }, (_, index) => props.frameChoice!.min + index).map(
              (count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ),
            )}
          </select>
        </label>
      ) : null}

      {props.shotChoice ? (
        <label className="frame-count shot-pick" htmlFor="shot-id">
          <span>
            <strong>Какой кадр собрать</strong>
            <span>Один кадр из серии, цена как у одного фото</span>
          </span>
          <select
            id="shot-id"
            name="shotId"
            className="field-input"
            value={shotId}
            onChange={(event) => setShotId(event.target.value)}
          >
            {props.shotChoice.shots.map((shot) => (
              <option key={shot.id} value={shot.id}>
                {shot.title}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {props.frameChoice || props.proChoice ? (
        <label className="quality-switch">
          <input name="pro" type="checkbox" checked={pro} onChange={(event) => setPro(event.target.checked)} />
          <span className="quality-track" aria-hidden="true" />
          <span>
            <strong>Pro-качество</strong>
            <span>
              Nano Banana Pro ·{" "}
              {props.frameChoice
                ? `${formatTokens(shotCount * props.frameChoice.proEach)} вместо ${formatTokens(shotCount * props.frameChoice.baseEach)}`
                : `${formatTokens(props.proChoice!.pro)} вместо ${formatTokens(props.proChoice!.base)}`}
            </span>
          </span>
        </label>
      ) : null}

      <label className="consent-row">
        <input name="consent" type="checkbox" required />
        <span>
          Подтверждаю, что лица, изображённые на фотографии, дали согласие на обработку изображения в целях создания
          выбранного образа. Если на фотографии изображён несовершеннолетний, настоящей отметкой подтверждаю
          правомерность загрузки и несу ответственность за предоставленные материалы.{" "}
          <a href="/privacy">Как обращаемся с фото</a>
          {" · "}
          <a href="/offer">Оферта</a>
        </span>
      </label>

      {props.crossBorder ? (
        <>
          <label className="consent-row">
            <input name="offer" type="checkbox" required />
            <span>
              Принимаю <a href="/offer">оферту</a> и{" "}
              <a href="/legal/consent">согласие на обработку персональных данных</a>.
            </span>
          </label>
          <label className="consent-row">
            <input name="transfer" type="checkbox" required />
            <span>
              Соглашаюсь на трансграничную передачу фото в США: fal.ai (Features &amp; Labels, Inc.) и Google LLC,
              только чтобы собрать выбранный кадр.{" "}
              <a href="/legal/cross-border">Текст согласия</a>
            </span>
          </label>
        </>
      ) : null}

      {error ? (
        <div className="alert alert-error">
          <p>{error}</p>
        </div>
      ) : null}

      <button className="btn btn-rose btn-lg" type="submit" disabled={pending || short}>
        {pending ? "Собираем кадр…" : buttonLabel}
      </button>
    </form>
  );
}
