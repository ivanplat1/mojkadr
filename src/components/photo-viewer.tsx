"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";

import { PhotoMark } from "@/components/template-artwork";

const ZOOMS = [1, 1.5, 2, 3];

export type ViewerPhoto = {
  src: string;
  alt: string;
  position?: string;
  shotId?: string;
};

type Props = {
  photos: ViewerPhoto[];
  index: number;
  mark: "tile" | "none";
  onIndex: (index: number) => void;
  onClose: () => void;
  /** Opens the same look so it can be assembled again. */
  repeatHref?: string;
  /** Removes the current frame after the viewer has asked for confirmation. */
  onDelete?: (index: number) => Promise<void>;
};

export function PhotoViewer({ photos, index, mark, onIndex, onClose, repeatHref, onDelete }: Props) {
  const photo = photos[index];
  const [zoom, setZoom] = useState(1);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number; lastX: number; lastY: number } | null>(null);
  const tapRef = useRef(true);
  const downTargetRef = useRef<EventTarget | null>(null);
  const many = photos.length > 1;

  function changeZoom(next: number) {
    const clamped = Math.min(ZOOMS[ZOOMS.length - 1], Math.max(ZOOMS[0], next));
    setZoom(clamped);
    if (clamped === 1) setPan({ x: 0, y: 0 });
  }

  function step(delta: number) {
    if (!many) return;
    const next = (index + delta + photos.length) % photos.length;
    onIndex(next);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRemoveError(null);
  }

  async function removeFrame() {
    if (!onDelete || removing || !photo) return;
    const name = photo.alt.trim() || "этот кадр";
    if (!window.confirm(`Удалить кадр «${name}»? Вернуть его будет нельзя.`)) return;
    setRemoving(true);
    setRemoveError(null);
    try {
      await onDelete(index);
    } catch (error) {
      setRemoveError(error instanceof Error ? error.message : "Не получилось удалить кадр.");
    } finally {
      setRemoving(false);
    }
  }

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    const viewport = window.visualViewport;
    if (!root) return;
    const frame = root;
    const narrow = window.matchMedia("(max-width: 640px)");
    function place() {
      if (!narrow.matches || !viewport) {
        frame.style.top = "";
        frame.style.left = "";
        frame.style.width = "";
        frame.style.height = "";
        return;
      }
      frame.style.top = `${viewport.offsetTop}px`;
      frame.style.left = `${viewport.offsetLeft}px`;
      frame.style.width = `${viewport.width}px`;
      frame.style.height = `${viewport.height}px`;
    }
    place();
    narrow.addEventListener("change", place);
    viewport?.addEventListener("resize", place);
    viewport?.addEventListener("scroll", place);
    return () => {
      narrow.removeEventListener("change", place);
      viewport?.removeEventListener("resize", place);
      viewport?.removeEventListener("scroll", place);
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") step(1);
      if (event.key === "ArrowLeft") step(-1);
      if (event.key === "+" || event.key === "=") changeZoom(zoom + 0.5);
      if (event.key === "-" || event.key === "_") changeZoom(zoom - 0.5);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, zoom, photos.length]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    function onWheel(event: WheelEvent) {
      event.preventDefault();
      changeZoom(zoom + (event.deltaY < 0 ? 0.5 : -0.5));
    }
    function keepTouch(event: TouchEvent) {
      if (window.matchMedia("(max-width: 640px)").matches) event.preventDefault();
    }
    stage.addEventListener("wheel", onWheel, { passive: false });
    stage.addEventListener("touchstart", keepTouch, { passive: false });
    stage.addEventListener("touchmove", keepTouch, { passive: false });
    return () => {
      stage.removeEventListener("wheel", onWheel);
      stage.removeEventListener("touchstart", keepTouch);
      stage.removeEventListener("touchmove", keepTouch);
    };
  }, [zoom, index]);

  function clamp(next: { x: number; y: number }, scale: number) {
    const stage = stageRef.current;
    if (!stage || scale <= 1) return { x: 0, y: 0 };
    const maxX = ((scale - 1) * stage.clientWidth) / 2;
    const maxY = ((scale - 1) * stage.clientHeight) / 2;
    return {
      x: Math.max(-maxX, Math.min(maxX, next.x)),
      y: Math.max(-maxY, Math.min(maxY, next.y)),
    };
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      panX: pan.x,
      panY: pan.y,
      lastX: event.clientX,
      lastY: event.clientY,
    };
    setDragging(true);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    if (Math.abs(event.clientX - drag.x) > 10 || Math.abs(event.clientY - drag.y) > 10) tapRef.current = false;
    if (zoom > 1) {
      setPan(
        clamp(
          { x: drag.panX + event.clientX - drag.x, y: drag.panY + event.clientY - drag.y },
          zoom,
        ),
      );
      return;
    }
    if (many && window.matchMedia("(max-width: 640px)").matches) setDragX(event.clientX - drag.x);
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragging(false);
    if (!drag || zoom > 1) return;
    const dx = drag.lastX - drag.x;
    const dy = drag.lastY - drag.y;
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) tapRef.current = false;
    const narrow = window.matchMedia("(max-width: 640px)").matches;
    const minSwipe = narrow ? 36 : 70;
    if (many && Math.abs(dx) > minSwipe && Math.abs(dx) > Math.abs(dy)) {
      setDragX(0);
      step(dx < 0 ? 1 : -1);
      return;
    }
    if (narrow) requestAnimationFrame(() => setDragX(0));
    else setDragX(0);
  }

  function onRootPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    tapRef.current = true;
    downTargetRef.current = event.target;
  }

  function onRootPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const tap = tapRef.current;
    const origin = downTargetRef.current;
    tapRef.current = true;
    downTargetRef.current = null;
    if (!tap) return;
    if (origin instanceof Element && origin.closest(".lightbox-frame, .lightbox-arrow, .lightbox-close, .lightbox-tools")) return;
    const swallow = (click: Event) => {
      click.preventDefault();
      click.stopPropagation();
    };
    document.addEventListener("click", swallow, true);
    window.setTimeout(() => document.removeEventListener("click", swallow, true), 500);
    onClose();
  }

  if (!photo || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={rootRef}
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={photo.alt}
      onPointerDown={onRootPointerDown}
      onPointerUp={onRootPointerUp}
    >
      <button className="lightbox-backdrop" type="button" aria-label="Закрыть просмотр" onClick={onClose} />
      {many ? (
        <button className="lightbox-arrow lightbox-arrow-prev" type="button" aria-label="Предыдущее фото" onClick={() => step(-1)}>
          ‹
        </button>
      ) : null}
      <div
        ref={stageRef}
        className={zoom > 1 ? "lightbox-stage lightbox-stage-grab" : "lightbox-stage"}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={() => changeZoom(zoom === 1 ? 2 : 1)}
      >
        <div
          className={dragging ? "lightbox-frame lightbox-frame-dragging" : "lightbox-frame"}
          style={{ transform: `translate(${pan.x + dragX}px, ${pan.y}px) scale(${zoom})` }}
        >
          <img src={photo.src} alt={photo.alt} draggable={false} style={{ objectPosition: photo.position ?? "center 18%" }} />
          {mark === "tile" ? <PhotoMark /> : null}
        </div>
      </div>
      {many ? (
        <button className="lightbox-arrow lightbox-arrow-next" type="button" aria-label="Следующее фото" onClick={() => step(1)}>
          ›
        </button>
      ) : null}
      <button className="lightbox-close" type="button" aria-label="Закрыть" onClick={onClose}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
      <div className="lightbox-bar">
        <p className="lightbox-caption">
          <span className="lightbox-caption-name">{photo.alt}</span>
          {many ? <span className="lightbox-caption-count">{index + 1} / {photos.length}</span> : null}
        </p>
        <div className="lightbox-tools">
          <a className="lightbox-download" href={downloadHref(photo)} download={downloadName(photo.alt, photo.src, index + 1)}>
            Скачать
          </a>
          <button type="button" aria-label="Отдалить" onClick={() => changeZoom(zoom - 0.5)} disabled={zoom <= 1}>
            <Loupe minus />
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button type="button" aria-label="Приблизить" onClick={() => changeZoom(zoom + 0.5)} disabled={zoom >= 3}>
            <Loupe />
          </button>
          {repeatHref ? (
            <a className="lightbox-repeat" href={repeatHref}>
              Повторить
            </a>
          ) : null}
          {onDelete ? (
            <button className="lightbox-delete" type="button" onClick={removeFrame} disabled={removing}>
              {removing ? "Удаляем…" : "Удалить"}
            </button>
          ) : null}
        </div>
        {removeError ? <p className="lightbox-remove-error">{removeError}</p> : null}
      </div>
    </div>,
    document.body,
  );
}

function downloadHref(photo: ViewerPhoto): string {
  if (!photo.src.startsWith("/api/jobs/") || photo.src.includes("download=1")) return photo.src;
  return `${photo.src}${photo.src.includes("?") ? "&" : "?"}download=1`;
}

function downloadName(alt: string, src: string, number: number): string {
  const base = alt.replace(/[^\p{L}\p{N} _.-]+/gu, "").replace(/\s+/g, " ").trim().slice(0, 60) || "МойКадр";
  const ext = src.split("?")[0].split(".").pop()?.toLowerCase();
  const suffix = ext === "png" || ext === "webp" || ext === "svg" ? ext : "jpg";
  return `${base} ${number}.${suffix}`;
}

function Loupe({ minus = false }: { minus?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10" cy="10" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M14.5 14.5 L20 20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M7.2 10 H12.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      {minus ? null : <path d="M10 7.2 V12.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}
    </svg>
  );
}
