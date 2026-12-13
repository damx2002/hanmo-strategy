import { geography } from "./realm";
import type { City } from "./types";
import { B, clamp } from "./balance";
export function income(c: City) {
  const scale = 1 + ((c.scale ?? 1) - 1) * 0.15;
  const region = geography(c);
  const goldFactor =
    c.work === "market"
      ? region === "都會" || region === "江港"
        ? 1.35
        : 1.25
      : c.work
        ? 0.85
        : 1;
  const foodFactor =
    c.work === "granary"
      ? region === "沃野"
        ? 1.35
        : 1.25
      : c.work === "market"
        ? 0.85
        : 1;
  return {
    gold: Math.floor(
      (B.goldBase + c.commerce * B.commerceIncome) *
        (B.securityIncomeBase + c.security * B.securityIncomeScale) *
        scale *
        goldFactor,
    ),
    food: Math.floor(
      (B.foodBase + c.agriculture * B.agricultureIncome) * scale * foodFactor,
    ),
    upkeep: Math.ceil(c.troops * B.troopUpkeep),
  };
}
export function settleCity(city: City): { city: City; deserters: number } {
  const c = structuredClone(city),
    i = income(c);
  c.gold = clamp(c.gold + i.gold, B.maxResource);
  const available = c.food + i.food;
  const deserters =
    available < i.upkeep ? Math.ceil(c.troops * B.desertion) : 0;
  c.food = clamp(available - i.upkeep, B.maxResource);
  c.troops = clamp(c.troops - deserters, B.maxResource);
  if (c.work === "fort")
    c.defense = clamp(c.defense + (geography(c) === "山隘" ? 6 : 4));
  c.actions = B.actions;
  return { city: c, deserters };
}
