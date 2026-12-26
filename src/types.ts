export type AppScreen = "title" | "character-select" | "intro" | "playing";

export type PlayerGender = "boy" | "girl";

export type SnowMode = "gentle" | "blizzard" | "calm";

export type TimeOfDay = "day" | "night" | "dawn" | "dusk";

export type GameMode = "free" | "targeted";

export type EggSoundKind =
  | "mouse"
  | "elf"
  | "lantern"
  | "candle"
  | "snow"
  | "lullaby";

export interface HotspotRegion {
  /** Center X in percentage (0-100) of the 4:3 scene */
  x: number;
  /** Center Y in percentage (0-100) of the 4:3 scene */
  y: number;
  /** Horizontal hit radius in percentage */
  rx: number;
  /** Vertical hit radius in percentage */
  ry: number;
}

export interface HiddenItem extends HotspotRegion {
  id: string;
  name: string;
  category: "糧食" | "小物" | "禦寒";
  hint: string;
  story: string;
  elfComment: string;
}

export interface EasterEgg extends HotspotRegion {
  id:
    | "sleeping-mouse"
    | "mushroom-elf"
    | "hanging-lantern"
    | "bedside-lantern"
    | "shelf-candle"
    | "wooden-door";
  name: string;
  sound: EggSoundKind;
  lines: readonly string[];
}

export type SecretEggId =
  | "deep-night-lullaby"
  | "blizzard-cocoa-love"
  | "wandering-ladybug"
  | "snow-snowman";

export interface SecretEgg {
  id: SecretEggId;
  name: string;
  clue: string;
  discoveredText: string;
}

export interface DynamicSceneTargets {
  ladybug: {
    x: number;
    y: number;
    visible: boolean;
    scare: () => void;
  } | null;
  snowman: {
    x: number;
    y: number;
    visible: boolean;
    cheer: () => void;
  } | null;
}

export interface SceneAtmosphere {
  hangingLanternOn: boolean;
  bedsideLanternOn: boolean;
  candleLit: boolean;
  snowMode: SnowMode;
  timeOfDay: TimeOfDay;
}

export interface BurstEvent {
  id: number;
  x: number;
  y: number;
  kind: "find" | "egg" | "miss" | "heart" | "combo";
}

import type { DialogueMood } from "@/lib/dialogueTheme";

export interface FloatingSpeech {
  id: number;
  x: number;
  y: number;
  title: string;
  text: string;
  tone: "find" | "egg" | "hint" | "dark";
  mood?: DialogueMood;
  mouseBone?: boolean;
}

export type ClueId =
  | "sewn-pages"
  | "frozen-mouse"
  | "mycelium-secret"
  | "shadow-identity";

export interface TruthClue {
  id: ClueId;
  title: string;
  hint: string;
  revealedText: string;
}

export type SceneId =
  | "hollow"
  | "forest"
  | "crossroads"
  | "lake"
  | "grave"
  | "canyon"
  | "cave";

export interface SceneHotspot extends HotspotRegion {
  id: string;
  name: string;
  dayText: string;
  nightText: string;
}

export interface ForestHotspot extends HotspotRegion {
  id:
    | "return-door"
    | "snow-footprints"
    | "frozen-creek"
    | "pinecone-snowman"
    | "enter-canyon";
  name: string;
  dayText: string;
  nightText: string;
}

export type LoopEndingKind = "cage" | "corpses" | "rotten" | "good";

export type FishingRarity = "material" | "fish" | "special-fish" | "special-key";

export type BaitKind = "normal" | "golden";

export interface WormDigSpot {
  id: string;
  scene: "forest" | "crossroads";
  name: string;
  x: number;
  y: number;
  goldenChance: number;
}

export interface FishingLootItem {
  id: string;
  name: string;
  src: string;
  rarity: FishingRarity;
  zoneWidthPct: number;
  hitsRequired: number;
  speed: number;
  dialogue: string;
}

export type BossRoute = "mash" | "maro";

export interface MaroMemoryChain {
  id: string;
  title: string;
  maroWhisper: string;
  mashInterference: string;
}

export interface LoopMemory {
  loopCount: number;
  lastEnding: LoopEndingKind | null;
  deathCount: number;
  lastDeathSeconds: number | null;
  clearedGoodEnding: boolean;
  clearedMaroBoss: boolean;
}

export interface ItemInteraction {
  itemId: string;
  targetEggId: EasterEgg["id"];
  unlocksClue?: ClueId;
  opensSewnBook?: boolean;
  reinforcesDoor?: boolean;
  title: string;
  text: string;
  tone: "egg" | "dark";
  mouseBone?: boolean;
}
