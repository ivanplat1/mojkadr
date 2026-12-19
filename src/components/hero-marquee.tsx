"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { marqueeSpeed, wrapMarqueeOffset } from "@/lib/hero-marquee";

export function HeroMarquee({ children }: { children: ReactNode }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const track = trackRef.current;
    if (!wrap || !track) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let offset = 0;
    let ratio: number | null = null;
    let frame = 0;
    let last = performance.now();
    let halfWidth = track.scrollWidth / 2;

    const measure = () => {
      halfWidth = track.scrollWidth / 2;
      offset = wrapMarqueeOffset(offset, halfWidth);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const box = wrap.getBoundingClientRect();
      if (box.width <= 0) return;
      ratio = (event.clientX - box.left) / box.width;
    };

    const onPointerLeave = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      ratio = null;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const speed = marqueeSpeed(ratio, halfWidth, motion.matches);
      offset = wrapMarqueeOffset(offset + speed * dt, halfWidth);
      track.style.transform = `translateX(${offset}px)`;
      frame = window.requestAnimationFrame(tick);
    };

    track.classList.add("is-driven");
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    wrap.addEventListener("pointermove", onPointerMove);
    wrap.addEventListener("pointerleave", onPointerLeave);
    frame = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      wrap.removeEventListener("pointermove", onPointerMove);
      wrap.removeEventListener("pointerleave", onPointerLeave);
      track.classList.remove("is-driven");
      track.style.transform = "";
    };
  }, []);

  return (
    <div ref={wrapRef} className="hero-marquee" aria-label="Главные тренды">
      <div ref={trackRef} className="hero-marquee-track">
        {children}
      </div>
    </div>
  );
}
