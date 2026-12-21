#!/usr/bin/env node
// scripts/phone-rows.mjs <base-url> <chrome-binary>
//
// SPOKE-1247: the backlog at phone width, in headless Chromium driven over the
// DevTools protocol. Needs a viewer at <base-url> with SPOKES_VIEW_AUTH=off and the
// server "Stub" pointing at scripts/stub-spokes.py. Prints one "ok"/"FAIL" line per
// check, as scripts/verify does, and exits 1 when any check failed.

import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [base, chromePath] = process.argv.slice(2);
if (!base || !chromePath) {
  console.error("usage: phone-rows.mjs <base-url> <chrome-binary>");
  process.exit(2);
}

let failures = 0;
const pass = (what) => console.log(`  ok    ${what}`);
const fail = (what) => {
  console.log(`  FAIL  ${what}`);
  failures += 1;
};
const check = (what, actual, expected) =>
  JSON.stringify(actual) === JSON.stringify(expected)
    ? pass(what)
    : fail(
        `${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
      );
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = mkdtempSync(join(tmpdir(), "phone-rows-"));
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-gpu",
    "about:blank",
  ],
  { stdio: "ignore" },
);

async function devtoolsPort() {
  for (let i = 0; i < 100; i++) {
    try {
      return readFileSync(join(profile, "DevToolsActivePort"), "utf8").split(
        "\n",
      )[0];
    } catch {
      await sleep(100);
    }
  }
  throw new Error("Chromium did not open its DevTools port");
}

let ws;
let nextId = 0;
const waiting = new Map();
function send(method, params = {}) {
  const id = ++nextId;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
  });
}
async function evaluate(expression) {
  const r = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (r.exceptionDetails)
    throw new Error(`${expression}: ${r.exceptionDetails.text}`);
  return r.result.value;
}
async function waitFor(expression, what, ms = 10000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await evaluate(expression)) return true;
    await sleep(100);
  }
  fail(`${what} (timed out)`);
  return false;
}
async function tap(x, y, holdMs = 50) {
  const point = [{ x, y }];
  await send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: point,
  });
  await sleep(holdMs);
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(300);
}
async function centre(selector) {
  return evaluate(`(() => {
    const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
}
async function open(width, height, mobile) {
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: mobile ? 2 : 1,
    mobile,
  });
  await send("Emulation.setTouchEmulationEnabled", {
    enabled: mobile,
    maxTouchPoints: 5,
  });
  await send("Page.navigate", { url: `${base}/?server=Stub&backlog=100` });
  return waitFor(
    `!!document.querySelector('.backlog .row[data-row-id="108"]')`,
    "the backlog shows the stub tree",
  );
}

// Each row's geometry, by id.
const ROWS = `(() => Object.fromEntries([...document.querySelectorAll('.backlog .row')].map((row) => {
  const title = row.querySelector('.row-title');
  const id = row.querySelector('.row-id');
  const meta = row.querySelector('.row-meta');
  const twisty = row.querySelector('button.twisty');
  const t = title.getBoundingClientRect();
  const r = row.getBoundingClientRect();
  const label = row.querySelector('.row-depth');
  return [row.dataset.rowId, {
    depth: Number(row.dataset.depth),
    ticks: row.querySelectorAll('.tick').length,
    ownTicks: row.querySelectorAll('.tick.own').length,
    label: label ? label.textContent : null,
    gutterShown: getComputedStyle(row.querySelector('.row-gutter')).display !== 'none',
    titleLeft: Math.round(t.left),
    titleBottom: t.bottom,
    titleLines: Math.round(t.height / parseFloat(getComputedStyle(title).lineHeight)),
    titleClipped: title.scrollWidth > title.clientWidth + 1 || getComputedStyle(title).textOverflow === 'ellipsis' && getComputedStyle(title).whiteSpace === 'nowrap',
    idText: id.textContent,
    idShown: id.offsetWidth > 0 && getComputedStyle(id).visibility !== 'hidden',
    metaTop: meta.getBoundingClientRect().top,
    rowHeight: Math.round(r.height),
    rowRight: r.right,
    rowBottom: r.bottom,
    twisty: twisty ? (() => { const b = twisty.getBoundingClientRect(); return { right: b.right, bottom: b.bottom, w: Math.round(b.width), h: Math.round(b.height) }; })() : null,
    paddingLeft: getComputedStyle(row).paddingLeft,
    guides: getComputedStyle(row).backgroundImage !== 'none',
  }];
})))()`;

