// Open a page of this repo in headless Chrome, wait for live data, print a JS expression and save a screenshot.
//
//   node scripts/headless-shot.mjs [page] [options]
//
//   page              path inside the repo, default index.html (hash/query allowed: "result.html#id=...")
//   --wait <js>       expression to wait for (polled up to --timeout), default: page loaded
//   --eval <js>       expression to print as JSON once the wait is over
//   --out <file>      screenshot path, default <os tmp>/headless-shot.png
//   --width <px>      window width, default 1280 (headless Chrome won't go below ~500)
//   --mobile <px>     emulate a phone of this CSS width (e.g. 390 for iPhone 14), dpr 3, touch, mobile UA
//   --color-scheme <light|dark>  emulate the system theme (prefers-color-scheme), default: the OS one
//   --timeout <ms>    max wait, default 30000
//
// Example: wait for the landing "Recent Results" and list rows whose name collapsed
//   node scripts/headless-shot.mjs index.html \
//     --wait '!document.getElementById("$results_recent").querySelector(".item-value").textContent.includes("...")' \
//     --eval '[...document.querySelectorAll(".item-name")].filter(n => !n.offsetHeight).map(n => n.textContent)'
//
// Serves the repo itself (no other server needed), uses the live Firebase data, cache disabled.
// Chrome: $CHROME or the default install path. Needs Node 22+ (built-in WebSocket).

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const CHROME_PATHS = [
  process.env.CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].filter(Boolean);

const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    wait: { type: "string", default: 'document.readyState === "complete"' },
    eval: { type: "string" },
    out: { type: "string", default: path.join(os.tmpdir(), "headless-shot.png") },
    width: { type: "string", default: "1280" },
    mobile: { type: "string" },
    "color-scheme": { type: "string" },
    timeout: { type: "string", default: "30000" },
  },
});
const page = positionals[0] ?? "index.html";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function startServer() {
  const server = http.createServer((req, res) => {
    let urlPath = decodeURIComponent(req.url.split(/[?#]/)[0]);
    if (urlPath.endsWith("/")) urlPath += "index.html";

    const file = path.join(ROOT, urlPath);
    if (!file.startsWith(ROOT)) return res.writeHead(403).end();

    fs.readFile(file, (err, data) => {
      if (err) return res.writeHead(404).end();
      res.writeHead(200, { "content-type": MIME[path.extname(file)] ?? "application/octet-stream" });
      res.end(data);
    });
  });

  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

// a fresh profile per run: no saved theme or sign-in leaks into the next check, runs can go in parallel
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "headless-shot-profile-"));

function startChrome(debugPort) {
  const chromePath = CHROME_PATHS.find((p) => fs.existsSync(p));
  if (!chromePath) throw new Error("Chrome not found, set $CHROME");

  return spawn(
    chromePath,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      `--user-data-dir=${profileDir}`,
      `--remote-debugging-port=${debugPort}`,
      `--window-size=${opts.width},1800`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
}

async function connectCdp(debugPort) {
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json();
      target = targets.find((t) => t.type === "page");
    } catch {}
    if (!target) await sleep(200);
  }
  if (!target) throw new Error("Chrome DevTools endpoint did not come up");

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let lastId = 0;
  const pending = new Map();
  const logs = [];

  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
    if (msg.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(msg.params.type)) {
      logs.push(`console.${msg.params.type}: ${msg.params.args.map((a) => a.value ?? a.description).join(" ")}`);
    }
    if (msg.method === "Runtime.exceptionThrown") {
      const { exception, text } = msg.params.exceptionDetails;
      logs.push(`exception: ${exception?.description ?? text}`);
    }
  };

  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const id = ++lastId;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });

  const evaluate = async (expression) => {
    const { result } = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result?.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? "eval failed");
    return result?.result?.value;
  };

  return { ws, send, evaluate, logs };
}

const server = await startServer();
const debugPort = 9300 + Math.floor(Math.random() * 600);
const chrome = startChrome(debugPort);

try {
  const { ws, send, evaluate, logs } = await connectCdp(debugPort);

  await send("Runtime.enable");
  await send("Page.enable");
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  if (opts.mobile) {
    const width = Number(opts.mobile);
    await send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 3, mobile: true });
    await send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await send("Emulation.setUserAgentOverride", {
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    });
  }
  if (opts["color-scheme"]) {
    await send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-color-scheme", value: opts["color-scheme"] }],
    });
  }
  await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/${page}` });

  // Firestore data comes after load, so poll the wait expression instead of --virtual-time-budget
  const deadline = Date.now() + Number(opts.timeout);
  let ready = false;
  while (!ready && Date.now() < deadline) {
    await sleep(300);
    ready = await evaluate(`!!(${opts.wait})`).catch(() => false);
  }
  if (!ready) console.log(`wait timed out after ${opts.timeout}ms: ${opts.wait}`);
  await sleep(500); // let fonts and layout settle

  if (opts.eval) console.log(JSON.stringify(await evaluate(opts.eval), null, 1));

  const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  fs.writeFileSync(opts.out, Buffer.from(shot.result.data, "base64"));
  console.log(`screenshot: ${path.resolve(opts.out)}`);

  if (logs.length) console.log(logs.join("\n"));
  ws.close();
} finally {
  chrome.kill();
  server.close();
  // Chrome may hold the profile files for a moment after the kill
  await sleep(500);
  fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
