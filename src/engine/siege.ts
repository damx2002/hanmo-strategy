import { attackProhibition } from "./diplomacy";
import { modern } from "./realm";
import { event } from "./game";
import type { GameState, ActionResult } from "./types";

export interface Siege {
  type: "siege";
  cityId: string;
  targetId: string;
  officerId: string;
}
export function siegeReason(s: GameState, a: Siege, actor = s.playerId) {
  const c = s.cities.find((t) => t.id === a.cityId && t.ownerId === actor);
  const target = s.cities.find(
    (t) => t.id === a.targetId && t.ownerId !== actor,
  );
  const o = s.officers.find(
    (t) =>
      t.id === a.officerId && t.cityId === a.cityId && t.factionId === actor,
  );
  if (
    !modern(s) ||
    s.status !== "playing" ||
    s.pendingDefense ||
    s.pendingBattle ||
    (s.monthResolution && actor === s.playerId)
  )
    return "此時無法圍城。";
  if (!c || !target || !c.neighbors.includes(target.id))
    return "只能圍困鄰接敵城。";
  if (attackProhibition(s, actor, target.ownerId)) return "條約期間不可圍城。";
  if (target.siegeTurn === s.turn || target.defense === 0)
    return "目標已遭圍困或城防已破。";
  if (!o || o.acted || o.retired || !c.actions) return "需一令及待命武將。";
  if (c.troops < Math.max(8000, target.troops * 0.85))
    return "需八千兵，且不低於守軍的 85%。";
  if (c.gold < 700 || c.food < 1800) return "需 700 金及 1,800 糧。";
  return "";
}
export function siege(
  state: GameState,
  a: Siege,
  actor = state.playerId,
): ActionResult {
  const error = siegeReason(state, a, actor);
  if (error) return { ok: false, state, error };
  const s = structuredClone(state),
    c = s.cities.find((t) => t.id === a.cityId)!,
    t = s.cities.find((t) => t.id === a.targetId)!,
    o = s.officers.find((x) => x.id === a.officerId)!;
  c.gold -= 700;
  c.food -= 1800;
  c.actions--;
  o.acted = true;
  const loss = Math.min(t.defense, 12 + Math.floor(o.intelligence / 10));
  t.defense -= loss;
  t.siegeTurn = s.turn;
  event(
    s,
    `${o.name}自${c.name}進逼${t.name}，圍困使城防下降 ${loss}。支出 700 金、1,800 糧。`,
  );
  return { ok: true, state: s };
}
