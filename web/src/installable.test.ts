/// <reference types="node" />
import { existsSync, readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";

// What makes Spokes View installable: the manifest, the home-screen icons and their links.
const BACKGROUND = "#12141c";
const LIGHT_BACKGROUND = "#eceef4";

const publicFile = (name: string) => new URL(`../public/${name}`, import.meta.url);
const indexHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

function manifest(): Record<string, unknown> & { icons: ManifestIcon[] } {
  return JSON.parse(readFileSync(publicFile("manifest.webmanifest"), "utf8")) as Record<
    string,
    unknown
  > & { icons: ManifestIcon[] };
}

interface Png {
  width: number;
  height: number;
  /** The pixel as "#rrggbb", and its alpha. */
  at: (x: number, y: number) => { colour: string; alpha: number };
}

/** Decodes the 8-bit RGB or RGBA, non-interlaced PNGs that Chromium writes. */
function png(name: string): Png {
  const bytes = readFileSync(publicFile(name));
  expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  const [depth, colourType, interlace] = [bytes[24], bytes[25], bytes[28]];
  expect([depth, interlace]).toEqual([8, 0]);
  expect([2, 6]).toContain(colourType);
  const channels = colourType === 6 ? 4 : 3;

  const data: Buffer[] = [];
  for (let at = 8; at < bytes.length; at += 12 + bytes.readUInt32BE(at)) {
    if (bytes.toString("latin1", at + 4, at + 8) === "IDAT") {
      data.push(bytes.subarray(at + 8, at + 8 + bytes.readUInt32BE(at)));
    }
  }
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw.readUInt8(y * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const left = i >= channels ? pixels.readUInt8(y * stride + i - channels) : 0;
      const up = y > 0 ? pixels.readUInt8((y - 1) * stride + i) : 0;
      const corner = y > 0 && i >= channels ? pixels.readUInt8((y - 1) * stride + i - channels) : 0;
      const p = left + up - corner;
      const [dl, du, dc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const paeth = dl <= du && dl <= dc ? left : du <= dc ? up : corner;
      const predicted = [0, left, up, (left + up) >> 1, paeth][filter] ?? 0;
      pixels[y * stride + i] = (raw.readUInt8(y * (stride + 1) + 1 + i) + predicted) & 255;
    }
  }
  return {
    width,
    height,
    at: (x, y) => {
      const i = y * stride + x * channels;
      return {
        colour: `#${pixels.toString("hex", i, i + 3)}`,
        alpha: channels === 4 ? pixels.readUInt8(i + 3) : 255,
      };
    },
  };
}

/** How far the mark reaches from the centre, as a fraction of the icon's width. */
function reach(icon: Png): number {
  let furthest = 0;
  for (let y = 0; y < icon.height; y++) {
    for (let x = 0; x < icon.width; x++) {
      if (icon.at(x, y).colour === BACKGROUND) continue;
      const d = Math.hypot(x + 0.5 - icon.width / 2, y + 0.5 - icon.height / 2);
      furthest = Math.max(furthest, d);
    }
  }
  return furthest / icon.width;
}

describe("manifest.webmanifest", () => {
  it("names the app and opens it standalone at the root in the app's colours", () => {
    expect(manifest()).toMatchObject({
      name: "Spokes View",
      short_name: "Spokes",
      display: "standalone",
      start_url: "/",
      background_color: BACKGROUND,
      theme_color: BACKGROUND,
    });
  });

  it("offers 192 and 512 icons and a maskable 512", () => {
    expect(manifest().icons.map((i) => `${i.sizes} ${i.purpose ?? "any"}`)).toEqual([
      "192x192 any",
      "512x512 any",
      "512x512 maskable",
    ]);
  });

  it("lists only PNGs that exist at their stated size", () => {
    for (const { src, sizes, type } of manifest().icons) {
      expect(type).toBe("image/png");
      expect(existsSync(publicFile(src.slice(1)))).toBe(true);
      const { width, height } = png(src.slice(1));
      expect(`${String(width)}x${String(height)}`).toBe(sizes);
    }
  });
});

describe("home-screen icons", () => {
  const icons = [
    "icon-192.png",
    "icon-512.png",
    "icon-maskable-512.png",
    "apple-touch-icon.png",
  ] as const;

  it.each(icons)("%s is an opaque tile in the app background", (name) => {
    const icon = png(name);
    const last = icon.width - 1;
    for (const [x, y] of [
      [0, 0],
      [last, 0],
      [0, last],
      [last, last],
    ] as const) {
      expect(icon.at(x, y)).toEqual({ colour: BACKGROUND, alpha: 255 });
    }
  });

  it("keeps the maskable mark inside the central 80% safe zone", () => {
    const furthest = reach(png("icon-maskable-512.png"));
    expect(furthest).toBeLessThanOrEqual(0.4);
    expect(furthest).toBeGreaterThan(0.3);
  });

  it("keeps the whole apple-touch mark inside a circle mask", () => {
    const icon = png("apple-touch-icon.png");
    expect([icon.width, icon.height]).toEqual([180, 180]);
    const furthest = reach(icon);
    expect(furthest).toBeLessThan(0.5);
    expect(furthest).toBeGreaterThan(0.35);
  });
});

describe("index.html", () => {
  it("links the manifest, sending cookies so it loads behind a login", () => {
    expect(indexHtml).toContain(
      '<link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials" />',
    );
  });

  it("links the apple-touch-icon", () => {
    expect(indexHtml).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />');
  });

  it.each([
    ["dark", BACKGROUND],
    ["light", LIGHT_BACKGROUND],
  ])("sets the %s scheme's theme colour", (scheme, colour) => {
    expect(indexHtml).toContain(
      `<meta name="theme-color" media="(prefers-color-scheme: ${scheme})" content="${colour}" />`,
    );
  });
});
