import * as fs from 'fs';
import * as path from 'path';

import {
  alphaStats,
  contentBounds,
  contentOutsideCircle,
  createImage,
  crop,
  decodePng,
  drawOver,
  edgeColor,
  encodePng,
  grayscale,
  isAndroidHexColor,
  keyOut,
  mask,
  parseHexColor,
  probeImage,
  resize,
  sniffFormat,
  toHex,
} from '../image';
import { jpegHeader, logo, NAVY, RED, removeDir, tmpDir, writePng } from './fixtures';

describe('colors', () => {
  it('accepts only Android color lengths', () => {
    for (const ok of ['#FFF', '#FFFF', '#FFFFFF', '#80FFFFFF', '#0b1f3a']) expect(isAndroidHexColor(ok)).toBe(true);
    for (const bad of ['FFF', '#FFFFF', '#FFFFFFF', '#GGGGGG', 'white', 42, undefined]) expect(isAndroidHexColor(bad)).toBe(false);
  });

  it('parses #RGB, #RRGGBB and #AARRGGBB', () => {
    expect(parseHexColor('#0B1F3A')).toEqual({ r: 11, g: 31, b: 58, a: 255 });
    expect(parseHexColor('#fff')).toEqual({ r: 255, g: 255, b: 255, a: 255 });
    expect(parseHexColor('#800B1F3A')).toEqual({ r: 11, g: 31, b: 58, a: 128 });
    expect(toHex(NAVY)).toBe('#0B1F3A');
  });
});

describe('resize', () => {
  it('keeps solid colors exact when shrinking and enlarging', () => {
    const img = createImage(64, 64, RED);
    for (const size of [17, 32, 100]) {
      const out = resize(img, size, size);
      expect(out.width).toBe(size);
      expect(Array.from(out.data.slice(0, 4))).toEqual([RED.r, RED.g, RED.b, 255]);
      expect(Array.from(out.data.slice(-4))).toEqual([RED.r, RED.g, RED.b, 255]);
    }
  });

  it('does not darken edges against transparency (premultiplied alpha)', () => {
    const out = resize(logo(256), 37, 37);
    for (let i = 0; i < out.data.length; i += 4) {
      if (out.data[i + 3] > 0) {
        expect(out.data[i]).toBeGreaterThanOrEqual(RED.r - 1);
        expect(out.data[i + 1]).toBeLessThanOrEqual(RED.g + 1);
      }
    }
  });
});

describe('analysis', () => {
  it('finds content bounds and alpha stats', () => {
    const img = logo(100, { radius: 0.2 });
    const box = contentBounds(img)!;
    expect(box.x0).toBeGreaterThanOrEqual(29);
    expect(box.x1).toBeLessThanOrEqual(71);
    const st = alphaStats(img);
    expect(st.transparent).toBeGreaterThan(st.total / 2);
    expect(contentBounds(createImage(10, 10))).toBeNull();
  });

  it('measures artwork outside the safe zone', () => {
    expect(contentOutsideCircle(logo(200, { radius: 0.25 }), 0.3)).toBe(0);
    expect(contentOutsideCircle(logo(200, { radius: 0.45 }), 0.3)).toBeGreaterThan(0.3);
  });

  it('detects a uniform edge color', () => {
    const solid = edgeColor(logo(128, { bg: NAVY }));
    expect(solid.color).toEqual(NAVY);
    expect(solid.spread).toBe(0);
    const transparent = edgeColor(logo(128));
    expect(transparent.samples).toBe(0);
  });

  it('keys out a solid background', () => {
    const keyed = keyOut(logo(64, { bg: NAVY }), NAVY);
    expect(keyed.data[3]).toBe(0);
    const center = (32 * 64 + 32) * 4;
    expect(keyed.data[center + 3]).toBe(255);
  });

  it('makes grayscale with stretched contrast and kept alpha', () => {
    const g = grayscale(logo(64, { bg: NAVY }), { stretch: true });
    const center = (32 * 64 + 32) * 4;
    expect(g.data[center]).toBe(g.data[center + 1]);
    expect(g.data[center]).toBe(255);
    expect(g.data[0]).toBe(0);
    // single-tone artwork becomes white
    const single = grayscale(logo(32), { stretch: true });
    expect(single.data[(16 * 32 + 16) * 4]).toBe(255);
  });

  it('masks corners away', () => {
    const m = mask(createImage(64, 64, RED), 'circle');
    expect(m.data[3]).toBe(0);
    expect(m.data[(32 * 64 + 32) * 4 + 3]).toBe(255);
    const sq = mask(createImage(64, 64, RED), 'squircle');
    expect(sq.data[3]).toBe(0);
    expect(sq.data[(32 * 64 + 1) * 4 + 3]).toBeGreaterThan(200);
  });
});

