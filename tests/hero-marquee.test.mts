import assert from "node:assert/strict";
import { test } from "node:test";

import {
  MARQUEE_BROWSE_MAX_PX,
  MARQUEE_LOOP_SECONDS,
  marqueeAutoSpeed,
  marqueeSpeed,
  wrapMarqueeOffset,
} from "../src/lib/hero-marquee.ts";

test("без курсора карусель едет сама, при reduced motion стоит", () => {
  const half = 5200;
  assert.equal(MARQUEE_LOOP_SECONDS, 104);
  assert.equal(marqueeAutoSpeed(half), half / MARQUEE_LOOP_SECONDS);
  assert.equal(marqueeSpeed(null, half, false), -half / MARQUEE_LOOP_SECONDS);
  assert.equal(marqueeSpeed(null, half, true), 0);
});

test("курсор в центре останавливает карусель", () => {
  assert.equal(marqueeSpeed(0.5, 5200, false), 0);
  assert.equal(marqueeSpeed(0.38, 5200, false), 0);
  assert.equal(marqueeSpeed(0.62, 5200, false), 0);
});

test("курсор слева листает назад, справа — вперёд, у края быстрее", () => {
  const leftInner = marqueeSpeed(0.3, 5200, false);
  const leftEdge = marqueeSpeed(0, 5200, false);
  const rightInner = marqueeSpeed(0.7, 5200, false);
  const rightEdge = marqueeSpeed(1, 5200, false);
  assert.ok(leftInner > 0);
  assert.ok(leftEdge > leftInner);
  assert.equal(leftEdge, MARQUEE_BROWSE_MAX_PX);
  assert.ok(rightInner < 0);
  assert.ok(rightEdge < rightInner);
  assert.equal(rightEdge, -MARQUEE_BROWSE_MAX_PX);
});

test("смещение ленты зацикливается на половине ширины", () => {
  assert.equal(wrapMarqueeOffset(-100, 1000), -100);
  assert.equal(wrapMarqueeOffset(-1100, 1000), -100);
  assert.equal(wrapMarqueeOffset(50, 1000), -950);
});
