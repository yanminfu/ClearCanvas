import test from 'node:test';
import assert from 'node:assert/strict';
import { detectWatermarkRegions } from '../lib/auto-detect-core';

function makeImage(w: number, h: number, bg = 215) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = bg;
    data[i * 4 + 1] = bg;
    data[i * 4 + 2] = bg;
    data[i * 4 + 3] = 255;
  }
  return data;
}

function drawRect(data: Uint8ClampedArray, w: number, x: number, y: number, rw: number, rh: number, value: number) {
  for (let yy = y; yy < y + rh; yy++) {
    for (let xx = x; xx < x + rw; xx++) {
      const p = (yy * w + xx) * 4;
      data[p] = value;
      data[p + 1] = value;
      data[p + 2] = value;
    }
  }
}

function drawH(data: Uint8ClampedArray, w: number, x: number, y: number, size: number, value: number) {
  drawRect(data, w, x, y, 3, size, value);
  drawRect(data, w, x + size - 3, y, 3, size, value);
  drawRect(data, w, x, y + Math.round(size / 2) - 1, size, 3, value);
}

test('flat image yields no regions', () => {
  const data = makeImage(120, 80);
  assert.deepEqual(detectWatermarkRegions(data, 120, 80), []);
});

test('a low-contrast curve is not treated as a text mark', () => {
  const w = 180;
  const h = 80;
  const data = makeImage(w, h);
  for (let x = 10; x < 170; x++) {
    const y = Math.round(40 + 16 * Math.sin(x / 12));
    drawRect(data, w, x, y, 1, 2, 190);
  }
  assert.deepEqual(detectWatermarkRegions(data, w, h), []);
});

test('three aligned low-contrast letter marks are detected as one region', () => {
  const w = 200;
  const h = 200;
  const data = makeImage(w, h);
  drawH(data, w, 25, 80, 30, 185);
  drawH(data, w, 75, 80, 30, 185);
  drawH(data, w, 125, 80, 30, 185);
  const boxes = detectWatermarkRegions(data, w, h);
  assert.ok(boxes.length >= 1);
  const box = boxes[0];
  assert.ok(box.x <= 30 && box.x + box.w >= 150);
  assert.ok(box.y <= 85 && box.y + box.h >= 105);
});

test('unrelated dark patches are ignored', () => {
  const w = 180;
  const h = 90;
  const data = makeImage(w, h);
  drawRect(data, w, 20, 20, 30, 20, 175);
  drawRect(data, w, 90, 50, 40, 26, 160);
  assert.deepEqual(detectWatermarkRegions(data, w, h), []);
});

test('wide aligned decorative strokes are not treated as text', () => {
  const w = 220;
  const h = 200;
  const data = makeImage(w, h);
  drawRect(data, w, 20, 80, 55, 14, 185);
  drawRect(data, w, 90, 80, 55, 14, 185);
  drawRect(data, w, 160, 80, 45, 14, 185);
  assert.deepEqual(detectWatermarkRegions(data, w, h), []);
});
