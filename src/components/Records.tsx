import { useEffect, useRef, useState } from "react";
import {
  slots,
  writeSlot,
  readSlot,
  switchCampaign,
  downloadSlot,
} from "../engine/archive";
import type { GameState } from "../engine/types";

const key = "hanmo-strategy-options";
const defaults = { volume: 0, large: false, still: false };
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(key) ?? "{}");
    return {
      volume:
        Number.isInteger(d.volume) && d.volume >= 0 && d.volume <= 100
          ? Number(d.volume)
          : 0,
      large: d.large === true,
      still: d.still === true,
    };
  } catch {
    return defaults;
  }
}
let audio: AudioContext | undefined;
function pluck(hz: number, volume: number, decay: number) {
  if (!audio || audio.state !== "running" || !volume) return;
  const t = audio.currentTime;
  for (const n of [1, 2, 3]) {
    const osc = audio.createOscillator(),
      gain = audio.createGain();
    osc.frequency.value = hz * n;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(
      (volume * 0.00075) / (n * n),
      t + 0.015,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, t + decay / n);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + decay / n + 0.01);
  }
}
function describe(s: GameState) {
  return (
    s.factions.find((f) => f.id === s.playerId)?.name +
    " · " +
    s.year +
    "年" +
    s.month +
    "月 · " +
    s.cities.filter((c) => c.ownerId === s.playerId).length +
    "城" +
    (s.pendingBattle ? " · 交戰" : s.monthResolution ? " · 月結" : "")
  );
}
export function Records({
  game,
  enter,
  download,
  home,
  blocked,
}: {
  game: GameState | null;
  enter: (s: GameState) => void;
  download: () => void;
  home: () => void;
  blocked: boolean;
}) {
  const [, refresh] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const [options, set] = useState(load),
    [msg, notify] = useState(""),
    [open, show] = useState(false);
  useEffect(() => {
    document.documentElement.classList.toggle("large-type", options.large);
    document.documentElement.classList.toggle("still", options.still);
    try {
      localStorage.setItem(key, JSON.stringify(options));
    } catch {
      notify("設定僅於本次開啟期間生效。");
    }
    if (!options.volume) return;
    const unlock = () => {
      try {
        audio ??= new AudioContext();
        void audio.resume().catch(() => {});
      } catch {
        notify("此瀏覽器不支援音訊。");
      }
    };
    const sound = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest("button"))
        pluck(392, options.volume, 0.25);
    };
    const phrase = [
      0, 7, 12, 14, 16, 0, 12, 7, 5, 7, 9, 0, 12, 9, 7, 0, 0, 5, 7, 9, 12, 14,
      9, 7, 5, 0, 2, 5, 7, 0, 0, 0,
    ];
    let i = 0;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      const p = phrase[i++ % phrase.length];
      if (p) pluck(146.83 * 2 ** (p / 12), options.volume * 0.6, 2.75);
      if (i % 8 === 1)
        pluck(i % 16 === 1 ? 146.83 : 110, options.volume * 0.4, 4);
    }, 790);
    document.addEventListener("pointerdown", unlock);
    document.addEventListener("click", sound);
    return () => {
      clearInterval(id);
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("click", sound);
    };
  }, [options]);
  return (
    <>
      <button
        className="record-button"
        aria-label="存檔與設定"
        onClick={() => {
          notify("");
          show(true);
          dialog.current?.showModal();
        }}
      >
        手札
      </button>
      <dialog className="records" ref={dialog} onClose={() => show(false)}>
        <div className="record-top">
          <h2>行軍手札</h2>
          <button autoFocus onClick={() => dialog.current?.close()}>
            關閉
          </button>
        </div>
        {game?.initialSeed !== undefined && (
          <p>
            {describe(game)} · 開局種子 {game.initialSeed}
          </p>
        )}
        <p>
          手動存檔獨立於自動進度。讀取或另啟新局時，原自動進度會存入「前局」，取代上一次前局。
        </p>
        {open &&
          slots.map((id) => {
            const r = readSlot(id);
            return (
              <div className="slot" key={id}>
                <span>
                  <b>{id}</b>　{r.state ? describe(r.state) : r.error || "空白"}
                </span>
                {id !== "前局" && game && (
                  <button
                    disabled={blocked || !!r.error}
                    onClick={() => {
                      if (r.state && !confirm("覆寫存檔 " + id + "？")) return;
                      const e = writeSlot(id, game);
                      notify(e || "已寫入存檔 " + id + "。");
                      refresh((n) => n + 1);
                    }}
                  >
                    存入
                  </button>
                )}
                {r.state && (
                  <button
                    disabled={blocked}
                    onClick={() => {
                      if (!confirm("讀取 " + id + "？目前自動進度將移至前局。"))
                        return;
                      const error = switchCampaign(r.state!);
                      if (error) return notify(error);
                      dialog.current?.close();
                      enter(r.state!);
                    }}
                  >
                    讀取
                  </button>
                )}
                {(r.state || r.error) && (
                  <button
                    onClick={() => {
                      try {
                        downloadSlot(id);
                      } catch {
                        notify("匯出失敗。");
                      }
                    }}
                  >
                    匯出
                  </button>
                )}
              </div>
            );
          })}
        <p role="status">{blocked ? "請先結束當前操作，再切換進度。" : msg}</p>
        <button onClick={download}>匯出自動存檔</button>{" "}
        {game && (
          <button
            disabled={blocked}
            onClick={() => {
              dialog.current?.close();
              home();
            }}
          >
            返回標題
          </button>
        )}
        <h3>閱讀與聲音</h3>
        <label>
          樂曲與音效　{options.volume}%{" "}
          <input
            type="range"
            value={options.volume}
            onChange={(e) => {
              try {
                audio ??= new AudioContext();
                void audio.resume().catch(() => {});
              } catch {
                notify("此瀏覽器不支援音訊。");
              }
              set({ ...options, volume: +e.target.value });
            }}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={options.large}
            onChange={() => set({ ...options, large: !options.large })}
          />{" "}
          加大文字
        </label>
        <label>
          <input
            type="checkbox"
            checked={options.still}
            onChange={() => set({ ...options, still: !options.still })}
          />{" "}
          減少動態
        </label>
        <details>
          <summary>新手指南 · 第一個月</summary>
          <p>
            新手可從 214
            年曹操起步。先在天下看軍師建議，再點城池開啟城務。每城每月三令，每將一動。軍糧月入低於消耗時先開墾，訓練後再考慮出征。
          </p>
          <p>
            城務可委任後方，月底只用剩下的行動。前線宜留一名待命武將，鄰城遇襲時才能派援軍。武將頁可登用在野，軍情頁可結盟、查看月報與戰報。
          </p>
          <p>
            親征要消滅或擊潰守軍，也可破門後駐守內城兩階段。步剋騎、騎剋弓、弓剋步。弓兵須隔一格射擊，登丘可射三格。守方撐過十六回合獲勝。
          </p>
          <p>
            取得全劇本城市即統一，失去最後一城即落敗。鍵盤用 Tab 選城、Enter
            確認，Esc 關閉手札。換裝置前請匯出 JSON，從標題匯入。
          </p>
        </details>
      </dialog>
    </>
  );
}
