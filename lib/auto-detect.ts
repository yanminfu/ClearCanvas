import { detectWatermarkRegions } from './auto-detect-core';

export type DetectStroke = { points: { x: number; y: number }[]; size: number };

export async function detectWatermarkStrokes(image: HTMLCanvasElement, relaxed = false): Promise<DetectStroke[]> {
  const max = 1200;
  const scale = Math.min(1, max / Math.max(image.width, image.height));
  const w = Math.max(1, Math.round(image.width * scale));
  const h = Math.max(1, Math.round(image.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(image, 0, 0, w, h);

  const boxes = detectWatermarkRegions(ctx.getImageData(0, 0, w, h).data, w, h, { relaxed });
  const sx = image.width / w;
  const sy = image.height / h;

  return boxes.map((box) => {
    const x = Math.max(0, (box.x - 1) * sx);
    const y = Math.max(0, (box.y - 1) * sy);
    const bw = Math.min(image.width - x, (box.w + 2) * sx);
    const bh = Math.min(image.height - y, (box.h + 2) * sy);
    const horizontal = bw >= bh;
    const size = Math.max(3, Math.min(horizontal ? bh : bw, Math.max(bw, bh)));
    const points = horizontal
      ? [{ x, y: y + bh / 2 }, { x: x + bw, y: y + bh / 2 }]
      : [{ x: x + bw / 2, y }, { x: x + bw / 2, y: y + bh }];
    return { points, size };
  });
}
