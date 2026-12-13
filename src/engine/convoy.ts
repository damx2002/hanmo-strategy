import type { ActionResult, GameState, City } from "./types";
import { event } from "./game";
import { B } from "./balance";
import { modern } from "./realm";
import { fronts } from "./strategy";

export type Convoy = { type: "convoy"; cityId: string; targetId: string };
// A convoy transports existing stores. No globals, teleporting or monthly grants.
export function manifest(s: GameState, c: City, t: City) {
  const o = s.officers
    .filter(
      (o) =>
        o.factionId === c.ownerId &&
        o.cityId === c.id &&
        !o.acted &&
        !o.retired,
    )
    .sort((a, b) => a.leadership - b.leadership)[0];
  const rear = fronts(s, c).length === 0;
  const food = Math.min(
    18000,
    Math.floor((c.food - Math.max(3500, c.troops * 0.45)) * 0.6),
    B.maxResource - t.food,
  );
  const troops = Math.min(
    6500,
    Math.max(0, c.troops - (rear ? 5000 : 18000)),
    B.maxResource - t.troops,
  );
  return {
    o,
    food,
    troops,
    legal:
      !!o &&
      c.actions > 0 &&
      c.gold >= 550 &&
      food >= 1500 &&
      c.neighbors.includes(t.id) &&
      c.ownerId === t.ownerId,
  };
}
export function convoy(
  state: GameState,
  a: Convoy,
  actor = state.playerId,
): ActionResult {
  const fail: ActionResult = {
    ok: false,
    state,
    error: "運補須為相鄰己城，並有足夠兵糧、指令與待命將領。",
  };
  if (
    !modern(state) ||
    state.pendingBattle ||
    state.pendingDefense ||
    state.status !== "playing" ||
    (state.monthResolution && actor === state.playerId)
  )
    return fail;
  const s = structuredClone(state),
    c = s.cities.find((c) => c.id === a.cityId && c.ownerId === actor),
    t = s.cities.find((c) => c.id === a.targetId);
  if (!c || !t) return fail;
  const { legal, o, food, troops } = manifest(s, c, t);
  if (!legal || !o) return fail;
  c.gold -= 550;
  c.food -= food;
  c.troops -= troops;
  c.actions--;
  o.acted = true;
  t.food += food;
  t.troops += troops;
  event(
    s,
    `${o.name}留守${c.name}，督運 ${food} 糧與 ${troops} 兵至${t.name}，支出 550 金。`,
  );
  return { ok: true, state: s };
}
