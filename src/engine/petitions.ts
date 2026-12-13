import type { ActionResult, City, GameState } from "./types";
import { B, clamp } from "./balance";
import { modern } from "./realm";
import { event } from "./game";

// Narrative vignettes are conditional fiction, not fixed historical outcomes.
const names = {
  gold: "金",
  food: "糧",
  security: "治安",
  commerce: "商業",
  agriculture: "農業",
  training: "訓練",
  defense: "城防",
};
type Field = keyof typeof names;
type Change = Partial<Record<Field, number>>;
type Petition = { title: string; story: string; choices: [string, Change][] };
const stories: Petition[] = [
  {
    title: "流民夜渡",
    story: "數十戶人家在城門外點起了火。里正願意分田，守將卻擔心明春的軍糧。",
    choices: [
      ["開倉安置", { food: -1800, security: 12, agriculture: 6 }],
      ["雇工築壘", { gold: -650, defense: 16, security: 3 }],
    ],
  },
  {
    title: "棧道斷絕",
    story: "山雨沖斷糧道，商旅滯留。工匠說，修得通車馬的大道，便趕不上秋收。",
    choices: [
      ["拓寬商路", { gold: -800, commerce: 14, agriculture: -4 }],
      ["搶通糧道", { gold: -500, food: 2300, commerce: -4 }],
    ],
  },
  {
    title: "太學遺簡",
    story: "避亂的博士攜來兩車殘簡，城中只騰得出一座院落。軍中與鄉里都來求書。",
    choices: [
      ["設講武堂", { gold: -650, training: 14 }],
      ["置鄉學", { gold: -500, security: 9, commerce: 6 }],
    ],
  },
  {
    title: "秋糧入市",
    story: "北來的糧商願包下餘糧，軍中主簿卻想再添一批冬儲。",
    choices: [
      ["平糶換金", { food: -3000, gold: 850 }],
      ["買糧備冬", { gold: -850, food: 3000 }],
    ],
  },
  {
    title: "故壘新犁",
    story: "鄉老請求把外城荒地開作良田。若保留老營，練兵便不必再佔用村道。",
    choices: [
      ["拆壘還田", { defense: -8, agriculture: 13, security: 4 }],
      ["重修軍營", { gold: -700, training: 8, defense: 9 }],
    ],
  },
  {
    title: "沿江船戶",
    story: "船戶帶來沿途市價與水勢圖，願以船隊換取三年免徭。",
    choices: [
      ["雇船運糧", { gold: -950, food: 3500 }],
      ["減徭通市", { gold: -500, security: 6, commerce: 8 }],
    ],
  },
];
export function petition(s: GameState, actor = s.playerId) {
  const round = Math.floor(s.turn / 6),
    f = s.factions.find((f) => f.id === actor);
  if (
    !modern(s) ||
    s.status !== "playing" ||
    !f?.active ||
    f.lastPetition === round ||
    s.turn % 6 < 2 ||
    s.turn % 6 > 3
  )
    return;
  const owned = s.cities.filter((c) => c.ownerId === actor);
  const c = owned[(round + actor.length) % owned.length];
  if (!c) return;
  const story =
    stories[(round + (s.scenarioId === "three214" ? 1 : 0)) % stories.length];
  const officer = s.officers
    .filter(
      (o) =>
        o.cityId === c.id && o.factionId === actor && !o.acted && !o.retired,
    )
    .sort((a, b) => b.politics - a.politics)[0];
  const choices = story.choices.map(([label, delta], index) => {
    const entries = Object.entries(delta) as [Field, number][];
    const changes = entries.map(([field, amount]) => ({
      field,
      value:
        clamp(
          c[field] + amount,
          field === "food" || field === "gold" ? B.maxResource : 100,
        ) - c[field],
    }));
    const text = changes
      .map(({ field, value }) => names[field] + (value >= 0 ? "+" : "") + value)
      .join("　");
    const legal =
      !!officer &&
      c.actions > 0 &&
      entries.every(([field, n]) => c[field] + n >= 0) &&
      changes.some((x) => x.value > 0);
    const utility = changes.reduce(
      (n, { field, value }) => n + value * weight(c, field),
      0,
    );
    return { index, label, text, legal, utility, changes };
  });
  return { round, c, story, officer, choices };
}
function weight(c: City, k: Field) {
  if (k === "food") return c.food < c.troops ? 0.015 : 0.002;
  if (k === "gold") return c.gold < 1500 ? 0.025 : 0.007;
  if (k === "security") return c.security < 65 ? 2 : 1;
  return 1;
}
export type PetitionOrder = {
  type: "petition";
  cityId: string;
  round: number;
  index: number;
};
export function decide(
  state: GameState,
  a: PetitionOrder,
  actor = state.playerId,
): ActionResult {
  const p = petition(state, actor),
    choice = p?.choices[a.index];
  if (
    !p ||
    p.round !== a.round ||
    p.c.id !== a.cityId ||
    !Number.isInteger(a.index) ||
    !choice?.legal ||
    !p.officer ||
    state.pendingBattle ||
    state.pendingDefense ||
    (state.monthResolution && actor === state.playerId)
  )
    return {
      ok: false,
      state,
      error: "議案已變更，或無可用城令、武將及資源。",
    };
  const s = structuredClone(state),
    c = s.cities.find((c) => c.id === a.cityId)!;
  s.factions.find((f) => f.id === actor)!.lastPetition = p.round;
  s.officers.find((o) => o.id === p.officer!.id)!.acted = true;
  c.actions--;
  for (const x of choice.changes) c[x.field] += x.value;
  event(
    s,
    `${p.story.title}｜${p.officer.name}在${c.name}${choice.label}，${choice.text}。`,
  );
  return { ok: true, state: s };
}
