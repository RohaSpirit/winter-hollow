import type {
  BaitKind,
  ClueId,
  LoopEndingKind,
  LoopMemory,
  PlayerGender,
  SceneId,
} from "@/types";

const LOOP_MEMORY_KEY = "winter-hollow:loop-memory";
const PLAYER_GENDER_KEY = "winter-hollow:player-gender";
const RUN_SNAPSHOT_KEY = "winter-hollow:run-snapshot";

export interface RunSnapshot {
  activeScene: SceneId;
  visitedScenes: SceneId[];
  foundItemIds: string[];
  discoveredEggIds: string[];
  unlockedClueIds: ClueId[];
  inspectedHotspotIds: string[];
  caughtFishingIds: string[];
  canyonUnlocked: boolean;
  hasGraveHint: boolean;
  maroFedFish: boolean;
  hasSnowKey: boolean;
  graveSoulRevealed: boolean;
  maroAwakened: boolean;
  maroTrialCleared: boolean;
  unreachedCleared: boolean;
  caveKlotskiSolved: boolean;
  caveShattered: boolean;
  normalWorms: number;
  goldenWorms: number;
  selectedBait: BaitKind;
  elapsedSeconds: number;
  hintsUsed: number;
  doorReinforced: boolean;
  seenStoryChapters?: string[];
}

export function loadRunSnapshot(): RunSnapshot | null {
  try {
    const raw = window.localStorage.getItem(RUN_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RunSnapshot>;
    if (!parsed || typeof parsed.activeScene !== "string") return null;
    return parsed as RunSnapshot;
  } catch {
    return null;
  }
}

export function saveRunSnapshot(snapshot: RunSnapshot): void {
  try {
    window.localStorage.setItem(RUN_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

export function clearRunSnapshot(): void {
  try {
    window.localStorage.removeItem(RUN_SNAPSHOT_KEY);
  } catch {
    // ignore storage quota errors
  }
}

export function loadPlayerGender(): PlayerGender | null {
  try {
    const raw = window.localStorage.getItem(PLAYER_GENDER_KEY);
    if (raw === "boy" || raw === "girl") return raw;
    return null;
  } catch {
    return null;
  }
}

export function savePlayerGender(gender: PlayerGender): void {
  try {
    window.localStorage.setItem(PLAYER_GENDER_KEY, gender);
  } catch {
    // ignore storage quota errors
  }
}

const DEFAULT_MEMORY: LoopMemory = {
  loopCount: 1,
  lastEnding: null,
  deathCount: 0,
  lastDeathSeconds: null,
  clearedGoodEnding: false,
  clearedMaroBoss: false,
};

export function loadLoopMemory(): LoopMemory {
  try {
    const raw = window.localStorage.getItem(LOOP_MEMORY_KEY);
    if (!raw) return DEFAULT_MEMORY;
    const parsed = JSON.parse(raw) as Partial<LoopMemory>;
    return {
      loopCount:
        typeof parsed.loopCount === "number" && parsed.loopCount >= 1
          ? parsed.loopCount
          : 1,
      lastEnding: parsed.lastEnding ?? null,
      deathCount: typeof parsed.deathCount === "number" ? parsed.deathCount : 0,
      lastDeathSeconds:
        typeof parsed.lastDeathSeconds === "number"
          ? parsed.lastDeathSeconds
          : null,
      clearedGoodEnding: Boolean(parsed.clearedGoodEnding),
      clearedMaroBoss: Boolean(parsed.clearedMaroBoss),
    };
  } catch {
    return DEFAULT_MEMORY;
  }
}

export function saveLoopMemory(memory: LoopMemory): void {
  try {
    window.localStorage.setItem(LOOP_MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // ignore storage quota errors
  }
}

export function recordLoopReset(
  current: LoopMemory,
  ending: LoopEndingKind | null,
  elapsedSeconds?: number,
): LoopMemory {
  const isDeath = ending === "corpses" || ending === "rotten" || ending === "cage";
  const next: LoopMemory = {
    loopCount: current.loopCount + 1,
    lastEnding: ending ?? current.lastEnding,
    deathCount: isDeath ? current.deathCount + 1 : current.deathCount,
    lastDeathSeconds:
      isDeath && typeof elapsedSeconds === "number"
        ? elapsedSeconds
        : current.lastDeathSeconds,
    clearedGoodEnding: current.clearedGoodEnding || ending === "good",
    clearedMaroBoss: current.clearedMaroBoss,
  };
  saveLoopMemory(next);
  return next;
}

export function markMaroBossCleared(current: LoopMemory): LoopMemory {
  if (current.clearedMaroBoss) return current;
  const next: LoopMemory = {
    ...current,
    clearedMaroBoss: true,
  };
  saveLoopMemory(next);
  return next;
}
