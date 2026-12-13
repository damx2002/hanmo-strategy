import { SAVE_KEY, deserialize, serialize, isGameState } from "./save";
import type { GameState } from "./types";

export const slots = ["一", "二", "三", "前局"] as const;
type Slot = (typeof slots)[number];
const slotKey = (slot: Slot) => SAVE_KEY + "-archive-" + slot;
export function readSlot(slot: Slot) {
  try {
    const raw = localStorage.getItem(slotKey(slot));
    if (raw === null) return { state: null, error: "" };
    const state = deserialize(raw);
    if (state.version !== 3) throw Error();
    return { state, error: "" };
  } catch {
    return { state: null, error: "讀取失敗，請先備份原檔" };
  }
}
export function writeSlot(slot: Slot, s: GameState) {
  try {
    if (
      slot === "前局" ||
      !slots.includes(slot) ||
      s.version !== 3 ||
      !isGameState(s)
    )
      throw Error();
    localStorage.setItem(slotKey(slot), serialize(s));
    return "";
  } catch {
    return "無法寫入，請確認進度與裝置空間。";
  }
}
// LocalStorage setItem is atomic per key. Always preserve the old bytes first.
export function switchCampaign(s: GameState) {
  try {
    if (!isGameState(s) || s.version !== 3) throw Error();
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw !== null && raw !== serialize(s))
      localStorage.setItem(slotKey("前局"), raw);
    localStorage.setItem(SAVE_KEY, serialize(s));
    return "";
  } catch {
    return "無法安全切換，已保留目前進度。請確認存檔或容量。";
  }
}
export function downloadSlot(slot: Slot) {
  const raw = localStorage.getItem(slotKey(slot));
  if (!raw) throw Error();
  const a = document.createElement("a"),
    url = URL.createObjectURL(
      new Blob([JSON.stringify({ v3: raw })], { type: "application/json" }),
    );
  a.download = "hanmo-" + slot + ".json";
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}
