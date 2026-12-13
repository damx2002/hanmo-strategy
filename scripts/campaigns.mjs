import { buildSync } from "esbuild";
import assert from "node:assert/strict";
const code = buildSync({
  stdin: {
    contents: `export {simulateWorld} from './src/tests/helpers/simulateWorld'; export {newScenarioGame} from './src/data/scenarios';`,
    resolveDir: process.cwd(),
  },
  write: false,
  bundle: true,
  platform: "node",
  format: "esm",
}).outputFiles[0].text;
const { simulateWorld, newScenarioGame } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);
const results = [];
for (const [scenario, actors] of [
  ["warlords194", ["biao", "bu", "cao", "liu", "sun", "zhang"]],
  ["three214", ["cao", "liu", "sun", "zhang", "lu", "cao"]],
]) {
  for (const [i, actor] of actors.entries()) {
    const seed = [194030, 214030, 508, 901, 1224, 4801][i],
      initial = newScenarioGame(scenario, actor, seed);
    const start = performance.now();
    const {
      state: s,
      attacks,
      captures,
      attackingFactions,
      emptyFood,
      hires,
      quiet,
      lastCapture,
    } = simulateWorld(initial, 120);
    assert.ok(
      s.cities.every(
        (c) =>
          c.food >= 0 &&
          c.gold >= 0 &&
          c.troops >= 0 &&
          Number.isInteger(c.troops),
      ),
    );
    const row = {
      scenario,
      actor,
      seed,
      months: s.turn,
      status: s.status,
      remaining: s.factions.filter((f) => f.active).length,
      attacks,
      captures,
      factions: attackingFactions.length,
      emptyFood,
      hires,
      quiet,
      lastCapture,
      arrivals: s.officers.length - initial.officers.length,
      ms: Math.round(performance.now() - start),
    };
    console.log(JSON.stringify(row));
    results.push(row);
  }
}
assert.equal(results.length, 12);