function px(img: { width: number; data: Uint8Array }, x: number, y: number): number[] {
  const i = (y * img.width + x) * 4;
  return Array.from(img.data.slice(i, i + 4));
}

describe('crop', () => {
  // 4x4 image where each pixel encodes its own position: r = x, g = y.
  const grid = () => {
    const img = createImage(4, 4);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const i = (y * 4 + x) * 4;
        img.data.set([x, y, 7, 255], i);
      }
    }
    return img;
  };

  it('returns the expected size and pixels for a box inside the image', () => {
    const out = crop(grid(), { x0: 1, y0: 2, x1: 3, y1: 4 });
    expect(out.width).toBe(2);
    expect(out.height).toBe(2);
    expect(out.data.length).toBe(2 * 2 * 4);
    expect(px(out, 0, 0)).toEqual([1, 2, 7, 255]);
    expect(px(out, 1, 0)).toEqual([2, 2, 7, 255]);
    expect(px(out, 0, 1)).toEqual([1, 3, 7, 255]);
    expect(px(out, 1, 1)).toEqual([2, 3, 7, 255]);
  });

  it('returns a copy that does not share memory with the source', () => {
    const src = grid();
    const out = crop(src, { x0: 0, y0: 0, x1: 4, y1: 4 });
    expect(Array.from(out.data)).toEqual(Array.from(src.data));
    out.data[0] = 99;
    expect(src.data[0]).toBe(0);
  });

  it('returns an empty image for an empty box', () => {
    const out = crop(grid(), { x0: 2, y0: 2, x1: 2, y1: 2 });
    expect(out).toMatchObject({ width: 0, height: 0 });
    expect(out.data.length).toBe(0);
  });
});

