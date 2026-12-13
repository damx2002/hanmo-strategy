import { arrivals, alliedBorder, modern } from "./realm";
import { clamp, B } from "./balance";
import type { GameState } from "./types";
import { income, settleCity } from "./economy";
import { settlePersonnel } from "./personnel";
import { checkResult, event } from "./game";
export function finishEconomy(state: GameState): GameState {
  const s = structuredClone(state);
  if (s.delegation?.report?.turn === s.turn) s.delegation.report.economy = [];
  s.cities = s.cities.map((c) => {
    const r = settleCity(c);
    if (modern(s) && alliedBorder(s, c)) {
      const trade = c.ownerId === "sun" ? 240 : 160;
      r.city.gold = clamp(r.city.gold + trade, B.maxResource);
    }
    if (s.delegation?.report?.turn === s.turn && c.ownerId === s.playerId) {
      const i = income(c);
      (s.delegation.report.economy ??= []).push({
        cityId: c.id,
        name: c.name,
        gold: r.city.gold - c.gold,
        food: i.food,
        upkeep: i.upkeep,
        netFood: r.city.food - c.food,
        deserters: r.deserters,
      });
    }
    if (r.deserters)
      event(
        s,
        `${c.name}缺糧，${r.deserters.toLocaleString("zh-TW")}名士兵逃散。`,
      );
    return r.city;
  });
  s.officers.forEach((o) => {
    o.acted = false;
  });
  s.turn++;
  s.month++;
  if (s.month > 12) {
    s.year++;
    s.month = 1;
  }
  event(
    s,
    "月結完成：商稅入庫、糧食入倉、軍糧支出已結算。各城指令與武將行動重置。",
  );
  settlePersonnel(s);
  arrivals(s);
  return checkResult(s);
}
