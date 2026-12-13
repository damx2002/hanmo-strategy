const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const url = process.env.GAME_URL || "http://127.0.0.1:5199/hanmo-strategy/";
const key = "hanmo-strategy-save-v3";
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    for (const [width, height] of [
      [344, 882],
      [884, 810],
      [915, 412],
      [1024, 1366],
      [1440, 960],
    ]) {
      const ctx = await b.newContext({
        viewport: { width, height },
        hasTouch: width < 1200,
        isMobile: width < 1200,
      });
      const p = await ctx.newPage();
      p.setDefaultTimeout(12000);
      const errs = [];
      p.on("pageerror", (e) => errs.push(String(e)));
      const saved = () =>
        p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
      const shot = async (name) => {
        await p.evaluate(() => document.fonts.ready);
        await p.screenshot({
          path: "/tmp/hanmo-" + name + "-" + width + ".png",
        });
        const extra = await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        assert.ok(extra <= 1, name + " overflow " + extra);
      };
      const select = async (name) =>
        p.getByRole("button", { name, exact: true }).click();
      await p.goto(url);
      await p.locator(".faction-card").first().waitFor();
      await shot("lords");
      await p.locator(".seed summary").click();
      await p.getByLabel("指定種子").fill("482");
      await p.getByRole("button", { name: /曹操.*起兵/ }).click();
      await p.locator(".world-expanded").waitFor();
      assert.equal((await saved()).seed, 482);
      await shot("world");
      const map = await p.locator(".map-scroll").boundingBox(),
        nav = await p.locator(".mobile-tabs").boundingBox();
      assert.ok(
        Math.min(nav?.y ?? height, map.y + map.height) - map.y >
          Math.min(height * 0.38, 290),
        "visible map area",
      );
      await p.locator(".layer").click();
      await shot("troops");
      await p.locator(".council summary").click();
      await p.locator(".council button").first().click();
      await p.locator(".works summary").first().click();
      const before = await saved();
      await p.locator(".works button").first().click();
      const after = await saved(),
        city = after.cities.find((c) => c.work);
      assert.equal(city.work, "granary");
      assert.equal(
        before.cities.find((c) => c.id === city.id).gold - city.gold,
        1200,
      );
      await shot("works");
      await select("存檔與設定");
      const slot = p.locator(".slot").first();
      await slot.getByText("存入").click();
      await slot.getByText("讀取").waitFor();
      await p.getByLabel("加大文字").check();
      await p.getByLabel("減少動態").check();
      await shot("slots");
      await select("關閉");
      await select("結束本月 →");
      await select("開啟新月");
      assert.equal((await saved()).turn, 1);
      assert.equal((await saved()).initialSeed, 482);
      await select("存檔與設定");
      p.once("dialog", (d) => d.accept());
      await slot.getByText("讀取").click();
      await p.locator("dialog").waitFor({ state: "hidden" });
      assert.deepEqual(await saved(), after);
      await select("存檔與設定");
      await select("返回標題");
      await p.locator(".continue").waitFor();
      assert.deepEqual(await saved(), after);
      await p.reload();
      await p.locator(".continue").click();
      assert.deepEqual(await saved(), after);
      if (width === 344 || width === 1440) {
        await p.getByRole("button", { name: "開啟城務", exact: true }).click();
        await select("出征");
        await p.getByLabel("攻城目標").selectOption("puyang");
        await select("出征 · 檢視軍議");
        await select("親自指揮");
        await p.locator(".battle-grid").waitFor();
        const before = (await saved()).pendingBattle;
        assert.ok(before.orders.attacker);
        if (width === 344) {
          await select("縮小戰場");
          assert.ok(
            await p
              .locator(".tactical-scroll")
              .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
          );
        }
        await shot("battle");
        await p.reload();
        await p.locator(".continue").click();
        assert.deepEqual((await saved()).pendingBattle, before);
        for (let i = 0; i < 16; i++) {
          const current = (await saved()).pendingBattle;
          if (current.status !== "active") break;
          await select("交給副將 · 完成本階段");
          await p.waitForFunction(
            ([k, t]) => {
              const x = JSON.parse(localStorage.getItem(k)).pendingBattle;
              return x.status !== "active" || x.turn > t;
            },
            [key, current.turn],
          );
        }
        await select("結算戰果 · 返回戰略地圖");
        await select("收閱戰報");
        const done = await saved();
        assert.equal(done.battles.length, 1);
        assert.equal(done.pendingBattle, null);
        assert.equal(done.chronicle.attacks, 1);
      }
      assert.deepEqual(errs, []);
      await ctx.close();
      console.log(
        "PASS V0.5 " +
          width +
          "×" +
          height +
          " seed, map, advice, construction, options, slot, month, title & reload",
      );
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
