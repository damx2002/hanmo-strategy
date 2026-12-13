// Exercise the real result dialog with two legal end states. Never touch a user profile.
import { buildSync } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const code = buildSync({
  stdin: {
    contents: `
export {simulateWorld} from "./src/tests/helpers/simulateWorld";
export {newScenarioGame} from "./src/data/scenarios";
export {playWorldCampaign} from "./src/tests/helpers/playWorldCampaign";`,
    resolveDir: process.cwd(),
  },
  write: false,
  bundle: true,
  platform: "node",
  format: "esm",
}).outputFiles[0].text;
const { simulateWorld, newScenarioGame, playWorldCampaign } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);
const win = playWorldCampaign(newScenarioGame("three214", "cao", 214030));
const loss = simulateWorld(newScenarioGame("three214", "lu", 1224), 30);
console.log(
  "Campaign",
  win.state.status,
  win.state.turn,
  win.orders,
  win.captures,
  win.invasions,
  loss.state.status,
  loss.state.turn,
);
assert.equal(win.state.status, "won");
assert.equal(loss.state.status, "lost");
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  for (const [s, label, width] of [
    [win.state, "天下歸一", 1440],
    [loss.state, "山河易主", 344],
  ]) {
    const p = await b.newPage({ viewport: { width, height: 882 } });
    p.setDefaultTimeout(10000);
    await p.goto(
      process.env.GAME_URL || "http://127.0.0.1:4174/hanmo-strategy/",
    );
    await p.locator(".faction-card").first().waitFor();
    await p.evaluate(
      (s) => localStorage.setItem("hanmo-strategy-save-v3", JSON.stringify(s)),
      s,
    );
    await p.reload();
    await p.locator(".continue").click();
    assert.equal(await p.locator("#result-title").innerText(), label);
    await p.getByText("再啟新局", { exact: true }).click();
    await p.locator(".continue").waitFor();
    await p.close();
    console.log("PASS", label, width);
  }
} finally {
  await b.close();
}
