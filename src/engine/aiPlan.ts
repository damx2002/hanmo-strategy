import { manifest, type Convoy } from "./convoy";
import { siegeReason, type Siege } from "./siege";
import { petition, type PetitionOrder } from "./petitions";
import { chooseCampaign, supplyPath, fronts } from "./strategy";
import { modern, geography, type Work } from "./realm";
import type { GameState, Action } from "./types";
import type { PersonnelAction } from "./personnel";
import type { DiplomaticAction } from "./diplomacy";
import { personnelReason } from "./personnel";
import { attackProhibition, factionPower, relationOf } from "./diplomacy";
import { estimate, defenderFor } from "./combat";
import { B } from "./balance";
import { income } from "./economy";
import { planDelegatedAction } from "./delegation/planner";
export type AIIntent =
  | Convoy
  | Siege
  | PetitionOrder
  | { type: "works"; cityId: string; work: Work }
  | Action
  | PersonnelAction
  | DiplomaticAction;
export function planAI(
  s: GameState,
  actor: string,
  id: string,
  attacked: boolean,
  governed: boolean,
  diplomacyDone = false,
): AIIntent | null {
  const c = s.cities.find((c) => c.id === id && c.ownerId === actor);
  if (!c || c.actions <= 0) return null;
  const officers = s.officers
    .filter(
      (o) => o.cityId === id && o.factionId === actor && !o.acted && !o.retired,
    )
    .sort((a, b) => b.leadership - a.leadership);
  const o = officers[0];
  if (!o) return null;
  const neighbors = s.cities.filter((t) => c.neighbors.includes(t.id)),
    enemies = neighbors.filter(
      (t) => t.ownerId !== actor && !attackProhibition(s, actor, t.ownerId),
    );
  const targetPlan =
    modern(s) && !attacked && enemies.length
      ? chooseCampaign(s, c, o)[0]
      : undefined;
  const sent =
    targetPlan?.sent ??
    Math.min(c.troops - B.guard, Math.floor(c.troops * 0.8));
  const enemy = targetPlan
    ? targetPlan.ready
      ? targetPlan.target
      : undefined
    : enemies
        .sort((a, b) => a.troops - b.troops)
        .find((t) => {
          const p = estimate(c, t, o, defenderFor(s.officers, t), sent);
          return p.attack > p.defense * B.aiMargin;
        });
  if (
    !attacked &&
    enemy &&
    sent > B.guard &&
    c.food >= Math.ceil(sent * B.foodPerTroop) + 1400
  )
    return {
      type: "attack",
      cityId: id,
      officerId: o.id,
      targetId: enemy.id,
      troops: sent,
      officerIds: officers
        .slice(0, modern(s) ? Math.max(1, Math.min(3, officers.length - 1)) : 3)
        .map((o) => o.id),
    };
  if (
    modern(s) &&
    s.turn >= 18 &&
    c.actions === 3 &&
    c.gold > 1800 &&
    c.food > 9000
  ) {
    const route = supplyPath(s, c),
      next = neighbors.find((t) => t.id === route?.[1]);
    if (next) {
      const m = manifest(s, c, next);
      const rear = !enemies.length;
      const focus = fronts(s, next).length > 0;
      if (
        m.legal &&
        (rear || (focus && next.troops > c.troops && c.troops > 26000)) &&
        (next.food < next.troops * 0.8 ||
          (m.troops >= 3000 && next.troops < 95000) ||
          (rear && !focus && next.food < c.food * 0.5))
      )
        return { type: "convoy", cityId: id, targetId: next.id };
    }
  }
  if (
    s.turn >= 30 &&
    targetPlan &&
    !targetPlan.ready &&
    targetPlan.edge > 0.42 &&
    targetPlan.target.defense > 10 &&
    c.food > c.troops * 0.35 + 2500 &&
    c.gold > 2400
  ) {
    const order: Siege = {
      type: "siege",
      cityId: id,
      targetId: targetPlan.target.id,
      officerId: officers.reduce((a, b) =>
        a.intelligence > b.intelligence ? a : b,
      ).id,
    };
    if (!siegeReason(s, order, actor)) return order;
  }
  const minor =
    modern(s) && s.cities.filter((t) => t.ownerId === actor).length <= 2;
  if (!diplomacyDone && s.turn % (minor ? 4 : 12) === 0 && c.gold > 1600) {
    const adjacent = modern(s)
      ? new Set(
          s.cities
            .filter((t) => t.ownerId === actor)
            .flatMap((t) => fronts(s, t).map((v) => v.ownerId)),
        )
      : new Set<string>();
    const f = s.factions
      .filter(
        (f) =>
          f.active &&
          f.id !== actor &&
          (!minor || adjacent.has(f.id)) &&
          factionPower(s, f.id) >
            factionPower(s, actor) * (minor ? 1.18 : 1.5) &&
          !attackProhibition(s, actor, f.id) &&
          (relationOf(s, actor, f.id)?.contactUntil ?? 0) <= s.turn,
      )
      .sort(
        (a, b) =>
          Number(adjacent.has(b.id)) - Number(adjacent.has(a.id)) ||
          factionPower(s, b.id) - factionPower(s, a.id),
      )[0];
    if (f)
      return {
        type: "alliance",
        cityId: id,
        officerId: modern(s)
          ? officers.reduce((a, b) => (a.charm > b.charm ? a : b)).id
          : o.id,
        targetFactionId: f.id,
      };
  }
  // Where defeat means extinction, build a viable garrison before searching for civil servants.
  if (minor && enemies.length && c.gold > 850 && c.troops < 12000) {
    if (c.training < 73) return { type: "train", cityId: id, officerId: o.id };
    if (
      c.food > 650 + Math.ceil((c.troops + 1700) * B.troopUpkeep) * 4 &&
      c.security > 55
    )
      return {
        type: "recruit",
        cityId: id,
        officerId: officers.reduce((a, b) => (a.charm > b.charm ? a : b)).id,
      };
    if (c.security <= 55)
      return { type: "patrol", cityId: id, officerId: o.id };
  }
  if (s.turn % 6 === 2 || s.turn % 6 === 3) {
    const item = petition(s, actor);
    if (item && item.c.id === id) {
      const pick = item.choices
        .filter((x) => x.legal && x.utility > 0)
        .sort((a, b) => b.utility - a.utility)[0];
      if (pick)
        return {
          type: "petition",
          cityId: id,
          round: item.round,
          index: pick.index,
        };
    }
  }
  const free = s.officers.filter(
    (t) => !t.factionId && !t.retired && t.cityId === id,
  );
  const target = free.find((t) => t.discovered);
  if (target && c.gold > 1800) {
    const a: PersonnelAction = {
      type: "hire",
      cityId: id,
      officerId: o.id,
      targetOfficerId: target.id,
    };
    if (!personnelReason(s, a, actor)) return a;
  }
  if (!governed && free.some((t) => !t.discovered) && c.gold > 1500)
    return { type: "search", cityId: id, officerId: o.id };
  if (!c.governorId && c.gold > 1000) {
    const t = officers
      .filter((t) => (t.loyalty ?? 80) >= 50)
      .sort((a, b) => b.politics - a.politics)[0];
    if (t)
      return {
        type: "appoint",
        cityId: id,
        officerId: o.id,
        targetOfficerId: t.id,
      };
  }
  const border = neighbors.some((t) => t.ownerId !== actor);
  if (
    modern(s) &&
    s.turn > 0 &&
    c.gold > 3600 &&
    officers.some((o) => o.id === c.governorId) &&
    (c.rebuildTurn ?? 0) <= s.turn
  ) {
    const work =
      c.food < c.troops * 1.3
        ? "granary"
        : border && geography(c) === "山隘"
          ? "fort"
          : geography(c) === "都會" || geography(c) === "江港"
            ? "market"
            : "granary";
    if (!c.work || (c.work !== work && c.food < c.troops))
      return { type: "works", cityId: id, work };
  }
  // Assemble on one axis for a season. Only donors with a spare officer can march.
  if (
    modern(s) &&
    s.turn >= 8 &&
    border &&
    officers.length > 1 &&
    c.actions === 3 &&
    c.troops > 12500
  ) {
    const sectors = s.cities.filter(
      (t) => t.ownerId === actor && fronts(s, t).length,
    );
    const focus =
      sectors[(Math.floor(s.turn / 4) + actor.length) % sectors.length];
    if (focus && c.neighbors.includes(focus.id) && focus.troops < 72000) {
      const guard = Math.max(
        7500,
        Math.ceil(Math.max(0, ...enemies.map((v) => v.troops)) * 0.62),
      );
      const troops = Math.min(c.troops - guard, Math.floor(c.troops * 0.45));
      if (
        troops >= 2500 &&
        c.food >= 6000 &&
        focus.food < B.maxResource - 30000
      )
        return {
          type: "transfer",
          cityId: id,
          targetId: focus.id,
          officerId: officers.at(-1)!.id,
          troops,
          food: Math.min(25000, Math.floor(c.food * 0.32)),
        };
    }
  }
  if (!border && officers.length > 1 && c.troops > 9000) {
    const queue = [[id]],
      seen = new Set([id]);
    let route: string[] | undefined;
    if (modern(s)) route = supplyPath(s, c);
    else
      for (const p of queue) {
        const town = s.cities.find((c) => c.id === p.at(-1))!;
        if (
          p.length > 1 &&
          town.neighbors.some(
            (n) => s.cities.find((c) => c.id === n)!.ownerId !== actor,
          )
        ) {
          route = p;
          break;
        }
        for (const n of town.neighbors)
          if (
            !seen.has(n) &&
            s.cities.some((c) => c.id === n && c.ownerId === actor)
          ) {
            seen.add(n);
            queue.push([...p, n]);
          }
      }
    if (route)
      return {
        type: "transfer",
        cityId: id,
        officerId: o.id,
        targetId: route[1],
        troops: Math.floor((c.troops - 500) / 2),
        food: Math.min(Math.floor(c.food * 0.4), Math.max(0, c.food - 2400)),
      };
  }
  const weak = officers.find((t) => (t.loyalty ?? 80) < 55);
  if (weak && c.gold > 1000)
    return {
      type: "reward",
      cityId: id,
      officerId: o.id,
      targetOfficerId: weak.id,
    };
  // Stage a temporary offensive force against the weakest neighboring garrison.
  // Stocks (including legal rear supplies) can support a larger army for several
  // months; requiring perpetual local self-sufficiency locked equal armies forever.
  const rivals = neighbors.filter((t) => t.ownerId !== actor);
  const wanted = border
    ? Math.min(
        80000,
        Math.max(
          18000,
          rivals.length
            ? Math.min(...rivals.map((t) => t.troops * 2.8))
            : 18000,
        ),
      )
    : 10000;
  const newUpkeep = Math.ceil(
      (c.troops + B.recruitBase + o.charm * B.charmScale) * B.troopUpkeep,
    ),
    i = income(c);
  if (
    c.troops < wanted &&
    c.agriculture < 100 &&
    c.gold > 1000 &&
    i.food < wanted * B.troopUpkeep
  )
    return { type: "farm", cityId: id, officerId: o.id };
  if (
    c.troops < wanted &&
    c.training >= 70 &&
    c.gold > 1300 &&
    (i.food >= newUpkeep || c.food >= newUpkeep * 8) &&
    c.food - B.recruitFood + i.food - newUpkeep > 1400 + 4 * newUpkeep
  )
    return { type: "recruit", cityId: id, officerId: o.id };
  const planned = planDelegatedAction(
    { ...s, playerId: actor },
    id,
    border ? "military" : "balanced",
  );
  return planned.action;
}
