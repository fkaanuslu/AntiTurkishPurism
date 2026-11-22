// Chrome'u --remote-debugging-pipe ile başlatıp DevTools protokolüyle süren küçük yardımcı (bağımlılıksız).
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, normalize, resolve } from "node:path";

const CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);

export function findChrome() {
  return CANDIDATES.find((path) => existsSync(path));
}

export async function launch({ width = 1280, height = 800, extraArgs = [] } = {}) {
  const exe = findChrome();
  if (!exe) throw new Error("Chrome bulunamadı (CHROME_PATH ile belirtin)");
  const profile = mkdtempSync(join(tmpdir(), "atp-chrome-"));
  const args = [
    "--headless=new",
    "--remote-debugging-pipe",
    "--enable-unsafe-extension-debugging",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-features=Translate,MediaRouter",
    "--hide-scrollbars",
    `--window-size=${width},${height}`,
    "--lang=tr-TR",
    ...extraArgs,
    "about:blank",
  ];
  const child = spawn(exe, args, { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
  const writer = child.stdio[3];
  const reader = child.stdio[4];
  let buffer = "";
  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();
  reader.setEncoding("utf8");
  reader.on("data", (chunk) => {
    buffer += chunk;
    let at;
    while ((at = buffer.indexOf("\0")) >= 0) {
      const raw = buffer.slice(0, at);
      buffer = buffer.slice(at + 1);
      const msg = JSON.parse(raw);
      if (msg.id && pending.has(msg.id)) {
        const { ok, fail } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) fail(new Error(msg.error.message + (msg.error.data ? ": " + msg.error.data : "")));
        else ok(msg.result);
      } else {
        for (const fn of listeners) fn(msg);
      }
    }
  });
  function send(method, params = {}, sessionId) {
    const id = nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    writer.write(JSON.stringify(payload) + "\0");
    return new Promise((ok, fail) => {
      pending.set(id, { ok, fail });
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          fail(new Error("zaman aşımı: " + method));
        }
      }, 20000);
    });
  }
  function on(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }
  function waitFor(predicate, ms = 10000) {
    return new Promise((ok, fail) => {
      const off = on((msg) => {
        if (predicate(msg)) {
          off();
          clearTimeout(timer);
          ok(msg);
        }
      });
      const timer = setTimeout(() => {
        off();
        fail(new Error("olay beklenirken zaman aşımı"));
      }, ms);
    });
  }
  async function close() {
    try {
      await send("Browser.close");
    } catch (error) {
      /* yok say */
    }
    await new Promise((r) => setTimeout(r, 300));
    child.kill();
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch (error) {
      /* Windows dosya kilidi */
    }
  }
  await send("Target.setDiscoverTargets", { discover: true });
  return { send, on, waitFor, close, exe };
}

export async function openPage(browser, url) {
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
  const s = (method, params) => browser.send(method, params, sessionId);
  await s("Page.enable");
  await s("Runtime.enable");
  if (url) {
    const loaded = browser.waitFor((m) => m.sessionId === sessionId && m.method === "Page.loadEventFired", 15000);
    await s("Page.navigate", { url });
    await loaded;
  }
  async function evaluate(expression, contextId) {
    const result = await s("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, ...(contextId ? { contextId } : {}) });
    if (result.exceptionDetails) {
      throw new Error("Sayfa hatası: " + (result.exceptionDetails.exception?.description || result.exceptionDetails.text));
    }
    return result.result.value;
  }
  async function navigate(next) {
    const loaded = browser.waitFor((m) => m.sessionId === sessionId && m.method === "Page.loadEventFired", 15000);
    await s("Page.navigate", { url: next });
    await loaded;
  }
  async function screenshot(clip) {
    const { data } = await s("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
    return Buffer.from(data, "base64");
  }
  async function mouse(type, x, y, extra = {}) {
    await s("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: type === "mouseMoved" ? 0 : 1, ...extra });
  }
  async function click(x, y) {
    await mouse("mouseMoved", x, y, { button: "none" });
    await mouse("mousePressed", x, y);
    await mouse("mouseReleased", x, y);
  }
  async function key(keyName, code, text, modifiers = 0) {
    await s("Input.dispatchKeyEvent", { type: "keyDown", key: keyName, code, text, modifiers, windowsVirtualKeyCode: keyName.length === 1 ? keyName.toUpperCase().charCodeAt(0) : undefined });
    await s("Input.dispatchKeyEvent", { type: "keyUp", key: keyName, code, modifiers });
  }
  return { targetId, sessionId, send: s, evaluate, navigate, screenshot, mouse, click, key };
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

export function serve(rootDir, extraRoutes = {}) {
  const root = resolve(rootDir);
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    if (extraRoutes[url.pathname]) {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(extraRoutes[url.pathname]);
      return;
    }
    let path = normalize(join(root, decodeURIComponent(url.pathname)));
    if (!path.startsWith(root)) {
      res.writeHead(403).end();
      return;
    }
    if (url.pathname.endsWith("/")) path = join(path, "index.html");
    try {
      const body = await readFile(path);
      res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" });
      res.end(body);
    } catch (error) {
      res.writeHead(404).end("yok");
    }
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok({ server, port: server.address().port })));
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
