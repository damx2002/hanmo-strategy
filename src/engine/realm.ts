import type { City, GameState, Officer, ActionResult } from "./types";
import { historicalOfficers, historicalRating } from "../data/world/officers";
import { event } from "./game";

export const modern = (s: GameState) =>
  s.scenarioId === "warlords194" || s.scenarioId === "three214";
const aims: Record<string, [string, string, number]> = {
  cao: ["奉迎天子", "luoyang", 1.15],
  liu: ["據荊入蜀", "chengdu", 1.21],
  sun: ["經略江東", "jianye", 1.16],
  bu: ["虎踞中原", "chenliu", 1.07],
  yuan: ["雄踞河北", "ji", 1.16],
  ma: ["馳騁關中", "changan", 1.14],
  shu: ["逐鹿淮南", "lujiang", 1.17],
  biao: ["扼守荊襄", "wan", 1.26],
  zhang: ["北據劍門", "hanzhong", 1.26],
  lu: ["東出秦嶺", "changan", 1.24],
  gongsun: ["白馬南下", "nanpi", 1.13],
  liaodong: ["遼東入關", "beiping", 1.23],
  kong: ["結援青徐", "xiapi", 1.25],
  yao: ["拒守長江", "lujiang", 1.24],
  lang: ["吳越連城", "wu", 1.2],
  yang: ["越太行", "ye", 1.19],
  jue: ["據關東進", "xuchang", 1.13],
  han: ["西涼牧馬", "tianshui", 1.15],
  gong: ["跨海西進", "beiping", 1.21],
};
export const ambition = (id: string) =>
  aims[id] ?? (["經略山河", "luoyang", 1.22] as [string, string, number]);
export function objective(
  id: string,
  scenario?: string,
): [string, string, number] {
  if (scenario === "three214" && id === "sun")
    return ["北取淮南", "shouchun", 1.21];
  if (scenario === "three214" && id === "cao")
    return ["南下荊州", "jiangling", 1.15];
  if (scenario === "warlords194" && id === "liu")
    return ["立足徐州", "beihai", 1.21];
  return ambition(id);
}
export const geography = (c: City) =>
  [
    "hanzhong",
    "zitong",
    "yongan",
    "shangdang",
    "tianshui",
    "jinyang",
    "jianning",
    "anding",
  ].includes(c.id)
    ? "山隘"
    : [
          "jiangling",
          "jiangxia",
          "chaisang",
          "lujiang",
          "jianye",
          "wu",
          "xiangyang",
          "changsha",
          "shouchun",
          "xiapi",
        ].includes(c.id)
      ? "江港"
      : c.scale === 3 || c.neighbors.length >= 4
        ? "都會"
        : "沃野";