describe('drawOver', () => {
  const BLUE = { r: 0, g: 0, b: 255, a: 255 };

  it('copies opaque pixels at the offset and leaves the rest alone', () => {
    const base = createImage(4, 4, NAVY);
    const out = drawOver(base, createImage(2, 2, RED), 1, 1);
    expect(out).toBe(base);
    expect(px(base, 1, 1)).toEqual([RED.r, RED.g, RED.b, 255]);
    expect(px(base, 2, 2)).toEqual([RED.r, RED.g, RED.b, 255]);
    expect(px(base, 0, 0)).toEqual([NAVY.r, NAVY.g, NAVY.b, 255]);
    expect(px(base, 3, 3)).toEqual([NAVY.r, NAVY.g, NAVY.b, 255]);
  });

  it('leaves the base unchanged under fully transparent pixels', () => {
    const base = createImage(4, 4, NAVY);
    const before = Array.from(base.data);
    // transparent pixels carry a color, which must not leak through
    drawOver(base, createImage(4, 4, { r: 255, g: 255, b: 255, a: 0 }), 0, 0);
    expect(Array.from(base.data)).toEqual(before);
  });

  it('blends a half-transparent pixel over an opaque base', () => {
    const base = createImage(1, 1, BLUE);
    drawOver(base, createImage(1, 1, { r: 255, g: 0, b: 0, a: 128 }), 0, 0);
    // ta = 128/255: red 255 * ta ~ 128, blue 255 * (1 - ta) ~ 127, alpha stays opaque
    expect(px(base, 0, 0)).toEqual([128, 0, 127, 255]);
  });

  it('blends two half-transparent pixels to the expected color and alpha', () => {
    const half = { r: 200, g: 0, b: 0, a: 128 };
    const base = createImage(1, 1, { r: 0, g: 0, b: 200, a: 128 });
    drawOver(base, createImage(1, 1, half), 0, 0);
    // oa = ta + ba * (1 - ta) = 0.7512; alpha 192
    expect(base.data[3]).toBe(192);
    // r = 200 * ta / oa = 133.5 -> 134, b = 200 * ba * (1 - ta) / oa = 66.5 -> 66 (as rounded by the implementation)
    expect(px(base, 0, 0)).toEqual([134, 0, 66, 192]);
  });

  it('copies a half-transparent pixel as is onto a fully transparent base', () => {
    const base = createImage(1, 1);
    drawOver(base, createImage(1, 1, { r: 10, g: 20, b: 30, a: 128 }), 0, 0);
    expect(px(base, 0, 0)).toEqual([10, 20, 30, 128]);
  });

  it('clips instead of throwing for negative offsets', () => {
    const base = createImage(4, 4, NAVY);
    const top = createImage(3, 3, RED);
    expect(() => drawOver(base, top, -2, -2)).not.toThrow();
    expect(px(base, 0, 0)).toEqual([RED.r, RED.g, RED.b, 255]);
    expect(px(base, 1, 0)).toEqual([NAVY.r, NAVY.g, NAVY.b, 255]);
    expect(px(base, 0, 1)).toEqual([NAVY.r, NAVY.g, NAVY.b, 255]);
    expect(base.data.length).toBe(4 * 4 * 4);
  });

  it('clips instead of throwing for offsets past the base edge', () => {
    const base = createImage(4, 4, NAVY);
    const before = Array.from(base.data);
    expect(() => drawOver(base, createImage(3, 3, RED), 3, 3)).not.toThrow();
    expect(px(base, 3, 3)).toEqual([RED.r, RED.g, RED.b, 255]);
    expect(px(base, 2, 3)).toEqual([NAVY.r, NAVY.g, NAVY.b, 255]);
    expect(base.data.length).toBe(before.length);

    const untouched = createImage(4, 4, NAVY);
    drawOver(untouched, createImage(3, 3, RED), 4, 0);
    drawOver(untouched, createImage(3, 3, RED), 0, 10);
    drawOver(untouched, createImage(3, 3, RED), -3, 0);
    expect(Array.from(untouched.data)).toEqual(before);
  });
});

describe('files', () => {
  let dir: string;
  beforeAll(() => {
    dir = tmpDir();
  });
  afterAll(() => removeDir(dir));

  it('round-trips PNG and writes opaque PNGs without an alpha channel', () => {
    const file = path.join(dir, 'opaque.png');
    writePng(file, createImage(20, 10, NAVY), true);
    const probe = probeImage(file);
    expect(probe).toMatchObject({ format: 'png', width: 20, height: 10, hasAlphaChannel: false });
    expect(Array.from(probe.pixels!.data.slice(0, 4))).toEqual([11, 31, 58, 255]);

    const rgba = path.join(dir, 'rgba.png');
    writePng(rgba, logo(16));
    expect(probeImage(rgba).hasAlphaChannel).toBe(true);
    expect(decodePng(encodePng(logo(16))).width).toBe(16);
  });

  it('reads JPEG dimensions from the header', () => {
    const file = path.join(dir, 'photo.jpg');
    fs.writeFileSync(file, jpegHeader(1024, 768));
    expect(probeImage(file)).toEqual({ format: 'jpeg', width: 1024, height: 768, hasAlphaChannel: false });
  });

  it('rejects unknown and corrupt files with readable errors', () => {
    const txt = path.join(dir, 'x.png');
    fs.writeFileSync(txt, 'hello');
    expect(() => probeImage(txt)).toThrow(/not a PNG, JPEG or WebP/);
    const broken = path.join(dir, 'broken.png');
    fs.writeFileSync(broken, Buffer.concat([encodePng(logo(8)).subarray(0, 40)]));
    expect(() => probeImage(broken)).toThrow(/corrupt PNG/);
    expect(sniffFormat(Buffer.from('GIF89a'))).toBe('gif');
  });
});
