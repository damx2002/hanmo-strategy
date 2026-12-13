// Optional release check. Run with PREVIOUS_DIST pointing to the previous production build.
const fs = require("node:fs"),
  http = require("node:http"),
  path = require("node:path");
const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
let dist = process.env.PREVIOUS_DIST;
if (!dist || !fs.existsSync(path.join(dist, "sw.js")))
  throw Error("PREVIOUS_DIST must contain the previous production build");
const server = http.createServer((req, res) => {
  const name =
    new URL(req.url, "http://localhost").pathname.replace(
      /^\/hanmo-strategy\//,
      "",
    ) || "index.html";
  if (!/^[\w./-]+$/.test(name) || name.includes(".."))
    return res.writeHead(400).end();
  const file = path.join(dist, name);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile())
    return res.writeHead(404).end();
  res.writeHead(200, {
    "Content-Type":
      {
        html: "text/html",
        js: "text/javascript",
        css: "text/css",
        webp: "image/webp",
        webmanifest: "application/manifest+json",
      }[name.split(".").pop()] || "image/png",
    "Cache-Control": "no-store",
  });
  res.end(fs.readFileSync(file));
});
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    const ctx = await b.newContext({ serviceWorkers: "allow" });
    const p = await ctx.newPage(),
      key = "hanmo-strategy-save-v3";
    p.setDefaultTimeout(12000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    const read = () => p.evaluate((k) => localStorage.getItem(k), key);
    await p.goto(
      "http://127.0.0.1:" + server.address().port + "/hanmo-strategy/",
    );
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.waitForFunction(() => !!navigator.serviceWorker.controller);
    const old = await p.locator(".version").textContent();
    await p.locator(".faction-card").first().click();
    await p.locator(".world-expanded").waitFor();
    const before = await read();
    assert.ok(before);
    dist = "dist";
    await p.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      await reg.update();
    });
    const update = p.getByRole("button", { name: "儲存並更新" });
    await update.waitFor();
    assert.equal(await read(), before);
    await Promise.all([p.waitForEvent("load"), update.click()]);
    await p.locator(".continue").waitFor();
    const now = await p.locator(".version").textContent();
    assert.notEqual(now, old);
    await ctx.setOffline(true);
    await p.reload();
    await p.locator(".continue").click();
    await p.locator(".world-expanded").waitFor();
    assert.equal(await read(), before);
    assert.deepEqual(errors, []);
    const caches = await p.evaluate(() => window.caches.keys());
    assert.equal(
      caches.filter((k) => k.startsWith("hanmo-pwa-production")).length,
      1,
    );
    console.log(
      "PASS",
      old,
      "→",
      now,
      "real worker update, cache cleanup, offline byte-identical V3",
      before.length,
    );
  } finally {
    await b.close();
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
