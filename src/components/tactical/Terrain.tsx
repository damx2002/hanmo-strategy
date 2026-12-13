import type { Terrain } from "../../engine/tactical/types";
export function TerrainArt({ kind, keep }: { kind: Terrain; keep: boolean }) {
  return (
    <svg className="tile-art" viewBox="0 0 64 60" aria-hidden="true">
      {kind === "forest" ? (
        [
          [30, 3],
          [13, 19],
          [47, 16],
          [29, 22],
        ].map(([x, y]) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            <path d="M0 24v12" stroke="#bb9758" strokeWidth="3" />
            <path
              d="M0 0L-8 14H-5L-12 22H-7L-14 29H14L7 22H12L5 14H8Z"
              stroke="#1d372e"
              fill="#628256"
            />
            <path d="M0 1L-8 14H-5L-12 22H-7L-14 29L0 25Z" fill="#90a766" />
          </g>
        ))
      ) : kind === "hill" ? (
        <>
          <path
            d="M1 50L17 20L22 26L36 5L63 50Z"
            fill="#cab382"
            stroke="#433f29"
          />
          <path
            d="M36 5L30 30L37 26L42 41L53 50H63ZM17 20L14 33L4 50H17L23 27Z"
            fill="#87724a"
          />
          <path d="M26 21L36 5L46 21L37 17L33 20L33 16Z" fill="#f7e2b7" />
        </>
      ) : kind === "city" ? (
        <>
          <path fill="#bba170" d="M6 30H58V50H6ZM15 15H49V33H15Z" />
          <path
            fill="#2a3833"
            d="M3 20Q23 14 31 5Q43 15 61 20L55 24H8ZM2 30H62V35H2ZM26 50V43A6 6 0 0 1 38 43V50Z"
          />
          {keep && <path d="M32 1V21H44L40 13H32Z" fill="#b63322" />}
        </>
      ) : (
        <path
          d="M12 27l6 3 2-7m18 18 5 2 2-9"
          fill="none"
          stroke="#afbb7d"
          strokeWidth="2"
          opacity=".45"
        />
      )}
    </svg>
  );
}
