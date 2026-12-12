/// <reference types="node" />
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The tab icon must read as the mark at 16px, the size a browser tab draws it.
const TAB_PX = 16;
// Tab strips the icon has to hold up on: a light one and a dark one.
const TAB_STRIPS = { light: "#ffffff", dark: "#202227" };

const publicFile = (name: string) => new URL(`../public/${name}`, import.meta.url);
const svg = readFileSync(publicFile("favicon.svg"), "utf8");
const indexHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");

const viewBoxWidth = Number(/viewBox="[\d.-]+ [\d.-]+ ([\d.]+) [\d.]+"/.exec(svg)?.[1]);
const atTabSize = (units: number) => (units * TAB_PX) / viewBoxWidth;
const attributes = (name: string) =>
  [...svg.matchAll(new RegExp(`\\s${name}="([^"]+)"`, "g"))].map((m) => m[1] ?? "");

type Rgb = [number, number, number];

function rgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(colour: Rgb): number {
  const [r, g, b] = colour.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [la, lb] = [luminance(rgb(a)), luminance(rgb(b))];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

describe("favicon.svg at tab size", () => {
  it("has a viewBox to scale from", () => {
    expect(viewBoxWidth).toBeGreaterThan(0);
  });

  it("draws every node and the hub at least 3px across", () => {
    const radii = attributes("r").map(Number);
    expect(radii.length).toBeGreaterThan(0);
    for (const r of radii) expect(atTabSize(2 * r)).toBeGreaterThanOrEqual(3);
  });

  it("draws spokes at least 1px wide", () => {
    const widths = attributes("stroke-width").map(Number);
    expect(widths.length).toBeGreaterThan(0);
    for (const w of widths) expect(atTabSize(w)).toBeGreaterThanOrEqual(1);
  });

  it("merges the hub ring into a solid amber hub", () => {
    expect(attributes("fill")).not.toContain("none");
    expect(attributes("fill")).toContain("#e0af68");
  });

  for (const [strip, background] of Object.entries(TAB_STRIPS)) {
    it(`keeps every stroke visible on a ${strip} tab strip (>= 3:1)`, () => {
      const strokes = attributes("stroke");
      expect(strokes.length).toBeGreaterThan(0);
      for (const stroke of strokes) {
        expect(stroke).toMatch(/^#[0-9a-f]{6}$/i);
        expect(contrast(stroke, background)).toBeGreaterThanOrEqual(3);
      }
    });
  }
});

describe("favicon-32.png fallback", () => {
  it("is linked from index.html before the SVG, so browsers that take SVG prefer it", () => {
    const png = indexHtml.indexOf(
      '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />',
    );
    const svgLink = indexHtml.indexOf(
      '<link rel="icon" type="image/svg+xml" href="/favicon.svg" />',
    );
    expect(png).toBeGreaterThan(-1);
    expect(svgLink).toBeGreaterThan(png);
  });

  it("is a 32x32 PNG", () => {
    expect(existsSync(publicFile("favicon-32.png"))).toBe(true);
    const bytes = readFileSync(publicFile("favicon-32.png"));
    expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(bytes.toString("latin1", 12, 16)).toBe("IHDR");
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([32, 32]);
  });
});
