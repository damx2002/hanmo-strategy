import { it, expect, vi, afterEach } from "vitest";
import { newScenarioGame } from "../data/scenarios";
import { SAVE_KEY, serialize, deserialize, isGameState } from "../engine/save";
import { readSlot, writeSlot, switchCampaign } from "../engine/archive";
import { arrivals, buildWorks, award } from "../engine/realm";
import { income, settleCity } from "../engine/economy";
import { finishEconomy } from "../engine/monthEconomy";
import { petition, decide } from "../engine/petitions";
import { siege, type Siege } from "../engine/siege";
import { chooseCampaign, orderedCities } from "../engine/strategy";
import { beginTactical, createBattle } from "../engine/tactical/createBattle";
import { applyTactical, completeTactical } from "../engine/tactical/resolve";
import { runTacticalPhase } from "../engine/tactical/ai";
import { formation } from "../engine/tactical/damage";
import { simulateWorld } from "./helpers/simulateWorld";
const setup = () => {
  const s = newScenarioGame("warlords194", "cao", 482);
  const c = s.cities.find((c) => c.id === "chenliu")!,
    t = s.cities.find((t) => t.id === "puyang")!;
  const o = s.officers.find((o) => o.id === c.governorId)!;
  const order = { cityId: c.id, targetId: t.id, officerId: o.id, troops: 6300 };
  return { s, c, o, t, order };
};
afterEach(() => vi.unstubAllGlobals());
it.each(["market", "granary", "fort"] as const)(
  "興建 %s 實扣與冷卻",
  (work) => {
    const { s, c, o } = setup(),
      raw = serialize(s);
    const r = buildWorks(s, c.id, work);
    expect(r.ok).toBe(true);
    const x = deserialize(serialize(r.state)),
      a = x.cities.find((v) => v.id === c.id)!;
    expect([
      a.gold,
      a.actions,
      x.officers.find((v) => v.id === o.id)?.acted,
    ]).toEqual([c.gold - 1200, 2, true]);
    expect(serialize(s)).toBe(raw);
    const i = income(c),
      j = income(a);
    if (work === "fort") expect(settleCity(a).city.defense).toBe(a.defense + 4);
    if (work === "granary")
      expect(j.food > i.food && j.gold < i.gold).toBe(true);
    if (work === "market")
      expect(j.gold > i.gold && j.food < i.food).toBe(true);
    expect(
      buildWorks(finishEconomy(x), c.id, work === "market" ? "fort" : "market")
        .ok,
    ).toBe(false);
  },
);
it("盟市不重複計入且到期停收", () => {
  const { s, c } = setup();
  s.diplomacy = [
    { a: "bu", b: "cao", relation: 0, allianceUntil: 1, truceUntil: 0 },
    { a: "cao", b: "jue", relation: 0, allianceUntil: 1, truceUntil: 0 },
  ];
  const get = () =>
    finishEconomy(s).cities.find((x) => x.id === c.id)!.gold - c.gold;
  expect(get()).toBe(income(c).gold + 160);
  s.turn++;
  expect(get()).toBe(income(c).gold);
});
it("新年只出仕一次，早於年份拒收舊檔冒入的武將", () => {
  const { s } = setup();
  s.year = 207;
  arrivals(s);
  arrivals(s);
  expect(s.officers.filter((o) => o.name === "諸葛亮")).toHaveLength(1);
  expect(isGameState(s)).toBe(true);
  s.year = 206;
  expect(isGameState(s)).toBe(false);
});
it("舊世界不擴增新人物", () => {
  const s = newScenarioGame("legacy", "cao");
  s.year = 220;
  arrivals(s);
  expect(s.officers).toHaveLength(30);
  expect(petition(s)).toBeUndefined();
});
it("每四功一次晉秩，達上限不重複成長", () => {
  const { s, o } = setup();
  o.leadership = 50;
  for (let i = 0; i < 20; i++) award(s, o, 2);
  expect([o.merit, o.leadership]).toEqual([12, 56]);
  expect(isGameState(s)).toBe(true);
});
it("來書不重複結算，逾期拒絕", () => {
  const { s } = setup();
  s.turn = 2;
  const p = petition(s)!,
    a = { type: "petition" as const, cityId: p.c.id, round: p.round, index: 0 };
  const r = decide(s, a);
  expect(r.ok).toBe(true);
  const n = deserialize(serialize(r.state));
  expect(n.cities.find((x) => x.id === p.c.id)?.food).toBe(p.c.food - 1800);
  expect(decide(n, a).ok).toBe(false);
  expect(decide({ ...s, turn: 4 }, a).ok).toBe(false);
  expect(decide({ ...s, turn: 8 }, a).ok).toBe(false);
});
it("圍城須留足成本、遵守條約、每城每月限一次", () => {
  const { s, c, t, o } = setup();
  c.troops = 18000;
  const a: Siege = {
    type: "siege",
    cityId: c.id,
    targetId: t.id,
    officerId: o.id,
  };
  const r = siege(s, a);
  expect(r.ok).toBe(true);
  const n = deserialize(serialize(r.state));
  const next = n.cities.find((x) => x.id === c.id)!;
  expect([next.gold, next.food, next.troops, next.actions]).toEqual([
    c.gold - 700,
    c.food - 1800,
    c.troops,
    2,
  ]);
  expect(n.cities.find((x) => x.id === t.id)?.defense).toBe(
    t.defense - 12 - Math.floor(o.intelligence / 10),
  );
  expect(
    siege(n, {
      ...a,
      officerId: n.officers.find(
        (x) => x.cityId === c.id && !x.acted && x.factionId === "cao",
      )!.id,
    }).ok,
  ).toBe(false);
  s.diplomacy = [
    { a: "bu", b: "cao", relation: 0, allianceUntil: 1, truceUntil: 0 },
  ];
  expect(siege(s, a).ok).toBe(false);
});
it("多軸出兵只產生整數且不會透支", () => {
  const { s, c, o } = setup();
  for (const n of [501, 1401, 7799, 9891, 17003, 89871]) {
    c.troops = n;
    for (const a of chooseCampaign(s, c, o).filter((x) => x.ready)) {
      expect(Number.isInteger(a.sent)).toBe(true);
      expect(n - a.sent).toBeGreaterThanOrEqual(500);
      expect(Math.ceil(a.sent * 0.22) + 1400).toBeLessThanOrEqual(c.food);
    }
  }
  expect(orderedCities(s, "cao").sort()).toEqual(["chenliu", "xuchang"]);
});
it("缺糧、負數與資料異常無法興建或讀入", () => {
  const { s, c } = setup();
  c.gold = 1199;
  expect(buildWorks(s, c.id, "market").ok).toBe(false);
  c.rebuildTurn = -1;
  expect(isGameState(s)).toBe(false);
});
it("舊版 V3 戰場保留原地形及指令", () => {
  const { s, order } = setup();
  const b = createBattle(s, order, false);
  const r = beginTactical(s, order).state;
  r.pendingBattle = b;
  expect(deserialize(serialize(r)).pendingBattle).toEqual(b);
  expect(applyTactical(r, { type: "rally", unitId: "attacker-0" }).ok).toBe(
    false,
  );
});
it("擂鼓僅限本方一次，不耗種子，不復活潰軍", () => {
  const { s, order } = setup(),
    r = beginTactical(s, order).state;
  const b = r.pendingBattle!,
    [u, v, w] = b.units;
  const a = { type: "rally" as const, unitId: u.id };
  expect(applyTactical(r, a).ok).toBe(false);
  u.morale = 60;
  v.morale = 20;
  v.routed = true;
  w.morale = 50;
  const n = deserialize(serialize(applyTactical(r, a).state));
  expect(n.pendingBattle!.units.slice(0, 3).map((x) => x.morale)).toEqual([
    84, 20, 74,
  ]);
  expect(n.seed).toBe(r.seed);
  expect(applyTactical(n, { ...a, unitId: w.id }).ok).toBe(false);
  expect(n.pendingBattle!.orders?.defender).toBe(true);
});
it("真實站位決定步兵掩護與夾擊", () => {
  const { s, order } = setup(),
    b = createBattle(s, order);
  const [inf, cav, , guard, foe] = b.units;
  inf.x = 3;
  inf.y = 2;
  cav.x = 4;
  cav.y = 3;
  foe.x = 4;
  foe.y = 2;
  guard.x = 5;
  guard.y = 2;
  const r = formation(b, cav, foe);
  expect(r.attack).toBeGreaterThan(1);
  expect(r.defense).toBeGreaterThan(1);
  inf.routed = true;
  guard.routed = true;
  expect(formation(b, cav, foe)).toEqual({ attack: 1, defense: 1 });
});
it.each([91, 180, 702, 1440])(
  "新戰雙方委任、逐階段讀回、士兵守恆及重複結算拒絕 %i",
  (seed) => {
    const { s, order } = setup();
    s.seed = seed;
    let g = beginTactical(s, order).state;
    for (let i = 0; i < 32 && g.pendingBattle!.status === "active"; i++) {
      const b = g.pendingBattle!,
        next = runTacticalPhase(b, b.phase);
      g = deserialize(
        serialize({ ...g, pendingBattle: next, seed: next.seed }),
      );
    }
    const r = completeTactical(g, seed);
    expect(r.ok).toBe(true);
    const n = r.state,
      b = n.battles[0];
    expect(isGameState(n)).toBe(true);
    const sum = (x: typeof s) => x.cities.reduce((a, c) => a + c.troops, 0);
    expect(sum(n)).toBe(
      sum(s) - b.attackLoss - b.defenseLoss - (b.defenseRouted ?? 0),
    );
    expect(completeTactical(n, seed).ok).toBe(false);
    expect(n.chronicle?.attacks).toBe(1);
  },
);
it("手動槽獨立，切換保留自動進度，空間不足中止", () => {
  const { s } = setup(),
    other = newScenarioGame("three214", "liu");
  const db = new Map([[SAVE_KEY, serialize(s)]]);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => db.get(k) ?? null,
    setItem: (k: string, v: string) => db.set(k, v),
  });
  expect(writeSlot("一", s)).toBe("");
  expect(switchCampaign(other)).toBe("");
  expect(readSlot("前局").state).toEqual(s);
  expect(readSlot("一").state).toEqual(s);
  expect(db.get(SAVE_KEY)).toBe(serialize(other));
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => db.get(k) ?? null,
    setItem: () => {
      throw Error("quota");
    },
  });
  expect(switchCampaign(s)).toBeTruthy();
  expect(db.get(SAVE_KEY)).toBe(serialize(other));
});
it("合法 AI 戰役覆亡可讀回終局", () => {
  const r = simulateWorld(newScenarioGame("three214", "lu", 1224), 30);
  expect(r.state.status).toBe("lost");
  expect(deserialize(serialize(r.state)).status).toBe("lost");
}, 30000);
import { convoy, manifest } from "../engine/convoy";
it("運補不複製兵糧，主將留在原城且消耗行動", () => {
  const { s, c, t } = setup(),
    friend = s.cities.find((x) => x.id === "xuchang")!;
  const a = { type: "convoy" as const, cityId: c.id, targetId: friend.id };
  expect(convoy(s, { ...a, targetId: t.id }).ok).toBe(false);
  const m = manifest(s, c, friend),
    r = convoy(s, a);
  expect(r.ok).toBe(true);
  const next = deserialize(serialize(r.state));
  const pair = next.cities.filter((x) => [c.id, friend.id].includes(x.id));
  for (const k of ["troops", "food", "gold"] as const)
    expect(pair[0][k] + pair[1][k]).toBe(
      c[k] + friend[k] - (k === "gold" ? 550 : 0),
    );
  expect(next.officers.find((x) => x.id === m.o!.id)).toMatchObject({
    cityId: c.id,
    acted: true,
  });
  expect(next.cities.find((x) => x.id === friend.id)!.food).toBe(
    friend.food + m.food,
  );
});
it("214 年 4801 戰局不再停滯百月", () => {
  const r = simulateWorld(newScenarioGame("three214", "cao", 4801), 120);
  expect(r.quiet).toBeLessThan(30);
  expect(r.state.status).toBe("won");
  expect(r.emptyFood).toBeLessThan(40);
}, 60000);
it("群雄前線先查第三方反攻，且不把無糧大軍當作可出動兵力", () => {
  const { s, c, t, o } = setup();
  c.neighbors = [t.id];
  c.troops = 20000;
  c.food = 20000;
  t.troops = 1200;
  const rival = s.cities.find(
    (x) => x.ownerId !== t.ownerId && x.ownerId !== c.ownerId,
  )!;
  t.neighbors = [c.id, rival.id];
  rival.troops = 95000;
  rival.food = 50000;
  expect(chooseCampaign(s, c, o)[0]).toMatchObject({
    untenable: true,
    ready: false,
  });
  rival.food = 0;
  expect(chooseCampaign(s, c, o)[0]).toMatchObject({
    untenable: false,
    ready: true,
  });
});
it("自訂開局種子不可溢位或被後續隨機狀態取代", () => {
  const { s } = setup();
  s.initialSeed = s.seed;
  s.seed = 121;
  expect(deserialize(serialize(s)).initialSeed).toBe(482);
  expect(isGameState({ ...s, initialSeed: 4294967296 })).toBe(false);
});