try {
  const port = await devtoolsPort();
  const target = await (
    await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {
      method: "PUT",
    })
  ).json();
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    const w = waiting.get(msg.id);
    if (!w) return;
    waiting.delete(msg.id);
    if (msg.error) w.reject(new Error(msg.error.message));
    else w.resolve(msg.result);
  };
  await send("Page.enable");
  await send("Runtime.enable");

  console.log(`Phone backlog rows at ${base} (390px)`);
  if (await open(390, 844, true)) {
    const rows = await evaluate(ROWS);
    const all = Object.entries(rows);
    check(
      "every row shows its SPOKE-N",
      all
        .filter(([id, r]) => !r.idShown || r.idText !== `SPOKE-${id}`)
        .map(([id]) => id),
      [],
    );
    check(
      "no title is cut off with an ellipsis",
      all.filter(([, r]) => r.titleClipped).map(([id]) => id),
      [],
    );
    check(
      "the depth-4 row's long title wraps onto more lines",
      rows["105"].titleLines > 1,
      true,
    );
    check(
      "the chips sit below the title on every row",
      all.filter(([, r]) => r.metaTop < r.titleBottom - 1).map(([id]) => id),
      [],
    );
    check(
      "depth-0 and depth-4 titles start at the same x",
      rows["105"].titleLeft,
      rows["101"].titleLeft,
    );
    check(
      "every title starts at the same x",
      [...new Set(all.map(([, r]) => r.titleLeft))].length,
      1,
    );
    check(
      "a depth-N row has N+1 gutter ticks, its own last (up to depth 4)",
      all
        .filter(
          ([, r]) =>
            r.depth <= 4 && (r.ticks !== r.depth + 1 || r.ownTicks !== 1),
        )
        .map(([id]) => id),
      [],
    );
    check(
      "a depth-7 row draws 4 ticks and labels its 8 levels",
      [rows["108"].ticks, rows["108"].label],
      [4, "8"],
    );
    check(
      "the gutter is shown",
      all.every(([, r]) => r.gutterShown),
      true,
    );
    const tw = rows["104"].twisty;
    // bottom: 0 is inside the row's 1px bottom border
    check(
      "the twisty is a 44x36 target at the end of line 2",
      tw && [
        tw.w,
        tw.h,
        Math.round(rows["104"].rowRight - tw.right),
        Math.round(rows["104"].rowBottom - tw.bottom),
      ],
      [44, 36, 0, 1],
    );
    check("a leaf row draws no twisty", rows["110"].twisty, null);

    // Tap the twisty: the branch collapses, then expands.
    let p = await centre('.row[data-row-id="104"] button.twisty');
    await tap(p.x, p.y);
    check(
      "tapping the twisty collapses the branch",
      await evaluate(
        `[!!document.querySelector('.row[data-row-id="105"]'), document.querySelector('.row[data-row-id="104"] button.twisty').getAttribute('aria-expanded')]`,
      ),
      [false, "false"],
    );
    p = await centre('.row[data-row-id="104"] button.twisty');
    await tap(p.x, p.y);
    check(
      "tapping it again expands it",
      await evaluate(`!!document.querySelector('.row[data-row-id="105"]')`),
      true,
    );

    // Tap the title: the detail panel opens on that node.
    p = await centre('.row[data-row-id="105"] .row-title');
    await tap(p.x, p.y);
    if (
      await waitFor(
        `!!document.querySelector('.detail-panel')`,
        "tapping the title opens the detail panel",
        5000,
      )
    ) {
      pass("tapping the title opens the detail panel");
      contains(
        "the panel is for that node",
        await evaluate(`document.querySelector('.detail-panel').textContent`),
        "SPOKE-105",
      );
    }
    await send("Page.navigate", { url: `${base}/?server=Stub&backlog=100` });
    await waitFor(
      `!!document.querySelector('.backlog .row[data-row-id="110"]')`,
      "the backlog reloads",
    );

    // Long-press the title: the node's actions open (a bottom sheet on a phone).
    p = await centre('.row[data-row-id="110"] .row-title');
    await tap(p.x, p.y, 800);
    if (
      await waitFor(
        `!!document.querySelector('.action-list')`,
        "a long-press opens the menu",
        3000,
      )
    ) {
      pass("a long-press opens the menu");
      contains(
        "the menu is for that node",
        await evaluate(`document.body.textContent`),
        "SPOKE-110 A short leaf",
      );
    }
  }

  console.log(`Desktop backlog rows at ${base} (1280px)`);
  if (await open(1280, 800, false)) {
    const rows = await evaluate(ROWS);
    const all = Object.entries(rows);
    check(
      "rows are one 36px line",
      [...new Set(all.map(([, r]) => r.rowHeight))],
      [36],
    );
    check(
      "titles stay on one line",
      all.filter(([, r]) => r.titleLines !== 1).map(([id]) => id),
      [],
    );
    check(
      "the gutter is hidden",
      all.some(([, r]) => r.gutterShown),
      false,
    );
    check(
      "rows indent 1.25rem per level",
      [rows["101"].paddingLeft, rows["105"].paddingLeft],
      ["6.4px", "86.4px"],
    );
    check("indent guides are drawn", rows["105"].guides, true);
    check(
      "the twisty leads the row",
      rows["104"].twisty.right < rows["104"].titleLeft,
      true,
    );
  }
} catch (e) {
  fail(`the phone check could not run: ${e.message}`);
} finally {
  ws?.close();
  chrome.kill();
  await sleep(200);
  rmSync(profile, { recursive: true, force: true });
}

function contains(what, haystack, needle) {
  if (String(haystack).includes(needle)) pass(what);
  else fail(`${what}: '${needle}' not found`);
}

process.exit(failures === 0 ? 0 : 1);
