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

describe('crop', () => {
  it('returns the expected size and pixels for a box inside the image', () => {
    const img = createImage(4, 4);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const i = (y * 4 + x) * 4;
        img.data[i] = x * 10 + y;
        img.data[i + 1] = y * 20;
        img.data[i + 2] = x * 30;
        img.data[i + 3] = 255;
      }
    }

    const out = crop(img, { x0: 1, y0: 1, x1: 3, y1: 4 });
    expect(out.width).toBe(2);
    expect(out.height).toBe(3);
    expect(out.data.length).toBe(2 * 3 * 4);

    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 2; x++) {
        const oi = (y * 2 + x) * 4;
        expect(Array.from(out.data.subarray(oi, oi + 4))).toEqual([
          (x + 1) * 10 + (y + 1),
          (y + 1) * 20,
          (x + 1) * 30,
          255,
        ]);
      }
    }
  });
});

describe('drawOver', () => {
  function pixelAt(img: { width: number; data: Uint8Array }, x: number, y: number): number[] {
    const i = (y * img.width + x) * 4;
    return Array.from(img.data.subarray(i, i + 4));
  }

  function setPixel(img: { width: number; data: Uint8Array }, x: number, y: number, rgba: [number, number, number, number]) {
    const i = (y * img.width + x) * 4;
    img.data[i] = rgba[0];
    img.data[i + 1] = rgba[1];
    img.data[i + 2] = rgba[2];
    img.data[i + 3] = rgba[3];
  }

  it('copies opaque pixels and leaves base unchanged under transparent pixels', () => {
    const base = createImage(4, 4, NAVY);
    const top = createImage(2, 2); // starts fully transparent
    setPixel(top, 0, 0, [RED.r, RED.g, RED.b, 255]);

    const res = drawOver(base, top, 1, 1);
    expect(res).toBe(base);
    expect(pixelAt(base, 1, 1)).toEqual([RED.r, RED.g, RED.b, 255]);
    expect(pixelAt(base, 2, 1)).toEqual([NAVY.r, NAVY.g, NAVY.b, NAVY.a]);
    expect(pixelAt(base, 1, 2)).toEqual([NAVY.r, NAVY.g, NAVY.b, NAVY.a]);
    expect(pixelAt(base, 2, 2)).toEqual([NAVY.r, NAVY.g, NAVY.b, NAVY.a]);
    expect(pixelAt(base, 0, 0)).toEqual([NAVY.r, NAVY.g, NAVY.b, NAVY.a]);
  });

  it('blends semi-transparent pixels over opaque and semi-transparent bases', () => {
    const base = createImage(4, 4, { r: 0, g: 0, b: 255, a: 255 });
    setPixel(base, 1, 0, [0, 0, 200, 128]);
    setPixel(base, 0, 1, [0, 0, 0, 0]);

    const top = createImage(2, 2);
    setPixel(top, 0, 0, [255, 0, 0, 128]);
    setPixel(top, 1, 0, [200, 0, 0, 128]);
    setPixel(top, 0, 1, [200, 100, 50, 128]);

    drawOver(base, top, 0, 0);
    // Over opaque blue: ta=128/255, ba=1 -> oa=1, r=128, b=127, a=255
    expect(pixelAt(base, 0, 0)).toEqual([128, 0, 127, 255]);
    // Over semi-transparent blue: r=134, g=0, b=66, a=192
    expect(pixelAt(base, 1, 0)).toEqual([134, 0, 66, 192]);
    // Over fully transparent base: copied directly
    expect(pixelAt(base, 0, 1)).toEqual([200, 100, 50, 128]);
  });

  it('clips negative and out-of-bounds offsets without throwing', () => {
    const base = createImage(4, 4, NAVY);
    const top = createImage(2, 2, RED);

    expect(() => drawOver(base, top, -1, -1)).not.toThrow();
    expect(pixelAt(base, 0, 0)).toEqual([RED.r, RED.g, RED.b, 255]);
    expect(pixelAt(base, 1, 0)).toEqual([NAVY.r, NAVY.g, NAVY.b, NAVY.a]);

    expect(() => drawOver(base, top, 3, 3)).not.toThrow();
    expect(pixelAt(base, 3, 3)).toEqual([RED.r, RED.g, RED.b, 255]);
    expect(pixelAt(base, 2, 3)).toEqual([NAVY.r, NAVY.g, NAVY.b, NAVY.a]);

    expect(() => drawOver(base, top, 10, 10)).not.toThrow();
    expect(() => drawOver(base, top, -5, -5)).not.toThrow();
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
