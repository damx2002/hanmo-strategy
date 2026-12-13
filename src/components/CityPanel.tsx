import { tradeBonus } from "./Council";
import type { Action, City, GameState } from "../engine/types";
import { income } from "../engine/economy";
import { EnemyApproaches } from "./CityOverview";
import { cityReadiness } from "./cityOverview";
import { ActionPanel } from "./ActionPanel";
import { DelegationPanel } from "./DelegationPanel";
import type { Policy } from "../engine/delegation/types";
import { OfficerPanel } from "./OfficerPanel";
export function CityPanel({
  onPolicy,
  onBatch,
  onSelect,
  onManual,
  feedback,
  state,
  city,
  onAction,
  locked,
  onTarget,
}: {
  onPolicy: (id: string, policy: Policy) => void;
  onBatch: (policy: "balanced" | "manual") => void;
  onSelect: (id: string) => void;
  onManual?: (a: Extract<Action, { targetId: string }>) => void;
  feedback?: string;
  state: GameState;
  city: City;
  onAction: (a: Action) => void;
  locked: boolean;
  onTarget: (id?: string) => void;
}) {
  const f = state.factions.find((f) => f.id === city.ownerId)!,
    i = income(city);
  const officers = state.officers.filter(
    (o) =>
      o.cityId === city.id &&
      !o.retired &&
      (o.factionId !== null || o.discovered),
  );
  return (
    <aside className="city-panel">
      <div className="city-title">
        <div>
          <small>城 池 情 報</small>
          <h2>{city.name}</h2>
        </div>
        <span
          className="faction-badge"
          style={{ color: f.color, borderColor: f.color }}
        >
          {f.name}軍
        </span>
      </div>
      <p className="hint">
        太守：
        {state.officers.find((o) => o.id === city.governorId)?.name ??
          "未任命"}{" "}
        · 城市規模 {city.scale ?? 1}
      </p>
      <div className="resources">
        {[
          ["金錢", city.gold],
          ["兵糧", city.food],
          ["兵力", city.troops],
        ].map(([label, value]) => (
          <div key={label}>
            <small>{label}</small>
            <strong>{Number(value).toLocaleString("zh-TW")}</strong>
          </div>
        ))}
      </div>
      <div className="stats">
        {[
          ["農業", city.agriculture],
          ["商業", city.commerce],
          ["治安", city.security],
          ["訓練", city.training],
          ["城防", city.defense],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <meter
              min="0"
              max="100"
              value={Number(value)}
              aria-label={String(label)}
            />
            <b>{value}</b>
          </div>
        ))}
      </div>
      <p className="hint">
        月入：金 {(i.gold + tradeBonus(state, city)).toLocaleString("zh-TW")}
        {tradeBonus(state, city) > 0 ? "（含盟市）" : ""} ／ 糧{" "}
        {i.food.toLocaleString("zh-TW")}
        <br />
        軍糧支出：{i.upkeep.toLocaleString("zh-TW")} ／ 月
      </p>
      <p
        className="city-readiness"
        data-readiness={cityReadiness(state, city).reason}
      >
        {cityReadiness(state, city).reason} · 剩餘 {city.actions} 令 ·{" "}
        {cityReadiness(state, city).ready} 將待命
      </p>
      <DelegationPanel
        state={state}
        city={city}
        locked={locked}
        onPolicy={onPolicy}
        onBatch={onBatch}
      />
      <details className="city-officers">
        <summary>駐城武將 · {officers.length}人</summary>
        <OfficerPanel officers={officers} compact />
      </details>
      {city.ownerId === state.playerId && state.status === "playing" ? (
        <ActionPanel
          key={`${city.id}-${state.turn}`}
          state={state}
          city={city}
          onAction={onAction}
          onManual={onManual}
          feedback={feedback}
          locked={locked}
          onTarget={onTarget}
        />
      ) : (
        <p className="enemy-note">
          {city.ownerId === state.playerId
            ? "天下大勢已定。"
            : "敵境情報 · 請由相鄰己方城池出征。"}
        </p>
      )}
      <EnemyApproaches state={state} city={city} onSelect={onSelect} />
    </aside>
  );
}
