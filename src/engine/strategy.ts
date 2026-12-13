import { estimate, defenderFor } from "./combat";
import { attackProhibition } from "./diplomacy";
import { objective, geography, modern } from "./realm";
import type { City, GameState, Officer } from "./types";

// The same assessment drives the council and the AI. No knowledge of future rolls.
export function fronts(s: GameState, c: City) {
  return s.cities.filter(
    (t) =>
      c.neighbors.includes(t.id) &&
      t.ownerId !== c.ownerId &&
      !attackProhibition(s, c.ownerId, t.ownerId),
  );
}
export function threat(s: GameState, c: City) {
  return (
    Math.max(
      0,
      ...fronts(s, c).map((t) => Math.min(t.troops * 0.8, t.food / 0.22)),
    ) /
    (Math.max(500, c.troops) * (1 + c.defense * 0.009))
  );
}
export function chooseCampaign(s: GameState, c: City, o: Officer) {
  const [, goal, margin] = objective(c.ownerId, s.scenarioId);
  const targets = fronts(s, c);
  const allies =
    s.diplomacy
      ?.filter(
        (d) =>
          d.allianceUntil > s.turn && (d.a === c.ownerId || d.b === c.ownerId),
      )
      .map((d) => (d.a === c.ownerId ? d.b : d.a)) ?? [];
  const goalCity = s.cities.find((t) => t.id === goal);
  const weak = s.cities.filter((t) => t.ownerId === c.ownerId).length <= 2;
  return targets
    .map((t) => {
      const pressure = Math.max(
        0,
        ...targets.filter((v) => v !== t).map((v) => v.troops),
      );
      const reserve = Math.max(
        500,
        Math.min(
          Math.floor(c.troops * (weak ? 0.43 : 0.35)),
          Math.ceil(pressure * (weak ? 0.48 : 0.32)),
        ),
      );
      const sent = Math.min(
        c.troops - reserve,
        Math.floor(c.troops * (weak ? 0.82 : 0.8)),
        Math.floor((c.food - 1400) / 0.22),
      );
      const p = estimate(
        c,
        t,
        o,
        defenderFor(s.officers, t),
        Math.max(0, sent),
      );
      const edge = p.attack / Math.max(1, p.defense);
      const common = s.cities.some(
        (v) => allies.includes(v.ownerId) && t.neighbors.includes(v.id),
      );
      const value =
        (t.scale ?? 1) * 0.13 +
        t.neighbors.length * 0.07 +
        (t.id === goal
          ? 1
          : goalCity?.ownerId !== c.ownerId && t.neighbors.includes(goal)
            ? 0.36
            : 0) +
        (common ? 0.45 : 0) +
        (geography(t) === "山隘" ? 0.18 : 0);
      // In the fragmented 194 campaign a third party can retake a salient before
      // the next levy. Compare projected survivors and the exposed home garrison
      // against a single plausible counter-march. More risk is acceptable for a capital.
      const rivals =
        s.scenarioId === "warlords194"
          ? s.cities.filter(
              (v) =>
                v.ownerId !== c.ownerId &&
                v.ownerId !== t.ownerId &&
                t.neighbors.includes(v.id) &&
                !attackProhibition(s, c.ownerId, v.ownerId),
            )
          : [];
      const counter = Math.max(
        0,
        ...rivals.map((v) => Math.min(v.troops * 0.8, v.food / 0.22)),
      );
      const foothold = sent * (0.92 - 0.26 / Math.max(1, edge));
      const untenable =
        s.scenarioId === "warlords194" &&
        t.id !== goal &&
        (counter > foothold * 2.3 || pressure > (c.troops - sent) * 3.25);
      const ready =
        !untenable &&
        sent > 500 &&
        edge > (s.turn < 18 ? margin : Math.max(1.065, margin - 0.1));
      return {
        target: t,
        sent,
        edge,
        ready,
        untenable,
        common,
        score:
          value +
          Math.min(2, edge) -
          (pressure / Math.max(500, c.troops)) * 0.25,
      };
    })
    .sort((a, b) => Number(b.ready) - Number(a.ready) || b.score - a.score);
}
export function orderedCities(s: GameState, actor: string) {
  const owned = s.cities.filter((c) => c.ownerId === actor);
  if (!modern(s)) return owned.map((c) => c.id);
  // Supply before combat, then use the best available front before secondary ones.
  return owned
    .map((c) => {
      const o = defenderFor(s.officers, c),
        top = o && chooseCampaign(s, c, o)[0];
      return {
        id: c.id,
        score: !fronts(s, c).length
          ? 10
          : top
            ? (top.ready ? 4 : 0) + top.score
            : 0,
      };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.id);
}
export function supplyPath(s: GameState, c: City) {
  const queue = [[c]],
    seen = new Set([c.id]);
  let best: City[] | undefined,
    score = -Infinity;
  for (const path of queue) {
    const t = path.at(-1)!;
    if (t !== c && fronts(s, t).length) {
      const need =
        Math.min(2, threat(s, t)) +
        (t.food < t.troops ? 0.65 : 0) +
        (t.troops < 14000 ? 0.45 : 0) -
        path.length * 0.21;
      if (need > score) {
        score = need;
        best = path;
      }
      continue;
    }
    for (const v of s.cities)
      if (
        v.ownerId === c.ownerId &&
        t.neighbors.includes(v.id) &&
        !seen.has(v.id)
      ) {
        seen.add(v.id);
        queue.push([...path, v]);
      }
  }
  return best?.map((v) => v.id);
}
