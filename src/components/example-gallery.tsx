"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import { PhotoMark } from "@/components/template-artwork";
import type { GalleryExample } from "@/lib/gallery-examples";

const ZOOMS = [1, 1.5, 2, 3];

type Props = {
  examples: GalleryExample[];
};

export function ExampleGallery({ examples }: Props) {
  const [active, setActive] = useState<GalleryExample | null>(null);
  const [full, setFull] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  function open(example: GalleryExample) {
    setActive(example);
    setFull(false);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function close() {
    setActive(null);
  }

  function changeZoom(next: number) {
    const clamped = Math.min(ZOOMS[ZOOMS.length - 1], Math.max(ZOOMS[0], next));
    setZoom(clamped);
    if (clamped === 1) setPan({ x: 0, y: 0 });
  }

  useEffect(() => {
    if (!active) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
      if (event.key === "+" || event.key === "=") changeZoom(zoom + 0.5);
      if (event.key === "-" || event.key === "_") changeZoom(zoom - 0.5);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, zoom]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !active) return;
    function onWheel(event: WheelEvent) {
      event.preventDefault();
      changeZoom(zoom + (event.deltaY < 0 ? 0.5 : -0.5));
    }
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [active, zoom]);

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
    if (zoom <= 1) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    setPan(
      clamp(
        { x: drag.panX + event.clientX - drag.x, y: drag.panY + event.clientY - drag.y },
        zoom,
      ),
    );
  }

  function onPointerUp() {
    dragRef.current = null;
  }

  return (
    <>
      <div className="gallery-grid">
        {examples.map((example) => (
          <article className="gallery-card" key={example.slug}>
            <button className="example-photo" type="button" onClick={() => open(example)}>
              <span className="example-photo-frame">
                <img
                  className="gallery-card-img"
                  src={example.image}
                  alt={example.title}
                  style={{ objectPosition: example.imagePosition }}
                />
                <PhotoMark faint />
              </span>
            </button>
            <div className="gallery-card-body">
              <h3>
                <Link href={`/templates/${example.slug}`}>{example.title}</Link>
              </h3>
              <div className="gallery-card-meta">
                <span>Готовый кадр</span>
              </div>
            </div>
          </article>
        ))}
      </div>

      {active ? (
        <div className={full ? "example-viewer example-viewer-full" : "example-viewer"}>
          <button className="example-viewer-backdrop" type="button" aria-label="Закрыть просмотр" onClick={close} />
          <div
            className="example-viewer-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="example-viewer-title"
          >
            <div
              ref={stageRef}
              className={zoom > 1 ? "example-stage example-stage-grab" : "example-stage"}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onDoubleClick={() => changeZoom(zoom === 1 ? 2 : 1)}
            >
              <div
                className="example-frame"
                style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
              >
                <img
                  src={active.image}
                  alt={active.title}
                  draggable={false}
                  style={{ objectPosition: active.imagePosition }}
                />
                <PhotoMark faint />
              </div>
            </div>
            <div className="example-toolbar">
              <h2 id="example-viewer-title">{active.title}</h2>
              <div className="example-toolbar-actions">
                <button type="button" onClick={() => changeZoom(zoom - 0.5)} disabled={zoom <= 1}>
                  −
                </button>
                <span>{Math.round(zoom * 100)}%</span>
                <button type="button" onClick={() => changeZoom(zoom + 0.5)} disabled={zoom >= 3}>
                  +
                </button>
                <button type="button" onClick={() => setFull((value) => !value)}>
                  {full ? "На часть экрана" : "На весь экран"}
                </button>
                <Link href={`/templates/${active.slug}`}>Открыть образ</Link>
                <button type="button" onClick={close}>
                  Закрыть
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
