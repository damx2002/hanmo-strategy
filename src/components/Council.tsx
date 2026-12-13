import { convoy, manifest } from "../engine/convoy";
import { siege, siegeReason, type Siege } from "../engine/siege";
import { useState } from "react";
import type { City, GameState } from "../engine/types";
import {
  buildWorks,
  geography,
  modern,
  objective,
  works,
  type Work,
  alliedBorder,
} from "../engine/realm";
import { chooseCampaign, fronts, threat } from "../engine/strategy";
import { income } from "../engine/economy";

const customs: Record<string, string> = {
  cao: "屯田令 · 開墾成長多兩成",
  liu: "納士 · 登用初忠多 10",
  sun: "通商 · 盟境每月多 80 金",
  bu: "驍騎 · 每次訓練多 4",
};
const portraits = ["曹操", "劉備", "孫策", "孫權", "呂布", "袁紹"];
export function Portrait({ name, color }: { name: string; color: string }) {
  const i = portraits.indexOf(name);
  return i < 0 ? (
    <span className="lord-seal" style={{ color }}>
      {name[0]}
    </span>
  ) : (
    <span
      className="portrait"
      aria-hidden="true"
      style={{
        backgroundPosition: (i % 3) * 50 + "% " + Math.floor(i / 3) * 100 + "%",
      }}
    />
  );
}
export function Council({
  s,
  select,
}: {
  s: GameState;
  select: (id: string) => void;
}) {
  const owned = s.cities.filter((c) => c.ownerId === s.playerId);
  if (!modern(s) || !owned.length) return null;
  const [title, goal] = objective(s.playerId, s.scenarioId);
  const target = s.cities.find((c) => c.id === goal)!;
  const danger = owned
    .map((c) => ({ c, ratio: threat(s, c) }))
    .filter((x) => x.ratio >= 0.92)
    .sort((a, b) => b.ratio - a.ratio);
  const food = owned.filter((c) => {
    const i = income(c);
    return i.food < i.upkeep && c.food + 3 * (i.food - i.upkeep) < 1400;
  });
  const candidates = owned
    .flatMap((c) => {
      const o = s.officers
        .filter(
          (o) =>
            o.cityId === c.id &&
            o.factionId === s.playerId &&
            !o.acted &&
            !o.retired,
        )
        .sort((a, b) => b.leadership - a.leadership)[0];
      return c.actions && o
        ? chooseCampaign(s, c, o)
            .filter((a) => a.ready)
            .map((a) => ({ ...a, c, o }))
        : [];
    })
    .sort((a, b) => b.score - a.score);
  const front = owned
    .filter((c) => fronts(s, c).length)
    .sort((a, b) => b.actions - a.actions || b.troops - a.troops)[0];
  const king = s.factions.find((f) => f.id === s.playerId)!;
  const focus =
    food[0] ?? danger[0]?.c ?? candidates[0]?.c ?? front ?? owned[0];
  const advise = food.length
    ? "三月內糧庫告急，先運糧"
    : danger.length
      ? "鄰軍壓境，保留援軍"
      : candidates.length
        ? "有機會攻下" + candidates[0].target.name
        : front
          ? "整訓前線，調集兵糧"
          : "委任後方，備戰盟約到期";
  return (
    <details className="council">
      <summary>
        <b>軍師議事</b>　{focus.name} · {advise}
      </summary>
      <div className="aim">
        <Portrait name={king.name} color={king.color} />
        <div>
          <strong>
            {title}　{target.name}{" "}
            {target.ownerId === s.playerId ? "已入版圖" : "尚待攻取"}
          </strong>
          <div>{customs[s.playerId] ?? "固守根據地，控制要道"}</div>
          <small>階段目標不影響統一勝負</small>
        </div>
      </div>
      {food.map((c) => (
        <button key={c.id} onClick={() => select(c.id)}>
          補給 {c.name}　月缺 {income(c).upkeep - income(c).food} 糧
        </button>
      ))}
      {danger.slice(0, 3).map(({ c }) => (
        <button key={c.id} onClick={() => select(c.id)}>
          守 {c.name}　鄰敵{" "}
          {fronts(s, c)
            .map((t) => t.name)
            .join("、")}
        </button>
      ))}
      {candidates.slice(0, 3).map(({ c, o, sent, target, common }) => (
        <button key={c.id + target.id} onClick={() => select(c.id)}>
          {c.name} → {target.name}　{o.name}領 {sent} 兵
          {common ? " · 盟友接壤" : ""}
        </button>
      ))}
      {!food.length && !danger.length && !candidates.length && (
        <button onClick={() => select(focus.id)}>前往{focus.name}城務</button>
      )}
      <p className="hint">
        依當前兵糧與守備估算，未計援軍與親戰操作。點選建議只會開啟城務。
      </p>
    </details>
  );
}
export function Construction({
  s,
  c,
  commit,
}: {
  s: GameState;
  c: City;
  commit: (s: GameState) => void;
}) {
  const [msg, setMsg] = useState(""),
    [transport, sent] = useState(""),
    [alert, show] = useState("");
  if (!modern(s)) return null;
  const brain = s.officers
    .filter(
      (o) =>
        o.cityId === c.id &&
        o.factionId === s.playerId &&
        !o.acted &&
        !o.retired,
    )
    .sort((a, b) => b.intelligence - a.intelligence)[0];
  const governor = s.officers.find((o) => o.id === c.governorId);
  const disabled =
    s.status !== "playing" ||
    !!s.monthResolution ||
    !c.actions ||
    !governor ||
    governor.acted ||
    c.gold < 1200 ||
    (c.rebuildTurn ?? 0) > s.turn;
  return (
    <>
      <details className="works">
        <summary>
          {geography(c)} · {c.work ? works[c.work][0] : "未興建"}　
          {c.ownerId === s.playerId ? "太守施政" : "城邑地利"}
        </summary>
        <p>
          每城一項，改建取代舊制。支出 1,200
          金、一令及太守行動，六個月後可改建。占領時保留。
        </p>
        {(Object.keys(works) as Work[]).map((w) => {
          const i = income({ ...c, work: w });
          return (
            <button
              key={w}
              disabled={c.ownerId !== s.playerId || disabled || c.work === w}
              onClick={() => {
                const r = buildWorks(s, c.id, w);
                if (r.ok) {
                  commit(r.state);
                  setMsg(works[w][0] + "已啟用，支出 1,200 金。");
                } else setMsg(r.error);
              }}
            >
              <b>{works[w][0]}</b>　月金 {i.gold} · 產糧 {i.food}
              {w === "fort"
                ? " · 修城 +" + (geography(c) === "山隘" ? 6 : 4)
                : ""}
            </button>
          );
        })}
        <p role="status">
          {msg ||
            ((c.rebuildTurn ?? 0) > s.turn
              ? "尚需 " + (c.rebuildTurn! - s.turn) + " 月可改建"
              : !governor
                ? "請先任命太守"
                : governor.acted
                  ? "太守本月已行動"
                  : "預估不含盟市紅利。沃野利屯田，江港與都會利互市，山隘利堡寨。")}
        </p>
      </details>
      {c.ownerId === s.playerId && fronts(s, c).length > 0 && (
        <details className="works">
          <summary>圍城備戰 · 消耗敵城防禦</summary>
          <p>
            花 700 金、1,800
            糧、一令及一將。每座目標每月限一次，無法直接占領。將領依待命智力選派。
          </p>
          {fronts(s, c).map((t) => {
            const a: Siege = {
              type: "siege",
              cityId: c.id,
              targetId: t.id,
              officerId: brain?.id ?? "",
            };
            const reason = siegeReason(s, a);
            return (
              <button
                key={t.id}
                disabled={!!reason}
                onClick={() => {
                  const r = siege(s, a);
                  if (r.ok) {
                    commit(r.state);
                    show(r.state.events[0]);
                  }
                }}
              >
                {t.name} · 城防 {t.defense}　
                {reason ||
                  brain?.name +
                    "圍城 −" +
                    Math.min(
                      t.defense,
                      12 + Math.floor((brain?.intelligence ?? 0) / 10),
                    )}
              </button>
            );
          })}
          <p role="status">{alert}</p>
        </details>
      )}
      {c.ownerId === s.playerId &&
        c.neighbors.some((id) =>
          s.cities.some((t) => t.id === id && t.ownerId === s.playerId),
        ) && (
          <details className="works">
            <summary>鄰城運補 · 武將留守</summary>
            <p>
              花 550 金及一令，派待命武將督運後留城。先留守備與口糧，不足 1,500
              糧不啟運。若需指定數量或移動武將，使用下方調動。
            </p>
            {s.cities
              .filter(
                (t) => c.neighbors.includes(t.id) && t.ownerId === s.playerId,
              )
              .map((t) => {
                const m = manifest(s, c, t);
                return (
                  <button
                    key={t.id}
                    disabled={!m.legal || !!s.monthResolution}
                    onClick={() => {
                      const r = convoy(s, {
                        type: "convoy",
                        cityId: c.id,
                        targetId: t.id,
                      });
                      if (r.ok) {
                        commit(r.state);
                        sent(r.state.events[0]);
                      }
                    }}
                  >
                    {t.name}　{m.o?.name ?? "無待命武將"} · 兵 {m.troops}／糧{" "}
                    {Math.max(0, m.food)}
                  </button>
                );
              })}
            <p role="status">{transport}</p>
          </details>
        )}
    </>
  );
}
export function tradeBonus(s: GameState, c: City) {
  return modern(s) && alliedBorder(s, c)
    ? c.ownerId === "sun"
      ? 240
      : 160
    : 0;
}

import { decide, petition } from "../engine/petitions";
export function PetitionPanel({
  s,
  commit,
}: {
  s: GameState;
  commit: (n: GameState) => void;
}) {
  const p = petition(s);
  if (!p || s.monthResolution) return null;
  return (
    <details className="works petition">
      <summary>
        府中來書 · {p.c.name}／{p.story.title}　尚餘 {4 - (s.turn % 6)} 月
      </summary>
      <p>{p.story.story}</p>
      <p className="hint">
        耗一城令 · {p.officer?.name ?? "無待命武將"}
        主持。可保留資源，期滿不處理。
      </p>
      {p.choices.map((x) => (
        <button
          key={x.index}
          disabled={!x.legal}
          onClick={() => {
            const result = decide(s, {
              type: "petition",
              cityId: p.c.id,
              index: x.index,
              round: p.round,
            });
            if (result.ok) commit(result.state);
          }}
        >
          {x.label}　{x.text}
        </button>
      ))}
    </details>
  );
}