export const works = {
  granary: ["屯田", "糧 +25% · 金 −15%"],
  market: ["互市", "金 +25% · 糧 −15%"],
  fort: ["堡寨", "月修城防 4 · 金 −15%"],
} as const;
export type Work = keyof typeof works;
export function buildWorks(
  state: GameState,
  id: string,
  work: Work,
  actor = state.playerId,
): ActionResult {
  const fail = (error: string): ActionResult => ({ ok: false, error, state });
  if (
    !modern(state) ||
    !Object.hasOwn(works, work) ||
    state.status !== "playing" ||
    state.pendingBattle ||
    state.pendingDefense ||
    (state.monthResolution && actor === state.playerId)
  )
    return fail("此時不能興建。");
  const s = structuredClone(state),
    c = s.cities.find((c) => c.id === id && c.ownerId === actor);
  if (
    !c ||
    c.actions < 1 ||
    c.gold < 1200 ||
    c.work === work ||
    (c.rebuildTurn ?? 0) > s.turn
  )
    return fail("需一令及 1,200 金，六個月內不可改建。");
  const o = s.officers.find(
    (o) =>
      o.id === c.governorId &&
      o.cityId === id &&
      o.factionId === actor &&
      !o.acted &&
      !o.retired,
  );
  if (!o) return fail("需本城太守待命。");
  c.work = work;
  c.rebuildTurn = s.turn + 6;
  c.gold -= 1200;
  c.actions--;
  o.acted = true;
  event(s, `${o.name}於${c.name}興辦${works[work][0]}，支出 1,200 金。`);
  return { ok: true, state: s };
}
export const skillBook: Record<string, [string, string]> = {
  曹操: ["用賢", "治理成長 +25%"],
  劉備: ["仁望", "招攬敵將 +12 個百分點"],
  孫權: ["合縱", "交涉率 +12 個百分點"],
  諸葛亮: ["木牛流馬", "治理成長 +25%"],
  荀彧: ["王佐", "治理成長 +25%"],
  魯肅: ["聯衡", "交涉率 +12 個百分點"],
  呂布: ["飛將", "騎兵平原突擊 +22%"],
  馬超: ["鐵騎", "騎兵平原突擊 +22%"],
  孫策: ["小霸王", "近戰攻擊 +14%"],
  關羽: ["威震", "近戰攻擊 +14%"],
  張飛: ["燕人", "近戰攻擊 +14%"],
  趙雲: ["龍膽", "受擊防禦 +15%"],
  曹仁: ["堅壁", "受擊防禦 +15%"],
  黃忠: ["神射", "弓兵攻擊 +20%"],
  太史慈: ["善射", "弓兵攻擊 +20%"],
  周瑜: ["火攻", "火計率 +12 個百分點"],
  陸遜: ["連營", "火計率 +12 個百分點"],
  郭嘉: ["奇謀", "火計率 +12 個百分點"],
};
export function award(s: GameState, o: Officer | undefined, amount: number) {
  if (!o || !modern(s)) return;
  const old = o.merit ?? 0;
  o.merit = Math.min(12, old + amount);
  if (Math.floor(o.merit / 4) > Math.floor(old / 4)) {
    o.leadership = Math.min(100, o.leadership + 2);
    o.loyalty = Math.min(100, (o.loyalty ?? 80) + 5);
    event(s, `${o.name}以戰功晉秩，統率與忠誠提升。`);
  }
}
export const eligible = (scenario: string | undefined, year: number) =>
  historicalOfficers.filter(
    (h) => h.from > (scenario === "warlords194" ? 194 : 214) && h.from <= year,
  );
export function arrivals(s: GameState) {
  if (!modern(s) || s.month !== 1) return;
  for (const h of eligible(s.scenarioId, s.year)) {
    if (
      h.from !== s.year ||
      s.year > h.until ||
      s.officers.some((o) => o.id === h.id)
    )
      continue;
    const home: Record<string, string> = {
      諸葛亮: "襄陽",
      孫權: "吳",
      司馬懿: "洛陽",
      陸遜: "吳",
      曹丕: "鄴",
    };
    const c =
      s.cities.find((c) => c.name === home[h.name]) ??
      s.cities[h.name.charCodeAt(0) % s.cities.length];
    s.officers.push({
      id: h.id,
      name: h.name,
      ...historicalRating(h),
      born: h.born,
      died: h.died,
      availableFrom: h.from,
      cityId: c.id,
      factionId: null,
      discovered: true,
      acted: false,
      loyalty: 35,
      traits: [
        h.role === "s"
          ? "軍師"
          : h.role === "c"
            ? "能吏"
            : h.role === "m"
              ? "猛將"
              : "統御",
      ],
    });
    event(s, `士人出山｜${h.name}現身${c.name}，當地及鄰城可派使登用。`);
  }
}
export function alliedBorder(s: GameState, c: City) {
  return (
    s.diplomacy?.some(
      (d) =>
        d.allianceUntil > s.turn &&
        (d.a === c.ownerId || d.b === c.ownerId) &&
        s.cities.some(
          (t) =>
            c.neighbors.includes(t.id) &&
            t.ownerId === (d.a === c.ownerId ? d.b : d.a),
        ),
    ) ?? false
  );
}
