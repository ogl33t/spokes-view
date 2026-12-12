// Renders the SVG icons in public/ to the committed PNGs beside them.
//
//   npm run icons            (from web/)
//
// Drives the Chromium that Playwright installs (npx playwright install chromium) over the
// DevTools protocol with Node's built-in WebSocket, so it needs no npm package. Set CHROME to
// use another Chromium build. Rerunning it with the same Chromium reproduces the PNGs byte for
// byte; the files change only when an SVG source or the target list below changes.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

/** Each PNG: its SVG source in public/, its size in pixels, and where it goes in public/. */
export const TARGETS = [
  { svg: "favicon.svg", size: 32, png: "favicon-32.png" },
  { svg: "icon.svg", size: 180, png: "apple-touch-icon.png" },
  { svg: "icon.svg", size: 192, png: "icon-192.png" },
  { svg: "icon.svg", size: 512, png: "icon-512.png" },
  { svg: "icon-maskable.svg", size: 512, png: "icon-maskable-512.png" },
];

/** The newest Chromium in Playwright's cache (macOS or Linux), unless CHROME names one. */
export function findChromium() {
  if (process.env.CHROME) return process.env.CHROME;
  const caches = [
    join(homedir(), "Library", "Caches", "ms-playwright"),
    join(homedir(), ".cache", "ms-playwright"),
  ];
  const binaries = [
    join(
      "chrome-mac-arm64",
      "Google Chrome for Testing.app",
      "Contents",
      "MacOS",
      "Google Chrome for Testing",
    ),
    join(
      "chrome-mac",
      "Google Chrome for Testing.app",
      "Contents",
      "MacOS",
      "Google Chrome for Testing",
    ),
    join("chrome-linux64", "chrome"),
    join("chrome-linux", "chrome"),
  ];
  for (const cache of caches.filter(existsSync)) {
    const builds = readdirSync(cache)
      .filter((d) => /^chromium-\d+$/.test(d))
      .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]));
    for (const build of builds) {
      for (const bin of binaries) {
        const path = join(cache, build, bin);
        if (existsSync(path)) return path;
      }
    }
  }
  throw new Error("no Chromium found: run `npx playwright install chromium`, or set CHROME");
}

/** Starts headless Chromium, hands `use` a page that can shoot HTML, and always shuts it down. */
export async function withChromium(use) {
  const profile = mkdtempSync(join(tmpdir(), "render-icons-"));
  const chrome = spawn(
    findChromium(),
    [
      "--headless=new",
      "--disable-gpu",
      "--force-color-profile=srgb",
      "--hide-scrollbars",
      "--no-first-run",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  try {
    const browser = await connect(await devtoolsUrl(chrome));
    const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
    const page = (method, params) => browser.send(method, params, sessionId);
    await page("Page.enable");
    return await use({ shoot: (html, width, height) => shoot(page, browser, html, width, height) });
  } finally {
    const exited = chrome.exitCode !== null || chrome.signalCode !== null;
    if (!exited) {
      const exit = new Promise((resolve) => chrome.once("exit", resolve));
      chrome.kill();
      await exit;
    }
    rmSync(profile, { recursive: true, force: true });
  }
}

/** An HTML page that shows one SVG filling a size × size box, on a transparent background. */
export function iconPage(svg, size) {
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  return `<!doctype html><html><body style="margin:0;background:transparent"><img src="${src}" width="${size}" height="${size}" style="display:block"></body></html>`;
}

async function shoot(page, browser, html, width, height) {
  await page("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await page("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  const loaded = browser.once("Page.loadEventFired");
  await page("Page.navigate", {
    url: `data:text/html;base64,${Buffer.from(html).toString("base64")}`,
  });
  await loaded;
  const { data } = await page("Page.captureScreenshot", {
    format: "png",
    clip: { x: 0, y: 0, width, height, scale: 1 },
  });
  return Buffer.from(data, "base64");
}

function devtoolsUrl(chrome) {
  return new Promise((resolve, reject) => {
    let log = "";
    chrome.stderr.on("data", (chunk) => {
      log += chunk;
      const m = /DevTools listening on (ws:\/\/\S+)/.exec(log);
      if (m) resolve(m[1]);
    });
    chrome.once("exit", (code) =>
      reject(new Error(`Chromium exited (${code}) before it listened:\n${log}`)),
    );
  });
}

async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error(`cannot connect to ${url}`));
  });
  let nextId = 0;
  const pending = new Map();
  const waiting = new Map();
  ws.onclose = () => {
    for (const { reject } of pending.values()) reject(new Error("Chromium closed the connection"));
    pending.clear();
  };
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id !== undefined) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
      else resolve(msg.result);
    } else if (waiting.has(msg.method)) {
      waiting.get(msg.method)(msg.params);
      waiting.delete(msg.method);
    }
  };
  return {
    send(method, params = {}, sessionId) {
      const id = ++nextId;
      ws.send(JSON.stringify({ id, method, params, sessionId }));
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    },
    once(method) {
      return new Promise((resolve) => waiting.set(method, resolve));
    },
  };
}

async function main() {
  await withChromium(async ({ shoot }) => {
    for (const { svg, size, png } of TARGETS) {
      const source = readFileSync(join(PUBLIC, svg), "utf8");
      writeFileSync(join(PUBLIC, png), await shoot(iconPage(source, size), size, size));
      console.log(`public/${svg} -> public/${png} (${size}px)`);
    }
  });
}

if (import.meta.main) await main();
