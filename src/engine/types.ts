import type { TacticalState } from "./tactical/types";
export type FactionId = string;
export interface Faction {
  id: FactionId;
  name: string;
  color: string;
  motto: string;
  active: boolean;
  lastPetition?: number;
}
export interface Officer {
  id: string;
  name: string;
  factionId: FactionId | null;
  cityId: string | null;
  leadership: number;
  strength: number;
  intelligence: number;
  politics: number;
  charm: number;
  acted: boolean;
  merit?: number;
  loyalty?: number;
  discovered?: boolean;
  born?: number;
  died?: number;
  availableFrom?: number;
  traits?: string[];
  retired?: boolean;
}
export interface City {
  id: string;
  name: string;
  ownerId: FactionId;
  x: number;
  y: number;
  neighbors: string[];
  gold: number;
  food: number;
  troops: number;
  agriculture: number;
  commerce: number;
  security: number;
  training: number;
  defense: number;
  actions: number;
  governorId?: string;
  work?: import("./realm").Work;
  siegeTurn?: number;
  rebuildTurn?: number;
  scale?: number;
}
export interface Battle {
  defenseRouted?: number;
  reinforcements?: {
    cityId: string;
    officerId: string;
    sent: number;
    loss: number;
    survivors: number;
    returnedTo: string | null;
    dispersed: number;
    food: number;
  }[];
  mode?: "tactical" | "automatic";
  tacticalEvents?: string[];
  reason?: string;
  id: number;
  from: string;
  to: string;
  attacker: FactionId;
  defender: FactionId;
  commander: string;
  sent: number;
  attackPower: number;
  defensePower: number;
  attackLoss: number;
  defenseLoss: number;
  survivors: number;
  won: boolean;
}
export interface GameState {
  /** Absent on older saves: every city is manual. */
  delegation?: import("./delegation/types").DelegationState;
  version: 1 | 2 | 3;
  scenarioId?: string;
  diplomacy?: import("./diplomacy").DiplomaticRelation[];
  monthResolution?: import("./resolution/types").MonthResolution | null;
  pendingDefense?: import("./resolution/types").PendingDefense | null;
  pendingBattle?: TacticalState | null;
  year: number;
  month: number;
  turn: number;
  playerId: FactionId;
  cities: City[];
  officers: Officer[];
  factions: Faction[];
  initialSeed?: number;
  seed: number;
  events: string[];
  battles: Battle[];
  chronicle?: {
    attacks: number;
    captures: number;
    defenses: number;
    held: number;
    losses: number;
    peak: number;
  };
  status: "playing" | "won" | "lost";
}
export type Domestic =
  "farm" | "trade" | "recruit" | "train" | "patrol" | "repair";
export type Action =
  | { type: Domestic; cityId: string; officerId: string }
  | {
      type: "attack" | "transfer";
      cityId: string;
      officerId: string;
      targetId: string;
      troops: number;
      food?: number;
      officerIds?: string[];
    };
export type ActionResult =
  | { ok: true; state: GameState }
  | { ok: false; state: GameState; error: string };
