import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  AreaRevealOverlay,
  SCENE_REVEAL_INFO,
  type RevealData,
} from "@/components/AreaRevealOverlay";
import { CompactVolumeBar } from "@/components/AudioControl";
import { BossBattleModal } from "@/components/BossBattleModal";
import { MashRemnant2DBattleModal } from "@/components/MashRemnant2DBattleModal";
import { CaveGateCutscene } from "@/components/CaveGateCutscene";
import { CaveKlotskiModal } from "@/components/CaveKlotskiModal";
import { CharacterSelectScreen } from "@/components/CharacterSelectScreen";
import { ChecklistPanel, type ScrollTab } from "@/components/ChecklistPanel";
import { ChaseMinigame } from "@/components/ChaseMinigame";
import { CorpsesEndingModal } from "@/components/CorpsesEndingModal";
import { DarkEndingModal } from "@/components/DarkEndingModal";
import { DoorStruggleOverlay } from "@/components/DoorStruggleOverlay";
import { FinalQuoteInterludeModal } from "@/components/FinalQuoteInterludeModal";
import { GoodEndingModal } from "@/components/GoodEndingModal";
import { MaroBattleModal } from "@/components/MaroBattleModal";
import { MaroEndingModal } from "@/components/MaroEndingModal";
import { MaroMemoryCutscene } from "@/components/MaroMemoryCutscene";
import { MashEndCutscene } from "@/components/MashEndCutscene";
import { SewnBookModal } from "@/components/SewnBookModal";
import { TitleScreen } from "@/components/TitleScreen";
import { UnreachedGuardianModal } from "@/components/UnreachedGuardianModal";
import {
  StoryCutsceneModal,
  type StoryChapterId,
} from "@/components/StoryCutsceneModal";
import { WakeUpIntroOverlay } from "@/components/WakeUpIntroOverlay";
import { WorldMapModal } from "@/components/WorldMapModal";
import {
  BookIcon,
  CloseIcon,
  LanternIcon,
  MagnifierIcon,
  MapIcon,
  ResetIcon,
  SearchHintIcon,
  SettingsIcon,
  SparkleIcon,
  SunMoonIcon,
  VolumeOffIcon,
  VolumeOnIcon,
  WindSnowIcon,
} from "@/components/Icons";
import { SideScrollExpeditionModal } from "@/components/SideScrollExpeditionModal";
import { TrainingGroundModal } from "@/components/TrainingGroundModal";
import { SceneStage, type LayerPulseTarget } from "@/components/SceneStage";
import {
  EXPEDITION_ROUTES,
  findExpeditionRoute,
  type ExpeditionRouteConfig,
} from "@/data/expeditionRoutes";
import {
  INITIAL_TOWN_QUEST_STATE,
  type TownQuestState,
} from "@/data/townQuests";
import {
  getPrimaryTabMeta,
  SCENE_LABELS,
  type SceneJournalState,
} from "@/components/SceneJournalTab";
import { StoryScroll } from "@/components/StoryScroll";
import {
  EASTER_EGGS,
  HIDDEN_ITEMS,
  ITEM_INTERACTIONS,
  SCENE_ASSETS,
  SECRET_EGGS,
  TRUTH_CLUES,
} from "@/data/sceneData";
import { CRITICAL_HOLLOW_ASSETS, preloadAssets } from "@/lib/assetPreloader";
import { audioEngine } from "@/lib/audio";
import { PENDING_SCENE_BGM } from "@/lib/bgm";
import {
  clearRunSnapshot,
  loadLoopMemory,
  loadPlayerGender,
  loadRunSnapshot,
  markMaroBossCleared,
  recordLoopReset,
  savePlayerGender,
  saveRunSnapshot,
} from "@/lib/loopMemory";
import type {
  AppScreen,
  BaitKind,
  BurstEvent,
  ClueId,
  EasterEgg,
  FishingLootItem,
  FloatingSpeech,
  ForestHotspot,
  GameMode,
  HiddenItem,
  LoopEndingKind,
  PlayerGender,
  SceneAtmosphere,
  SceneHotspot,
  SceneId,
  SecretEggId,
  SnowMode,
  TimeOfDay,
} from "@/types";

const BEST_TIME_KEY = "winter-hollow:best-seconds";
const SECRET_EGGS_KEY = "winter-hollow:secret-eggs";
const VOLUME_STORAGE_KEY = "winter-hollow:volume";
const BGM_VOLUME_STORAGE_KEY = "winter-hollow:bgm-volume";

function loadStoredNumber(key: string, fallback: number): number {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : fallback;
  } catch {
    return fallback;
  }
}

const FOREGROUND_ITEM_IDS = new Set([
  "grain-sacks",
  "plaid-blanket",
  "fallen-acorns",
  "berry-crate",
  "cinnamon-bucket",
]);

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function nextSnowMode(mode: SnowMode): SnowMode {
  if (mode === "gentle") return "blizzard";
  if (mode === "blizzard") return "calm";
  return "gentle";
}

function nextTimeOfDay(time: TimeOfDay): TimeOfDay {
  if (time === "day") return "dawn";
  if (time === "dawn") return "dusk";
  if (time === "dusk") return "night";
  return "day";
}

function timeOfDayLabel(time: TimeOfDay): string {
  if (time === "day") return "冬日白晝";
  if (time === "dawn") return "清晨微光";
  if (time === "dusk") return "黃昏暖陽";
  return "靜謐雪夜";
}

function loadSecretEggIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SECRET_EGGS_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is string => typeof v === "string"));
  } catch {
    return new Set();
  }
}

function loadBestSeconds(): number | null {
  try {
    const raw = window.localStorage.getItem(BEST_TIME_KEY);
    if (!raw) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function App() {
  const [screen, setScreen] = useState<AppScreen>("title");
  const [areaReveal, setAreaReveal] = useState<RevealData | null>(null);
  const [showWorldMap, setShowWorldMap] = useState(false);
  const [visitedScenes, setVisitedScenes] = useState<Set<SceneId>>(
    () => new Set(["hollow"]),
  );
  const [playerGender, setPlayerGender] = useState<PlayerGender>(
    () => loadPlayerGender() ?? "boy",
  );
  const [foundItemIds, setFoundItemIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [discoveredEggIds, setDiscoveredEggIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [discoveredSecretIds, setDiscoveredSecretIds] = useState<Set<string>>(
    () => loadSecretEggIds(),
  );
  const [selectedItemId, setSelectedItemId] = useState<string | null>(
    HIDDEN_ITEMS[0]?.id ?? null,
  );
  const [heldItemId, setHeldItemId] = useState<string | null>(null);
  const [unlockedClueIds, setUnlockedClueIds] = useState<Set<ClueId>>(
    () => new Set(),
  );
  const [doorReinforced, setDoorReinforced] = useState(false);
  const [gameMode, setGameMode] = useState<GameMode>("free");
  const [hintItem, setHintItem] = useState<HiddenItem | null>(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [showMarkers, setShowMarkers] = useState(true);
  const [showProps, setShowProps] = useState(true);
  const [magnifierOn, setMagnifierOn] = useState(false);
  const [elfCheering, setElfCheering] = useState(false);
  const [activeScene, setActiveScene] = useState<SceneId>("hollow");
  const [activeExpedition, setActiveExpedition] = useState<{
    route: ExpeditionRouteConfig;
    entrySide: "a" | "b";
    initialMapIndexOverride?: number;
    initialSpawnXOverride?: number;
    autoStartKaiBoss?: boolean;
    forceGoldenBossOverride?: boolean;
  } | null>(null);
  const [activeStoryChapter, setActiveStoryChapter] =
    useState<StoryChapterId | null>(null);
  const [seenStoryChapters, setSeenStoryChapters] = useState<Set<string>>(
    () => new Set(),
  );
  const [doorOpen, setDoorOpen] = useState(false);
  const [doorKnocking, setDoorKnocking] = useState(false);
  const [doorMonsterOpen, setDoorMonsterOpen] = useState(false);
  const [showNightWarning, setShowNightWarning] = useState(false);
  const [showChecklist, setShowChecklist] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [scrollTab, setScrollTab] = useState<ScrollTab>("items");
  const [showAudioPanel, setShowAudioPanel] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [scrollCollapsed, setScrollCollapsed] = useState(false);

  const [atmosphere, setAtmosphere] = useState<SceneAtmosphere>({
    hangingLanternOn: true,
    bedsideLanternOn: true,
    candleLit: true,
    snowMode: "gentle",
    timeOfDay: "day",
  });

  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(() =>
    loadStoredNumber(VOLUME_STORAGE_KEY, 0.75),
  );
  const [bgmVolume, setBgmVolume] = useState(() =>
    loadStoredNumber(BGM_VOLUME_STORAGE_KEY, 0.75),
  );
  const [ambienceOn, setAmbienceOn] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [bestSeconds, setBestSeconds] = useState<number | null>(() =>
    loadBestSeconds(),
  );
  const [showVictoryModal, setShowVictoryModal] = useState(false);
  const [showDarkModal, setShowDarkModal] = useState(false);
  const [showDoorStruggle, setShowDoorStruggle] = useState(false);
  const [showChaseGame, setShowChaseGame] = useState(false);
  const [showSewnBookModal, setShowSewnBookModal] = useState(false);
  const [showBossBattle, setShowBossBattle] = useState(false);
  const [showMash2DFinalBattle, setShowMash2DFinalBattle] = useState(false);
  const [showTrainingGround, setShowTrainingGround] = useState(false);
  const [visitedVillage, setVisitedVillage] = useState(false);
  const [townQuestState, setTownQuestState] = useState<TownQuestState>(
    INITIAL_TOWN_QUEST_STATE,
  );
  const [showUnreachedGuardian, setShowUnreachedGuardian] = useState(false);
  const [unreachedCleared, setUnreachedCleared] = useState(false);
  const [showCaveGateCutscene, setShowCaveGateCutscene] = useState(false);
  const [caveGateIntroSeen, setCaveGateIntroSeen] = useState(false);
  const [showCaveKlotski, setShowCaveKlotski] = useState(false);
  const [caveKlotskiSolved, setCaveKlotskiSolved] = useState(false);
  const [showMaroBattle, setShowMaroBattle] = useState(false);
  const [maroCheckpointStage, setMaroCheckpointStage] = useState<1 | 2 | 3>(1);
  const [showMaroMemory, setShowMaroMemory] = useState(false);
  const [showMashEndCutscene, setShowMashEndCutscene] = useState(false);
  const [showPostBossChoice, setShowPostBossChoice] = useState(false);
  const [showFinalQuoteInterlude, setShowFinalQuoteInterlude] = useState(false);
  const [showGoodEnding, setShowGoodEnding] = useState(false);
  const [showMaroEnding, setShowMaroEnding] = useState(false);
  const [showDarkEnding, setShowDarkEnding] = useState(false);
  const [corpsesEndingReason, setCorpsesEndingReason] = useState<string | null>(
    null,
  );
  const [caveShattered, setCaveShattered] = useState(false);
  const [canyonUnlocked, setCanyonUnlocked] = useState(false);
  const [canyonWoodClicks, setCanyonWoodClicks] = useState(0);
  const [fishingMode, setFishingMode] = useState(false);
  const [hasGraveHint, setHasGraveHint] = useState(false);
  const [maroFedFish, setMaroFedFish] = useState(false);
  const [hasSnowKey, setHasSnowKey] = useState(false);
  const [graveInspectCount, setGraveInspectCount] = useState(0);
  const [graveSoulRevealed, setGraveSoulRevealed] = useState(false);
  const [maroAwakened, setMaroAwakened] = useState(false);
  const [maroTrialCleared, setMaroTrialCleared] = useState(false);
  const [caughtFishingIds, setCaughtFishingIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [normalWorms, setNormalWorms] = useState(0);
  const [goldenWorms, setGoldenWorms] = useState(0);
  const [selectedBait, setSelectedBait] = useState<BaitKind>("normal");
  const [inspectedHotspotIds, setInspectedHotspotIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [loopMemory, setLoopMemory] = useState(() => loadLoopMemory());
  const [savedSnapshot, setSavedSnapshot] = useState(() => loadRunSnapshot());
  const goldenBossDryCountRef = useRef<number>(0);

  const [speech, setSpeech] = useState<FloatingSpeech | null>(null);
  const [burst, setBurst] = useState<BurstEvent | null>(null);
  const [layerPulse, setLayerPulse] = useState<{
    target: LayerPulseTarget;
    id: number;
  } | null>(null);

  const eggLineCounterRef = useRef<Record<string, number>>({});
  const hintTimerRef = useRef<number | null>(null);
  const lastFindTimestampRef = useRef<number>(0);
  const comboCountRef = useRef<number>(0);
  const elfClickStreakRef = useRef<number>(0);
  const elfDarkLineClicksRef = useRef<number>(0);
  const elfDarkLineTargetRef = useRef<number>(
    10 + Math.floor(Math.random() * 11),
  );
  const elfThirtyClicksRef = useRef<number>(0);
  const mouseDarkLineClicksRef = useRef<number>(0);
  const mouseDarkLineTargetRef = useRef<number>(
    5 + Math.floor(Math.random() * 6),
  );
  const snowmanClicksRef = useRef<number>(0);
  const elfCheerTimerRef = useRef<number | null>(null);
  const cycleSecondsRef = useRef<number>(0);

  const triggerElfCheer = useCallback((durationMs = 1500) => {
    setElfCheering(true);
    if (elfCheerTimerRef.current !== null) {
      window.clearTimeout(elfCheerTimerRef.current);
    }
    elfCheerTimerRef.current = window.setTimeout(() => {
      setElfCheering(false);
    }, durationMs);
  }, []);

  const isComplete = foundItemIds.size === HIDDEN_ITEMS.length;
  const targetItem =
    gameMode === "targeted"
      ? (HIDDEN_ITEMS.find((item) => !foundItemIds.has(item.id)) ?? null)
      : null;
  const targetItemId = targetItem?.id ?? null;

  useEffect(() => {
    audioEngine.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    audioEngine.setBgmVolume(bgmVolume);
  }, [bgmVolume]);

  useEffect(() => {
    if (screen !== "playing" || isComplete) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen, isComplete]);

  // Centralized BGM controller following docs/冬日樹洞探險_BGM配置總表.md
  useEffect(() => {
    // Sub-phase modals own their own internal BGM transitions while mounted
    if (
      showBossBattle ||
      showMash2DFinalBattle ||
      showUnreachedGuardian ||
      showMaroBattle ||
      showMaroMemory ||
      showMashEndCutscene
    ) {
      return;
    }

    if (screen === "title" || screen === "character-select") {
      // 登入畫面 → 選角畫面延續同一首不重播
      audioEngine.playBgm("harpohikunezumi", { fadeInMs: 1200, fadeOutMs: 900 });
      return;
    }

    if (screen === "intro") {
      // 雪地甦醒・馬許伸手：無 BGM，改由風雪聲隨意識恢復增強
      audioEngine.playBgm(null, { fadeOutMs: 1200 });
      return;
    }

    // Endings & post-boss epilogue modals
    if (showPostBossChoice) {
      audioEngine.playBgm("harpohikunezumi", { fadeInMs: 1200, fadeOutMs: 900 });
      return;
    }
    if (showFinalQuoteInterlude) {
      audioEngine.playBgm(PENDING_SCENE_BGM.finalQuote, { fadeOutMs: 1400 });
      return;
    }
    if (showMaroEnding) {
      audioEngine.playBgm("tsukitowatashi_violin", {
        fadeInMs: 1600,
        fadeOutMs: 1000,
      });
      return;
    }
    if (showGoodEnding) {
      audioEngine.playBgm(PENDING_SCENE_BGM.goodEnding, { fadeOutMs: 1200 });
      return;
    }
    if (showDarkEnding) {
      audioEngine.playBgm(PENDING_SCENE_BGM.darkEnding, { fadeOutMs: 1200 });
      return;
    }
    if (corpsesEndingReason !== null) {
      audioEngine.playBgm(null, { fadeOutMs: 1000 });
      return;
    }

    // Cave entrance gate / puzzle before altar
    if (showCaveGateCutscene || showCaveKlotski) {
      audioEngine.playBgm(PENDING_SCENE_BGM.cave, { fadeOutMs: 1000 });
      return;
    }

    // 小木屋・血腥場景（30 次觸發腐爛馬許、血月異樣、夜晚怪門事件）：停頓約 3 秒先聽滴血聲再進少女霊
    const isHollowBloodScene =
      showDarkModal ||
      doorMonsterOpen ||
      showDoorStruggle ||
      showChaseGame ||
      (activeScene === "hollow" &&
        atmosphere.timeOfDay === "night" &&
        speech?.tone === "dark");

    if (isHollowBloodScene) {
      audioEngine.playBgm("shoujorei", {
        fadeOutMs: 500,
        delayMs: 3000,
        fadeInMs: 1400,
        bloodDripBeforeStart: true,
      });
      return;
    }

    // 2D Side-Scrolling Expedition Corridor BGM
    if (activeExpedition) {
      const expTrack =
        activeExpedition.route.id === "canyon-cave" ||
        activeExpedition.route.id === "crossroads-grave"
          ? "fukakukuraiido"
          : "fjordnosundakaze";
      audioEngine.playBgm(expTrack, { fadeInMs: 900, fadeOutMs: 700 });
      return;
    }

    // Main world scenes
    if (activeScene === "hollow") {
      if (atmosphere.timeOfDay === "night") {
        audioEngine.playBgm("yuubenohoshi", { fadeInMs: 1300, fadeOutMs: 1000 });
      } else {
        audioEngine.playBgm("kouchanojikan", { fadeInMs: 1300, fadeOutMs: 1000 });
      }
      return;
    }

    if (activeScene === "forest") {
      audioEngine.playBgm("yukiusaginokakekko", {
        fadeInMs: 1100,
        fadeOutMs: 900,
      });
      return;
    }

    if (activeScene === "crossroads") {
      audioEngine.playBgm("fjordnosundakaze", {
        fadeInMs: 1200,
        fadeOutMs: 900,
      });
      return;
    }

    if (activeScene === "lake") {
      audioEngine.playBgm("hatsuyuki", { fadeInMs: 1400, fadeOutMs: 1000 });
      return;
    }

    if (activeScene === "grave") {
      audioEngine.playBgm(PENDING_SCENE_BGM.grave, { fadeOutMs: 1100 });
      return;
    }

    if (activeScene === "canyon") {
      audioEngine.playBgm("fuyunoyonoarashi", {
        fadeInMs: 1200,
        fadeOutMs: 900,
      });
      return;
    }

    if (activeScene === "cave") {
      audioEngine.playBgm(PENDING_SCENE_BGM.cave, { fadeOutMs: 1100 });
    }
  }, [
    activeExpedition,
    activeScene,
    atmosphere.timeOfDay,
    corpsesEndingReason,
    doorMonsterOpen,
    screen,
    showBossBattle,
    showMash2DFinalBattle,
    showCaveGateCutscene,
    showCaveKlotski,
    showChaseGame,
    showDarkEnding,
    showDarkModal,
    showDoorStruggle,
    showFinalQuoteInterlude,
    showGoodEnding,
    showMaroBattle,
    showMaroEnding,
    showMaroMemory,
    showMashEndCutscene,
    showPostBossChoice,
    showUnreachedGuardian,
    speech?.tone,
  ]);

  const showScrollSpeech = useCallback(
    (next: Omit<FloatingSpeech, "id">) => {
      setScrollCollapsed(false);
      if (next.tone !== "dark") {
        setDoorMonsterOpen(false);
      }
      setSpeech({ ...next, id: Date.now() + Math.random() });
    },
    [],
  );

  // Automatic 2-minute day/night cycle with a 15-second pre-night warning banner
  useEffect(() => {
    if (screen !== "playing") return;
    const id = window.setInterval(() => {
      cycleSecondsRef.current += 1;
      const secs = cycleSecondsRef.current;

      if (atmosphere.timeOfDay !== "night" && secs === 105) {
        setShowNightWarning(true);
      }

      if (secs >= 120) {
        cycleSecondsRef.current = 0;
        setShowNightWarning(false);
        setAtmosphere((prev) => {
          const nextTime: TimeOfDay = prev.timeOfDay === "night" ? "day" : "night";
          return { ...prev, timeOfDay: nextTime };
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen, atmosphere.timeOfDay]);

  // Nighttime outdoor door knock event (only inside the tree hollow while playing)
  useEffect(() => {
    if (atmosphere.timeOfDay !== "night") {
      setDoorKnocking(false);
      setDoorMonsterOpen(false);
      setShowDoorStruggle(false);
      return;
    }
    setDoorOpen(false);
    if (screen !== "playing" || activeScene !== "hollow" || doorMonsterOpen) {
      setDoorKnocking(false);
      return;
    }

    const triggerKnock = () => {
      setDoorKnocking(true);
      audioEngine.playDoorKnock();
      showScrollSpeech({
        x: 35.5,
        y: 43,
        title: "屋外傳來聲響",
        text: "叩、叩、叩……這麼晚了，門外好像有誰在敲門？點點圓窗木門看看吧。",
        tone: "hint",
      });
    };

    const firstTimer = window.setTimeout(triggerKnock, 14_000);
    const repeatTimer = window.setInterval(triggerKnock, 38_000);
    return () => {
      window.clearTimeout(firstTimer);
      window.clearInterval(repeatTimer);
    };
  }, [activeScene, atmosphere.timeOfDay, doorMonsterOpen, screen, showScrollSpeech]);

  // Transition to door-closing struggle 0.65s after opening the door to the monster
  useEffect(() => {
    if (
      screen !== "playing" ||
      activeScene !== "hollow" ||
      !doorMonsterOpen ||
      atmosphere.timeOfDay !== "night"
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      setShowDoorStruggle(true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [activeScene, atmosphere.timeOfDay, doorMonsterOpen, screen]);

  const triggerBurst = useCallback(
    (x: number, y: number, kind: BurstEvent["kind"]) => {
      setBurst({ id: Date.now() + Math.random(), x, y, kind });
    },
    [],
  );

  const triggerLayerPulse = useCallback((target: LayerPulseTarget) => {
    setLayerPulse({ target, id: Date.now() + Math.random() });
  }, []);

  const unlockTruthClue = useCallback((clueId: ClueId) => {
    setUnlockedClueIds((prev) => {
      if (prev.has(clueId)) return prev;
      const next = new Set(prev);
      next.add(clueId);
      return next;
    });
  }, []);

  const handleToggleHoldItem = useCallback(
    (item: HiddenItem) => {
      if (!foundItemIds.has(item.id)) return;
      audioEngine.playWoodTap();
      setHeldItemId((prev) => (prev === item.id ? null : item.id));
    },
    [foundItemIds],
  );

  const unlockSecretEgg = useCallback((secretId: SecretEggId) => {
      setDiscoveredSecretIds((prev) => {
        if (prev.has(secretId)) return prev;
        const next = new Set(prev);
        next.add(secretId);
        try {
          window.localStorage.setItem(
            SECRET_EGGS_KEY,
            JSON.stringify(Array.from(next)),
          );
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    },
    [],
  );

  const handleFindItem = useCallback(
    (item: HiddenItem) => {
      if (!showProps) return;

      if (gameMode === "targeted" && targetItem && item.id !== targetItem.id) {
        audioEngine.playWoodTap();
        triggerBurst(item.x, item.y, "miss");
        showScrollSpeech({
          x: item.x,
          y: item.y,
          title: `點名尋寶提示`,
          text: `這是「${item.name}」喔！現在先幫我找找「${targetItem.name}」吧。`,
          tone: "hint",
        });
        return;
      }

      const now = Date.now();
      if (now - lastFindTimestampRef.current <= 8000) {
        comboCountRef.current += 1;
      } else {
        comboCountRef.current = 1;
      }
      lastFindTimestampRef.current = now;
      const currentCombo = comboCountRef.current;

      setFoundItemIds((prev) => {
        if (prev.has(item.id)) return prev;
        const next = new Set(prev);
        next.add(item.id);

        if (next.size === HIDDEN_ITEMS.length) {
          audioEngine.playCompleteFanfare();
          setShowVictoryModal(true);
          setBestSeconds((prevBest) => {
            const updated =
              prevBest === null
                ? elapsedSeconds
                : Math.min(prevBest, elapsedSeconds);
            try {
              window.localStorage.setItem(BEST_TIME_KEY, String(updated));
            } catch {
              // ignore storage quota / privacy mode errors
            }
            return updated;
          });
        } else {
          audioEngine.playFindChime(next.size);
        }

        const remaining = HIDDEN_ITEMS.find(
          (candidate) => !next.has(candidate.id),
        );
        setSelectedItemId(remaining?.id ?? item.id);
        return next;
      });

      setHintItem((current) => (current?.id === item.id ? null : current));
      triggerBurst(item.x, item.y, currentCombo >= 2 ? "combo" : "find");
      triggerElfCheer(1500);
      triggerLayerPulse(
        FOREGROUND_ITEM_IDS.has(item.id) ? "foreground" : "shelves",
      );
      showScrollSpeech({
        x: item.x,
        y: item.y,
        title:
          currentCombo >= 2
            ? `連續尋獲 x${currentCombo}！${item.name}`
            : `找到了！${item.name}`,
        text: item.story,
        tone: "find",
      });
    },
    [
      elapsedSeconds,
      gameMode,
      showProps,
      showScrollSpeech,
      targetItem,
      triggerBurst,
      triggerLayerPulse,
    ],
  );

  const handleInspectFoundItem = useCallback(
    (item: HiddenItem) => {
      setSelectedItemId(item.id);
      audioEngine.playWoodTap();
      triggerLayerPulse(
        FOREGROUND_ITEM_IDS.has(item.id) ? "foreground" : "shelves",
      );
      showScrollSpeech({
        x: item.x,
        y: item.y,
        title: `馬許回顧 · ${item.name}`,
        text: `${item.story} ${item.elfComment}`,
        tone: "find",
      });
    },
    [showScrollSpeech, triggerLayerPulse],
  );

  const handleTriggerEgg = useCallback(
    (egg: EasterEgg) => {
      if (heldItemId) {
        const interaction = ITEM_INTERACTIONS.find(
          (entry) =>
            entry.itemId === heldItemId && entry.targetEggId === egg.id,
        );
        if (interaction) {
          if (interaction.unlocksClue) {
            unlockTruthClue(interaction.unlocksClue);
          }
          if (interaction.opensSewnBook) {
            setShowSewnBookModal(true);
          }
          if (interaction.reinforcesDoor) {
            setDoorReinforced(true);
          }
          if (
            egg.id === "wooden-door" &&
            atmosphere.timeOfDay === "night" &&
            doorKnocking
          ) {
            unlockTruthClue("shadow-identity");
          }
          setHeldItemId(null);
          if (interaction.tone === "dark") {
            audioEngine.playDoorMonsterOpen();
          } else {
            audioEngine.playEggSound(egg.sound);
          }
          triggerBurst(egg.x, egg.y, interaction.tone === "dark" ? "egg" : "find");
          showScrollSpeech({
            x: egg.x,
            y: egg.y,
            title: interaction.title,
            text: interaction.text,
            tone: interaction.tone,
            mouseBone: Boolean(interaction.mouseBone),
          });
          return;
        }
      }

      setDiscoveredEggIds((prev) => {
        if (prev.has(egg.id)) return prev;
        const next = new Set(prev);
        next.add(egg.id);
        return next;
      });

      if (egg.id === "mushroom-elf") {
        triggerLayerPulse("elf");
      } else if (egg.id === "sleeping-mouse") {
        triggerLayerPulse("mouse");
      } else if (egg.id === "bedside-lantern") {
        triggerLayerPulse("bed");
      } else if (egg.id === "hanging-lantern" || egg.id === "shelf-candle") {
        triggerLayerPulse("shelves");
      }

      if (egg.id === "mushroom-elf") {
        triggerElfCheer(1500);
        elfClickStreakRef.current += 1;
      } else {
        elfClickStreakRef.current = 0;
      }

      let lineTitle: string = egg.name;
      let lineText = egg.lines[0] ?? "";
      let lineTone: FloatingSpeech["tone"] = "egg";
      let burstKind: BurstEvent["kind"] = "egg";
      let soundToPlay: EasterEgg["sound"] = egg.sound;

      const deepNightSecret = SECRET_EGGS[0];
      const cocoaSecret = SECRET_EGGS[1];

      const lightKeyMap: Partial<
        Record<
          EasterEgg["id"],
          "hangingLanternOn" | "bedsideLanternOn" | "candleLit"
        >
      > = {
        "hanging-lantern": "hangingLanternOn",
        "bedside-lantern": "bedsideLanternOn",
        "shelf-candle": "candleLit",
      };

      const toggledLightKey = lightKeyMap[egg.id];
      let triggeredElfDarkLine = false;
      if (egg.id === "mushroom-elf") {
        elfDarkLineClicksRef.current += 1;
        elfThirtyClicksRef.current += 1;
        if (elfThirtyClicksRef.current >= 30) {
          elfThirtyClicksRef.current = 0;
          setShowDarkModal(true);
        }
        if (elfDarkLineClicksRef.current >= elfDarkLineTargetRef.current) {
          triggeredElfDarkLine = true;
          elfDarkLineClicksRef.current = 0;
          elfDarkLineTargetRef.current = 10 + Math.floor(Math.random() * 11);
        }
      }

      let triggeredMouseDarkLine = false;
      if (egg.id === "sleeping-mouse") {
        mouseDarkLineClicksRef.current += 1;
        if (mouseDarkLineClicksRef.current >= mouseDarkLineTargetRef.current) {
          triggeredMouseDarkLine = true;
          mouseDarkLineClicksRef.current = 0;
          mouseDarkLineTargetRef.current = 5 + Math.floor(Math.random() * 6);
        }
      }

      if (toggledLightKey) {
        const nextAtm: SceneAtmosphere = {
          ...atmosphere,
          [toggledLightKey]: !atmosphere[toggledLightKey],
        };
        setAtmosphere(nextAtm);
        const allOff =
          !nextAtm.hangingLanternOn &&
          !nextAtm.bedsideLanternOn &&
          !nextAtm.candleLit;
        if (allOff && deepNightSecret) {
          unlockSecretEgg("deep-night-lullaby");
          lineTitle = `★ ${deepNightSecret.name}`;
          lineText = deepNightSecret.discoveredText;
          soundToPlay = "lullaby";
        } else {
          lineText = nextAtm[toggledLightKey]
            ? (egg.lines[1] ?? "")
            : (egg.lines[0] ?? "");
        }
      } else if (egg.id === "wooden-door") {
        if (doorMonsterOpen) {
          return;
        } else if (doorKnocking && atmosphere.timeOfDay === "night") {
          setDoorOpen(false);
          setDoorKnocking(false);
          setDoorMonsterOpen(true);
          audioEngine.playDoorMonsterOpen();
          lineTitle = "推開圓窗木門";
          lineText = "門開了……外頭站著的並不是森林裡的同伴。";
          lineTone = "dark";
        } else if (atmosphere.timeOfDay === "day") {
          const nextDoorOpen = !doorOpen;
          setDoorOpen(nextDoorOpen);
          if (nextDoorOpen) {
            const nextMode = nextSnowMode(atmosphere.snowMode);
            setAtmosphere((prev) => ({ ...prev, snowMode: nextMode }));
            lineTitle = "推開圓窗木門";
            lineText =
              nextMode === "blizzard"
                ? "推開木門探頭一看，外頭的雪突然下得更大了！"
                : nextMode === "calm"
                  ? "推開木門望向雪林，風雪漸漸停歇，整片松林安靜極了。"
                  : "吱呀一聲推開圓窗木門，清冽的冬日雪風伴著松針氣息吹進樹洞！";
          } else {
            lineTitle = "關上圓窗木門";
            lineText = "輕輕關上圓窗木門，把寒風擋在樹洞之外，屋裡又暖呼呼的了。";
          }
        } else {
          const nextMode = nextSnowMode(atmosphere.snowMode);
          setAtmosphere((prev) => ({ ...prev, snowMode: nextMode }));
          lineText =
            nextMode === "blizzard"
              ? (egg.lines[0] ?? "")
              : nextMode === "calm"
                ? (egg.lines[1] ?? "")
                : (egg.lines[2] ?? "");
        }
      } else if (egg.id === "sleeping-mouse" && triggeredMouseDarkLine) {
        lineText = "對不起我真的太餓了.....";
        lineTone = "dark";
      } else if (egg.id === "mushroom-elf" && triggeredElfDarkLine) {
        lineText = "「每年冬天都有同伴消失，今年不知道會剩下多少。」";
        lineTone = "dark";
      } else if (
        egg.id === "mushroom-elf" &&
        cocoaSecret &&
        (atmosphere.snowMode === "blizzard" || elfClickStreakRef.current >= 3)
      ) {
        unlockSecretEgg("blizzard-cocoa-love");
        elfClickStreakRef.current = 0;
        lineTitle = `★ ${cocoaSecret.name}`;
        lineText = cocoaSecret.discoveredText;
        burstKind = "heart";
      } else {
        const count = eggLineCounterRef.current[egg.id] ?? 0;
        lineText = egg.lines[count % egg.lines.length] ?? "";
        eggLineCounterRef.current[egg.id] = count + 1;
      }

      if (egg.id === "wooden-door" && doorKnocking && atmosphere.timeOfDay === "night") {
        // doorMonsterOpen already played playDoorMonsterOpen()
      } else {
        audioEngine.playEggSound(soundToPlay);
      }
      triggerBurst(egg.x, egg.y, burstKind);

      window.queueMicrotask(() => {
        showScrollSpeech({
          x: egg.x,
          y: egg.y,
          title: lineTitle,
          text: lineText,
          tone: lineTone,
          mouseBone: triggeredMouseDarkLine,
        });
      });
    },
    [
      atmosphere,
      doorKnocking,
      doorMonsterOpen,
      doorOpen,
      heldItemId,
      showScrollSpeech,
      triggerBurst,
      triggerElfCheer,
      triggerLayerPulse,
      unlockSecretEgg,
      unlockTruthClue,
    ],
  );

  const handleTriggerDynamicEgg = useCallback(
    (
      id: "wandering-ladybug" | "snow-snowman",
      x: number,
      y: number,
    ) => {
      const secret = SECRET_EGGS.find((s) => s.id === id);
      if (!secret) return;
      unlockSecretEgg(id);
      audioEngine.playEggSound(id === "snow-snowman" ? "snow" : "mouse");
      triggerBurst(x, y, "egg");

      let text = secret.discoveredText;
      let tone: FloatingSpeech["tone"] = "egg";

      if (id === "snow-snowman") {
        snowmanClicksRef.current += 1;
        if (snowmanClicksRef.current >= 5) {
          text = "一個，兩個，三個，四個，明年會是誰？";
          tone = "dark";
        }
      }

      showScrollSpeech({
        x,
        y,
        title: `★ ${secret.name}`,
        text,
        tone,
      });
    },
    [showScrollSpeech, triggerBurst, unlockSecretEgg],
  );

  const handleMissClick = useCallback(
    (x: number, y: number) => {
      audioEngine.playWoodTap();
      triggerBurst(x, y, "miss");
      setSpeech((prev) => (prev?.tone === "dark" ? null : prev));
    },
    [triggerBurst],
  );

  const handleEnterForest = useCallback(() => {
    audioEngine.playEggSound("snow");
    setActiveScene("forest");
    showScrollSpeech({
      x: 50,
      y: 50,
      title: "踏出雪林",
      text: "你推開木門走進樹洞外的冬日松林，冷冽的空氣裡飄著細雪……點擊雪地腳印、結冰小溪或雪人看看吧，或點擊右側「前往三岔路口」踏上 2D 雪林探險！",
      tone: "egg",
    });
  }, [showScrollSpeech]);

  const handleReturnHollow = useCallback(() => {
    audioEngine.playWoodTap();
    setActiveScene("hollow");
    showScrollSpeech({
      x: 35.5,
      y: 43,
      title: "回到樹洞小屋",
      text: "你推門走回暖呼呼的樹洞小屋裡。",
      tone: "egg",
    });
  }, [showScrollSpeech]);

  const triggerAreaReveal = useCallback((scene: SceneId) => {
    const info = SCENE_REVEAL_INFO[scene];
    setAreaReveal({
      id: Date.now() + Math.random(),
      variant: "area",
      title: info.title,
      subtitle: info.subtitle,
    });
  }, []);

  const prevRevealSceneRef = useRef<SceneId | null>(null);
  useEffect(() => {
    if (screen !== "playing") {
      prevRevealSceneRef.current = null;
      setAreaReveal(null);
      return;
    }
    if (prevRevealSceneRef.current !== activeScene) {
      prevRevealSceneRef.current = activeScene;
      setVisitedScenes((prev) => {
        if (prev.has(activeScene)) return prev;
        const next = new Set(prev);
        next.add(activeScene);
        return next;
      });
      if (
        (activeScene === "forest" ||
          activeScene === "crossroads" ||
          activeScene === "lake" ||
          activeScene === "grave" ||
          activeScene === "canyon") &&
        !seenStoryChapters.has(activeScene)
      ) {
        setSeenStoryChapters((prev) => {
          const next = new Set(prev);
          next.add(activeScene);
          return next;
        });
        setActiveStoryChapter(activeScene);
      }
      if (activeScene !== "hollow") {
        setScrollTab((prev) => (prev === "eggs" ? "items" : prev));
      }
      triggerAreaReveal(activeScene);
    }
  }, [screen, activeScene, seenStoryChapters, triggerAreaReveal]);

  const handleNavigateScene = useCallback(
    (scene: SceneId, bypassCaveGate = false, bypassExpedition = false) => {
      if (scene === "cave" && !bypassCaveGate) {
        if (!unreachedCleared) {
          setShowUnreachedGuardian(true);
          return;
        }
        if (!caveKlotskiSolved) {
          if (!caveGateIntroSeen) {
            setShowCaveGateCutscene(true);
          } else {
            setShowCaveKlotski(true);
          }
          return;
        }
      }
      if (!bypassExpedition) {
        const match = findExpeditionRoute(activeScene, scene);
        if (match) {
          audioEngine.playEggSound(scene === "cave" ? "lullaby" : "snow");
          if (scene !== "lake") setFishingMode(false);
          setActiveExpedition(match);
          return;
        }
      }
      audioEngine.playEggSound(scene === "cave" ? "lullaby" : "snow");
      if (scene !== "lake") setFishingMode(false);
      setActiveScene(scene);
      if (scene === "canyon") {
        showScrollSpeech({
          x: 50,
          y: 50,
          title: "雪人的峽谷",
          text:
            loopMemory.loopCount > 1
              ? `寒風吹過成排雪人……第 ${loopMemory.loopCount} 輪的你，似乎在角落看見了一座格外眼熟的雪人。`
              : "峽谷兩側密密麻麻站滿了雪人，每一雙黑石子眼睛都靜靜盯著遠處的山洞。",
          tone: "dark",
        });
      } else if (scene === "cave") {
        showScrollSpeech({
          x: 50,
          y: 48,
          title: "充滿法陣的山洞",
          text: "洞窟裡刻滿發光的永冬法陣，中央那座被樹根纏住的巨大懷錶正等著你觸碰。",
          tone: "dark",
        });
      } else if (scene === "forest") {
        showScrollSpeech({
          x: 50,
          y: 50,
          title: "門外雪林",
          text: "你退回樹洞外的雪林中。",
          tone: "egg",
        });
      } else if (scene === "crossroads") {
        showScrollSpeech({
          x: 50,
          y: 50,
          title: "雪林三岔路口",
          text: "積雪的木路標指向三個方向：左往雪人峽谷、正前是冬湖、右往無名者之墓。",
          tone: "egg",
        });
      } else if (scene === "lake") {
        showScrollSpeech({
          x: 50,
          y: 50,
          title: "冬湖",
          text: "結冰的湖面一片寂靜，寒風從開闊的湖岸吹過。",
          tone: "egg",
        });
      } else if (scene === "grave") {
        showScrollSpeech({
          x: 50,
          y: 50,
          title: "無名者之墓",
          text: "靜謐的林間空地上立著一座沒有刻名的石碑。",
          tone: "egg",
        });
      } else if (scene === "hollow") {
        showScrollSpeech({
          x: 35.5,
          y: 43,
          title: "回到樹洞小屋",
          text: "你推門走回暖呼呼的樹洞小屋裡。",
          tone: "egg",
        });
      }
    },
    [
      activeScene,
      caveGateIntroSeen,
      caveKlotskiSolved,
      loopMemory.loopCount,
      showScrollSpeech,
      unreachedCleared,
    ],
  );

  const markHotspotInspected = useCallback((hotspotId: string) => {
    setInspectedHotspotIds((prev) => {
      if (prev.has(hotspotId)) return prev;
      const next = new Set(prev);
      next.add(hotspotId);
      return next;
    });
  }, []);

  const handleConsumeBait = useCallback((bait: BaitKind) => {
    if (bait === "golden") {
      setGoldenWorms((prev) => Math.max(0, prev - 1));
    } else {
      setNormalWorms((prev) => Math.max(0, prev - 1));
    }
  }, []);

  const handleTriggerForestHotspot = useCallback(
    (hotspot: ForestHotspot) => {
      const isNight = atmosphere.timeOfDay === "night";
      if (hotspot.id === "return-door") {
        handleReturnHollow();
        return;
      }

      if (hotspot.id === "enter-canyon") {
        handleNavigateScene("crossroads");
        return;
      }

      markHotspotInspected(hotspot.id);

      if (hotspot.id === "frozen-creek" && heldItemId === "flower-frame") {
        setHeldItemId(null);
        unlockTruthClue("mycelium-secret");
        audioEngine.playDoorMonsterOpen();
        triggerBurst(hotspot.x, hotspot.y, "egg");
        showScrollSpeech({
          x: hotspot.x,
          y: hotspot.y,
          title: "小花相框與結冰小溪",
          text: "你拿著相框比對著冰封的溪岸——照片裡開滿雛菊的地方如今只剩死寂的凍土，彷彿整條溪的生氣都被樹洞吸走了……",
          tone: "dark",
        });
        return;
      }

      audioEngine.playEggSound(isNight ? "lullaby" : "snow");
      triggerBurst(hotspot.x, hotspot.y, "egg");
      showScrollSpeech({
        x: hotspot.x,
        y: hotspot.y,
        title: hotspot.name,
        text: isNight ? hotspot.nightText : hotspot.dayText,
        tone: isNight ? "dark" : "egg",
      });
    },
    [
      atmosphere.timeOfDay,
      canyonWoodClicks,
      handleNavigateScene,
      handleReturnHollow,
      heldItemId,
      markHotspotInspected,
      showScrollSpeech,
      triggerBurst,
      unlockTruthClue,
    ],
  );

  const handleTriggerSceneHotspot = useCallback(
    (
      scene: "crossroads" | "lake" | "grave" | "canyon" | "cave",
      hotspot: SceneHotspot,
    ) => {
      const isNight = atmosphere.timeOfDay === "night";
      if (scene === "crossroads" && hotspot.id === "crossroads-left-blocked") {
        const nextClicks = canyonWoodClicks + 1;
        if (nextClicks >= 2) {
          setCanyonUnlocked(true);
          setCanyonWoodClicks(0);
          audioEngine.playDoorSlam();
          triggerBurst(hotspot.x, hotspot.y, "find");
          showScrollSpeech({
            x: hotspot.x,
            y: hotspot.y,
            title: "倒木已清開",
            text: "咔啦一聲，擋在左側的倒木被推開了！現在可以前往「雪人峽谷」。",
            tone: "find",
          });
        } else {
          setCanyonWoodClicks(nextClicks);
          audioEngine.playWoodTap();
          triggerBurst(hotspot.x, hotspot.y, "egg");
          showScrollSpeech({
            x: hotspot.x,
            y: hotspot.y,
            title: hotspot.name,
            text: "橫亙在左側的倒木鬆動了一些……（再點一下木頭即可破開，測試用）",
            tone: "egg",
          });
        }
        return;
      }

      if (scene === "canyon" && hotspot.id === "canyon-cave-mouth") {
        handleNavigateScene("cave");
        return;
      }

      if (scene === "cave" && hotspot.id === "cave-altar") {
        markHotspotInspected(hotspot.id);
        if (caveShattered) {
          setShowMash2DFinalBattle(true);
        } else {
          setShowBossBattle(true);
        }
        return;
      }

      markHotspotInspected(hotspot.id);

      let text = isNight ? hotspot.nightText : hotspot.dayText;
      if (
        scene === "canyon" &&
        hotspot.id === "canyon-snowmen-left" &&
        loopMemory.loopCount > 1 &&
        loopMemory.lastDeathSeconds !== null
      ) {
        text = `其中一個雪人腳邊寫著：「第 ${loopMemory.loopCount - 1} 輪，撐了 ${loopMemory.lastDeathSeconds} 秒」……那正是上一輪的你。`;
      }

      if (scene === "grave") {
        const nextCount = graveInspectCount + 1;
        setGraveInspectCount(nextCount);
        if (!graveSoulRevealed && nextCount >= 2) {
          setGraveSoulRevealed(true);
          audioEngine.playEggSound("lullaby");
          triggerBurst(50, 55, "egg");
          showScrollSpeech({
            x: 50,
            y: 55,
            title: "墓碑後的微光",
            text: `${text}——一縷冰藍的靈光突然從墓碑後方緩緩浮現，一個小小的無名靈魂出現在風雪中！`,
            tone: "egg",
          });
          return;
        }
      }

      const useDarkTone = isNight || scene === "cave";
      audioEngine.playEggSound(useDarkTone ? "lullaby" : "snow");
      triggerBurst(hotspot.x, hotspot.y, "egg");
      showScrollSpeech({
        x: hotspot.x,
        y: hotspot.y,
        title: hotspot.name,
        text,
        tone: useDarkTone ? "dark" : "egg",
      });
    },
    [
      atmosphere.timeOfDay,
      canyonWoodClicks,
      caveKlotskiSolved,
      graveInspectCount,
      graveSoulRevealed,
      handleNavigateScene,
      loopMemory.lastDeathSeconds,
      loopMemory.loopCount,
      showScrollSpeech,
      triggerBurst,
      unreachedCleared,
      unlockedClueIds.size,
    ],
  );

  const triggerHintForItem = useCallback(
    (target: HiddenItem) => {
      if (!showProps) {
        setShowProps(true);
      }
      setSelectedItemId(target.id);
      setHintItem(target);
      setHintsUsed((prev) => prev + 1);
      audioEngine.playHintPing();
      showScrollSpeech({
        x: target.x,
        y: target.y,
        title: `線索 · ${target.name}`,
        text: target.hint,
        tone: "hint",
      });

      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
      }
      hintTimerRef.current = window.setTimeout(() => {
        setHintItem(null);
      }, 4500);
    },
    [showProps, showScrollSpeech],
  );

  const handleQuickHint = useCallback(() => {
    if (activeScene !== "hollow") {
      audioEngine.playHintPing();
      setHintsUsed((prev) => prev + 1);

      let title = "探索提示";
      let text = "試著點擊場景中的線索與路口標誌。";

      if (activeScene === "forest") {
        title = "門外雪林・提示";
        text =
          "可以點擊雪地腳印、結冰小溪或松果雪人調查線索，或點擊右側「前往三岔路口」繼續深入森林。";
      } else if (activeScene === "crossroads") {
        title = "雪林三岔路・提示";
        text = canyonUnlocked
          ? "三條道路皆已暢通：可前往「冬湖」釣魚、前往「無名者之墓」尋找靈魂，或進入「雪人峽谷」。"
          : "左側通往雪人峽谷的路被倒木擋住了，試著連續點擊倒木兩下將它破開，或先前往「冬湖」與「無名者之墓」。";
      } else if (activeScene === "lake") {
        title = "冬湖・提示";
        if (hasSnowKey) {
          text = "你已經釣到「冰晶雪花鑰匙」了！可以回到三岔路口前往「無名者之墓」。";
        } else if (!hasGraveHint && normalWorms + goldenWorms <= 0) {
          text =
            "目前身上沒有釣魚用的魚餌……先到「無名者之墓」探索並和裡頭的小幽靈對話看看吧！";
        } else if (normalWorms + goldenWorms <= 0) {
          text =
            "目前沒有蚯蚓當魚餌！請先退回「雪林三岔路」或「門外雪林」，點擊泥土堆用鏟子挖點蚯蚓（挖到黃金蚯蚓還必出稀有目標喔）。";
        } else if (goldenWorms > 0) {
          text =
            "你身上有稀有的「黃金蚯蚓」！拿起釣竿後在右上角切換使用黃金蚯蚓，必定能釣起虹彩幻冬魚或冰晶雪花鑰匙！";
        } else if (maroFedFish) {
          text = "點擊湖邊的釣竿開始釣魚，試著從結冰的湖水中釣出特別的「冰晶雪花鑰匙」。";
        } else if (caughtFishingIds.has("special-rainbow-fish")) {
          text = "你已經釣到那條「特殊的魚」了！快回到「無名者之墓」餵給餓壞的無名小幽靈吧。";
        } else {
          text = "點擊湖邊的釣竿開始釣魚，試著釣出無名小幽靈想吃的「特殊的魚」。";
        }
      } else if (activeScene === "grave") {
        title = "無名者之墓・提示";
        if (maroAwakened) {
          text = "馬羅已經喚醒！點擊他發光的靈魂，即可進入「馬羅線三階段靈魂共鳴試煉」。";
        } else if (graveSoulRevealed) {
          if (maroFedFish) {
            text = hasSnowKey
              ? "你身上帶著「冰晶雪花鑰匙」，快點擊無名小幽靈喚醒他的記憶吧！"
              : "去「冬湖」釣回那把「冰晶雪花鑰匙」，交給無名小幽靈吧。";
          } else {
            text = caughtFishingIds.has("special-rainbow-fish")
              ? "你身上帶著那條「特殊的魚」，快點擊無名小幽靈餵給他吃吧！"
              : "點擊現身的無名小幽靈對話，他似乎餓壞了，想吃「冬湖」深處的一種「特殊的魚」。";
          }
        } else {
          text = "墓碑前目前空無一人……試著點擊「無名者的墓碑」或墓前的花束與雪地調查兩次，看看會發生什麼事。";
        }
      } else if (activeScene === "canyon") {
        title = "雪人峽谷・提示";
        text = caveKlotskiSolved
          ? "洞口石門已開啟，點擊盡頭的「幽暗山洞入口」即可進入永冬祭壇。"
          : unreachedCleared
            ? "未至者已讓出道路，點擊盡頭的「幽暗山洞入口」解開洞口符文石鎖即可進入祭壇。"
            : "點擊盡頭的「幽暗山洞入口」，通過峽谷守關者「未至者」的考驗就能前往祭壇。";
      } else if (activeScene === "cave") {
        title = "永冬祭壇・提示";
        text = "點擊山洞中央發光的永冬法陣與巨大懷錶，揭開馬許的執念並迎向最終決戰！";
      }

      showScrollSpeech({
        x: 50,
        y: 45,
        title,
        text,
        tone: "hint",
      });
      return;
    }

    const selectedUnfound =
      gameMode === "targeted"
        ? targetItem
        : HIDDEN_ITEMS.find(
            (item) => item.id === selectedItemId && !foundItemIds.has(item.id),
          );
    const target =
      selectedUnfound ??
      HIDDEN_ITEMS.find((item) => !foundItemIds.has(item.id));
    if (!target) {
      showScrollSpeech({
        x: 35.5,
        y: 45,
        title: "樹洞過冬準備就緒",
        text: "清單上的過冬物品都找齊了！你可以點擊左側「木門」踏出雪林，或檢視「異樣筆記」尋找真相。",
        tone: "hint",
      });
      return;
    }
    triggerHintForItem(target);
  }, [
    activeScene,
    canyonUnlocked,
    caughtFishingIds,
    foundItemIds,
    gameMode,
    goldenWorms,
    graveSoulRevealed,
    hasGraveHint,
    hasSnowKey,
    maroAwakened,
    maroFedFish,
    normalWorms,
    selectedItemId,
    showScrollSpeech,
    targetItem,
    triggerHintForItem,
    unreachedCleared,
    caveKlotskiSolved,
  ]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (!next) {
        if (volume === 0) {
          setVolume(0.75);
          audioEngine.setVolume(0.75);
        }
        if (bgmVolume === 0) {
          setBgmVolume(0.75);
          audioEngine.setBgmVolume(0.75);
        }
      }
      audioEngine.setMuted(next);
      return next;
    });
  }, [bgmVolume, volume]);

  const handleChangeVolume = useCallback(
    (nextVolume: number) => {
      const clamped = Math.min(1, Math.max(0, Number(nextVolume.toFixed(2))));
      setVolume(clamped);
      try {
        window.localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
      } catch {
        // ignore storage quota errors
      }
      if (clamped > 0 && muted) {
        setMuted(false);
        audioEngine.setMuted(false);
      } else if (clamped === 0 && !muted) {
        setMuted(true);
        audioEngine.setMuted(true);
      }
      audioEngine.setVolume(clamped);
    },
    [muted],
  );

  const handleChangeBgmVolume = useCallback(
    (nextBgmVolume: number) => {
      const clamped = Math.min(1, Math.max(0, Number(nextBgmVolume.toFixed(2))));
      setBgmVolume(clamped);
      try {
        window.localStorage.setItem(BGM_VOLUME_STORAGE_KEY, String(clamped));
      } catch {
        // ignore storage quota errors
      }
      if (clamped > 0) {
        if (muted) {
          setMuted(false);
          audioEngine.setMuted(false);
        }
        if (volume === 0) {
          setVolume(0.75);
          audioEngine.setVolume(0.75);
        }
      }
      audioEngine.setBgmVolume(clamped);
    },
    [muted, volume],
  );

  const handleToggleAmbience = useCallback(() => {
    setAmbienceOn((prev) => {
      const next = !prev;
      if (next && muted) {
        setMuted(false);
        audioEngine.setMuted(false);
      }
      audioEngine.setAmbience(next);
      return next;
    });
  }, [muted]);

  const handleToggleProps = useCallback(() => {
    setShowProps((prev) => {
      const next = !prev;
      audioEngine.playWoodTap();
      showScrollSpeech({
        x: 50,
        y: 50,
        title: next ? "擺設已歸位" : "空樹洞預覽",
        text: next
          ? "所有暖呼呼的冬日家當都回來了，繼續尋寶吧！"
          : "暫時收起擺設，欣賞原本靜悄悄的空樹洞底圖。",
        tone: "egg",
      });
      return next;
    });
  }, [showScrollSpeech]);

  const handleCycleTimeOfDay = useCallback(() => {
    cycleSecondsRef.current = 0;
    setShowNightWarning(false);
    setAtmosphere((prev) => {
      const nextTime = nextTimeOfDay(prev.timeOfDay);
      audioEngine.playWoodTap();
      showScrollSpeech({
        x: 35,
        y: 35,
        title: `天色切換 · ${timeOfDayLabel(nextTime)}`,
        text:
          nextTime === "dawn"
            ? "晨曦微光灑進松林，樹洞裡透出淡淡的奶油金。"
            : nextTime === "dusk"
              ? "夕陽餘暉染紅雪地，樹洞顯得格外溫暖。"
              : nextTime === "day"
                ? "冬日白晝降臨，柔和雪光照亮了整片森林。"
                : "夜幕重新降臨，銀白雪夜最適合點燈聽故事。",
        tone: "egg",
      });
      return { ...prev, timeOfDay: nextTime };
    });
  }, [showScrollSpeech]);

  const handleToggleGameMode = useCallback(() => {
    setGameMode((prev) => {
      const next: GameMode = prev === "free" ? "targeted" : "free";
      audioEngine.playWoodTap();
      showScrollSpeech({
        x: 50,
        y: 50,
        title: next === "targeted" ? "點名尋寶模式" : "自由尋寶模式",
        text:
          next === "targeted"
            ? "已切換為點名尋寶！請依序找出清單上唯一指定的物品。"
            : "已切換回自由尋寶，可依喜好自由探索樹洞裡的每個角落。",
        tone: "hint",
      });
      return next;
    });
  }, [showScrollSpeech]);

  const resetWithLoopMemory = useCallback(
    (ending: LoopEndingKind | null) => {
      const nextMemory = recordLoopReset(loopMemory, ending, elapsedSeconds);
    clearRunSnapshot();
    setSavedSnapshot(null);
    goldenBossDryCountRef.current = 0;
      setLoopMemory(nextMemory);
      setFoundItemIds(new Set());
      setSelectedItemId(HIDDEN_ITEMS[0]?.id ?? null);
      setHeldItemId(null);
      setUnlockedClueIds(new Set());
      setDoorReinforced(false);
      setHintItem(null);
      setHintsUsed(0);
      setElapsedSeconds(0);
      setShowVictoryModal(false);
      setShowDarkModal(false);
      setShowDoorStruggle(false);
      setShowChaseGame(false);
      setShowSewnBookModal(false);
      setShowBossBattle(false);
      setShowMash2DFinalBattle(false);
      setVisitedVillage(false);
      setTownQuestState(INITIAL_TOWN_QUEST_STATE);
      setShowUnreachedGuardian(false);
      setUnreachedCleared(false);
      setShowCaveGateCutscene(false);
      setCaveGateIntroSeen(false);
      setShowCaveKlotski(false);
      setCaveKlotskiSolved(false);
      setShowMaroBattle(false);
      setMaroCheckpointStage(1);
      setShowMaroMemory(false);
      setShowMashEndCutscene(false);
      setShowPostBossChoice(false);
      setShowFinalQuoteInterlude(false);
      setShowGoodEnding(false);
      setShowMaroEnding(false);
      setShowDarkEnding(false);
      setCorpsesEndingReason(null);
      setCaveShattered(false);
      setCanyonUnlocked(false);
      setCanyonWoodClicks(0);
      setFishingMode(false);
      setHasGraveHint(false);
      setMaroFedFish(false);
      setHasSnowKey(false);
      setGraveInspectCount(0);
      setGraveSoulRevealed(false);
      setMaroAwakened(false);
      setMaroTrialCleared(false);
      setCaughtFishingIds(new Set());
      setNormalWorms(0);
      setGoldenWorms(0);
      setSelectedBait("normal");
      setInspectedHotspotIds(new Set());
      setActiveExpedition(null);
      setActiveStoryChapter(null);
      setSeenStoryChapters(new Set());
      setActiveScene("hollow");
      setDoorOpen(false);
      setDoorKnocking(false);
      setDoorMonsterOpen(false);
      setShowNightWarning(false);
      setShowSettings(false);
      setShowProps(true);
      setScrollCollapsed(false);
      comboCountRef.current = 0;
      lastFindTimestampRef.current = 0;
      elfClickStreakRef.current = 0;
      elfDarkLineClicksRef.current = 0;
      elfDarkLineTargetRef.current = 10 + Math.floor(Math.random() * 11);
      elfThirtyClicksRef.current = 0;
      mouseDarkLineClicksRef.current = 0;
      mouseDarkLineTargetRef.current = 5 + Math.floor(Math.random() * 6);
      snowmanClicksRef.current = 0;
      cycleSecondsRef.current = 0;
      setAtmosphere({
        hangingLanternOn: true,
        bedsideLanternOn: true,
        candleLit: true,
        snowMode: "gentle",
        timeOfDay: "day",
      });
      audioEngine.playWoodTap();

      const greetingText =
        nextMemory.lastEnding === "corpses"
          ? `第 ${nextMemory.loopCount} 輪……又按下「重來」了呀？雪人峽谷與山洞裡，又多了一個上一輪的你喔。`
          : nextMemory.lastEnding === "rotten"
            ? `第 ${nextMemory.loopCount} 輪，歡迎回來。這次別再一直戳我了，好嗎，人類？`
            : nextMemory.lastEnding === "cage"
              ? `第 ${nextMemory.loopCount} 輪……明明上一輪答應要永遠留下來的。`
              : nextMemory.lastEnding === "good"
                ? `……明明已經迎接春天了，你還是捨不得關掉這個世界，又回來了嗎？`
                : `第 ${nextMemory.loopCount} 輪開始了——這次，你打算在這個冬天裡走多遠呢，人類？`;

      window.queueMicrotask(() => {
        showScrollSpeech({
          x: 69.8,
          y: 52.8,
          title: `輪迴第 ${nextMemory.loopCount} 輪`,
          text: greetingText,
          tone: "dark",
        });
      });
    },
    [elapsedSeconds, loopMemory, showScrollSpeech],
  );

  const handleReset = useCallback(() => {
    resetWithLoopMemory(null);
  }, [resetWithLoopMemory]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (showChaseGame || activeExpedition !== null) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "h") {
        handleQuickHint();
      } else if (key === "m") {
        handleToggleMute();
      } else if (key === "z") {
        setMagnifierOn((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeExpedition, handleQuickHint, handleToggleMute, showChaseGame]);

  const handleEnterHollowFromOpening = useCallback(() => {
    void preloadAssets(CRITICAL_HOLLOW_ASSETS);
    setScreen("playing");
  }, []);

  // Auto-save mid-run progress so refreshing does not wipe the current loop
  useEffect(() => {
    if (screen !== "playing") return;
    const snap = {
      activeScene,
      visitedScenes: Array.from(visitedScenes),
      foundItemIds: Array.from(foundItemIds),
      discoveredEggIds: Array.from(discoveredEggIds),
      unlockedClueIds: Array.from(unlockedClueIds),
      inspectedHotspotIds: Array.from(inspectedHotspotIds),
      caughtFishingIds: Array.from(caughtFishingIds),
      canyonUnlocked,
      hasGraveHint,
      maroFedFish,
      hasSnowKey,
      graveSoulRevealed,
      maroAwakened,
      maroTrialCleared,
      unreachedCleared,
      caveKlotskiSolved,
      caveShattered,
      normalWorms,
      goldenWorms,
      selectedBait,
      elapsedSeconds,
      hintsUsed,
      doorReinforced,
      seenStoryChapters: Array.from(seenStoryChapters),
    };
    saveRunSnapshot(snap);
  }, [
    activeScene,
    canyonUnlocked,
    caughtFishingIds,
    caveKlotskiSolved,
    caveShattered,
    discoveredEggIds,
    doorReinforced,
    elapsedSeconds,
    foundItemIds,
    goldenWorms,
    graveSoulRevealed,
    hasGraveHint,
    hasSnowKey,
    hintsUsed,
    inspectedHotspotIds,
    maroAwakened,
    maroFedFish,
    maroTrialCleared,
    normalWorms,
    screen,
    seenStoryChapters,
    selectedBait,
    unlockedClueIds,
    unreachedCleared,
    visitedScenes,
  ]);

  const handleResumeSavedRun = useCallback(() => {
    if (!savedSnapshot) return;
    audioEngine.playHintPing();
    if (!muted) {
      audioEngine.setAmbience(true);
      setAmbienceOn(true);
    }
    void preloadAssets(CRITICAL_HOLLOW_ASSETS);
    setActiveScene(savedSnapshot.activeScene ?? "hollow");
    setVisitedScenes(new Set(savedSnapshot.visitedScenes ?? ["hollow"]));
    setFoundItemIds(new Set(savedSnapshot.foundItemIds ?? []));
    setDiscoveredEggIds(new Set(savedSnapshot.discoveredEggIds ?? []));
    setUnlockedClueIds(new Set(savedSnapshot.unlockedClueIds ?? []));
    setInspectedHotspotIds(new Set(savedSnapshot.inspectedHotspotIds ?? []));
    setCaughtFishingIds(new Set(savedSnapshot.caughtFishingIds ?? []));
    setCanyonUnlocked(Boolean(savedSnapshot.canyonUnlocked));
    setHasGraveHint(Boolean(savedSnapshot.hasGraveHint));
    setMaroFedFish(Boolean(savedSnapshot.maroFedFish));
    setHasSnowKey(Boolean(savedSnapshot.hasSnowKey));
    setGraveSoulRevealed(Boolean(savedSnapshot.graveSoulRevealed));
    setMaroAwakened(Boolean(savedSnapshot.maroAwakened));
    setMaroTrialCleared(Boolean(savedSnapshot.maroTrialCleared));
    setUnreachedCleared(Boolean(savedSnapshot.unreachedCleared));
    setCaveKlotskiSolved(Boolean(savedSnapshot.caveKlotskiSolved));
    setCaveShattered(Boolean(savedSnapshot.caveShattered));
    setNormalWorms(savedSnapshot.normalWorms ?? 0);
    setGoldenWorms(savedSnapshot.goldenWorms ?? 0);
    setSelectedBait(savedSnapshot.selectedBait ?? "normal");
    setElapsedSeconds(savedSnapshot.elapsedSeconds ?? 0);
    setHintsUsed(savedSnapshot.hintsUsed ?? 0);
    setDoorReinforced(Boolean(savedSnapshot.doorReinforced));
    setSeenStoryChapters(new Set(savedSnapshot.seenStoryChapters ?? []));
    setScreen("playing");
  }, [muted, savedSnapshot]);

  if (screen === "title") {
    return (
      <TitleScreen
        muted={muted}
        bgmVolume={bgmVolume}
        hasSavedRun={savedSnapshot !== null}
        onToggleMute={handleToggleMute}
        onChangeBgmVolume={handleChangeBgmVolume}
        onResumeRun={handleResumeSavedRun}
        onStartNewJourney={() => {
          audioEngine.playHintPing();
          clearRunSnapshot();
          setSavedSnapshot(null);
          if (!muted) {
            audioEngine.setAmbience(true);
            setAmbienceOn(true);
          }
          setScreen("character-select");
        }}
      />
    );
  }

  if (screen === "character-select") {
    return (
      <CharacterSelectScreen
        initialGender={playerGender}
        muted={muted}
        bgmVolume={bgmVolume}
        onToggleMute={handleToggleMute}
        onChangeBgmVolume={handleChangeBgmVolume}
        onBack={() => setScreen("title")}
        onConfirm={(gender) => {
          audioEngine.playFindChime(1);
          savePlayerGender(gender);
          setPlayerGender(gender);
          void preloadAssets(CRITICAL_HOLLOW_ASSETS);
          setScreen("intro");
        }}
      />
    );
  }

  if (screen === "intro") {
    return (
      <WakeUpIntroOverlay
        gender={playerGender}
        muted={muted}
        bgmVolume={bgmVolume}
        onToggleMute={handleToggleMute}
        onChangeBgmVolume={handleChangeBgmVolume}
        onComplete={() => {
          audioEngine.playWoodTap();
          handleEnterHollowFromOpening();
        }}
      />
    );
  }

  const sceneJournal: SceneJournalState = {
    activeScene,
    visitedScenes,
    inspectedHotspotIds,
    canyonUnlocked,
    caughtFishingIds,
    fishingMode,
    hasGraveHint,
    normalWorms,
    goldenWorms,
    graveInspectCount,
    graveSoulRevealed,
    maroFedFish,
    hasSnowKey,
    maroAwakened,
    maroTrialCleared,
    unreachedCleared,
    caveKlotskiSolved,
    caveShattered,
    loopCount: loopMemory.loopCount,
    lastDeathSeconds: loopMemory.lastDeathSeconds,
  };

  const hudProgress = getPrimaryTabMeta(
    sceneJournal,
    foundItemIds.size,
    HIDDEN_ITEMS.length,
  );

  const handleShowJournalNote = (
    title: string,
    text: string,
    tone: "hint" | "egg" = "hint",
  ) => {
    audioEngine.playWoodTap();
    showScrollSpeech({ x: 50, y: 50, title, text, tone });
  };

  return (
    <div
      style={
        {
          "--storybook-cursor": 'url("./assets/cursor-normal.png") 2 2, auto',
          "--storybook-cursor-grab": 'url("./assets/cursor-grab.png") 4 8, grabbing',
        } as CSSProperties
      }
      className="cursor-storybook relative flex h-dvh w-screen overflow-hidden bg-[#f6efe0]"
    >
      {/* Subtle watercolor paper tint so the entire viewport feels like one storybook page */}
      <img
        src={SCENE_ASSETS.base}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 size-full scale-110 object-cover opacity-18 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#f6efe0]/75 via-[#f6efe0]/40 to-[#f4ebd6]/80"
      />

      {/* Pre-nightfall atmospheric warning banner */}
      {showNightWarning && atmosphere.timeOfDay !== "night" && (
        <div
          role="status"
          aria-live="polite"
          className="animate-scroll-text pointer-events-none fixed top-16 left-1/2 z-40 -translate-x-1/2"
        >
          <div className="flex items-center gap-2.5 rounded-full border-2 border-amber-warm/65 bg-[#241914]/92 px-5 py-2 font-(--font-serif-story) text-sm font-bold tracking-wide text-[#f7e9cf] shadow-xl backdrop-blur-xs sm:text-base">
            <SunMoonIcon className="size-4.5 text-amber-glow" />
            <span>夜幕即將降臨，屋外漸漸安靜了下來……</span>
          </div>
        </div>
      )}

      {/* Top vintage parchment HUD matching designer reference */}
      <header className="pointer-events-none fixed inset-x-3 top-2.5 z-40 flex items-center justify-between gap-2">
        {/* Top-left title & progress bar box */}
        <div className="pointer-events-auto flex items-center divide-x divide-bark/20 rounded-lg border border-bark/30 bg-[#f7efd9]/94 px-3.5 py-2 shadow-sm backdrop-blur-xs">
          <div className="flex items-center gap-1.5 pr-3">
            <LanternIcon className="size-4 text-toadstool sm:size-4.5" />
            <h1 className="font-(--font-serif-story) text-sm font-bold tracking-wide text-bark sm:text-[15px]">
              {activeScene === "hollow"
                ? "樹洞冬日尋寶記"
                : SCENE_LABELS[activeScene]}
            </h1>
          </div>
          <div className="px-3 text-xs font-semibold text-bark sm:text-sm">
            {hudProgress.hudText}
          </div>
          <div
            className="hidden pl-3 font-mono text-xs font-semibold text-bark-soft sm:block sm:text-sm"
            title="經過時間"
          >
            {formatTime(elapsedSeconds)}
          </div>
        </div>

        {/* Top-right 4 vintage action buttons matching designer reference */}
        <div className="pointer-events-auto relative flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowWorldMap(true)}
            title="開啟世界地圖"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-bark/30 bg-[#f7efd9]/94 px-3 py-2 text-xs font-semibold text-bark shadow-sm transition hover:bg-[#fff9ea] sm:text-sm"
          >
            <MapIcon className="size-4 text-pine" />
            <span className="hidden sm:inline">地圖</span>
          </button>

          <button
            type="button"
            onClick={handleQuickHint}
            title="顯示目前場景提示（快捷鍵 H）"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-bark/30 bg-[#f7efd9]/94 px-3 py-2 text-xs font-semibold text-bark shadow-sm transition hover:bg-[#fff9ea] sm:text-sm"
          >
            <SearchHintIcon className="size-4 text-amber-warm" />
            <span>提示</span>
          </button>

          <button
            type="button"
            onClick={() => setMagnifierOn((prev) => !prev)}
            title="切換局部放大鏡（快捷鍵 Z，開啟時可按右鍵關閉）"
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold shadow-sm transition sm:text-sm ${
              magnifierOn
                ? "border-amber-warm/60 bg-[#fff5db] text-bark"
                : "border-bark/30 bg-[#f7efd9]/94 text-bark hover:bg-[#fff9ea]"
            }`}
          >
            <MagnifierIcon className="size-4 text-amber-warm" />
            <span className="hidden md:inline">放大鏡</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (window.innerWidth < 1024) {
                setMobileDrawerOpen((prev) => !prev);
              } else {
                setShowChecklist(true);
                setScrollTab((prev) => (prev === "eggs" ? "items" : "eggs"));
              }
            }}
            title="切換尋寶清單／彩蛋統計頁"
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold shadow-sm transition sm:text-sm ${
              (scrollTab === "eggs" && showChecklist) || mobileDrawerOpen
                ? "border-amber-warm/60 bg-[#fff5db] text-bark"
                : "border-bark/30 bg-[#f7efd9]/94 text-bark hover:bg-[#fff9ea]"
            }`}
          >
            <BookIcon className="size-4 text-bark-soft" />
            <span>筆記本</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowSettings(false);
              setShowAudioPanel((prev) => !prev);
            }}
            aria-expanded={showAudioPanel}
            aria-label="音量與音效控制"
            title="調整音樂與整體音量（按 M 可快速靜音）"
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold shadow-sm transition sm:text-sm ${
              showAudioPanel
                ? "border-amber-warm/60 bg-[#fff5db] text-bark"
                : "border-bark/30 bg-[#f7efd9]/94 text-bark hover:bg-[#fff9ea]"
            }`}
          >
            {muted || volume === 0 ? (
              <VolumeOffIcon className="size-4 text-bark-soft" />
            ) : (
              <VolumeOnIcon className="size-4 text-bark" />
            )}
            <span className="hidden sm:inline">聲音</span>
          </button>

          {/* Audio / Volume popover */}
          {showAudioPanel && (
            <div className="absolute top-10 right-0 z-50 flex w-60 flex-col gap-2.5 rounded-xl border border-bark/25 bg-[#f7efd9]/98 p-3 shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-bark">聲音設定</span>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-semibold transition ${
                    muted
                      ? "border-toadstool/40 bg-toadstool/12 text-toadstool"
                      : "border-pine/35 bg-pine/12 text-pine"
                  }`}
                >
                  {muted ? "已靜音（點擊開啟）" : "靜音（M）"}
                </button>
              </div>

              <label className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px] font-medium text-bark-soft">
                  <span>背景音樂（BGM）</span>
                  <span className="font-mono tabular-nums text-bark">
                    {muted ? 0 : Math.round(bgmVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={muted ? 0 : Math.round(bgmVolume * 100)}
                  aria-label="背景音樂音量"
                  onChange={(e) =>
                    handleChangeBgmVolume(Number(e.target.value) / 100)
                  }
                  className="h-1.5 w-full cursor-pointer accent-[#b9772e]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px] font-medium text-bark-soft">
                  <span>整體音量（含音效）</span>
                  <span className="font-mono tabular-nums text-bark">
                    {muted ? 0 : Math.round(volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={muted ? 0 : Math.round(volume * 100)}
                  aria-label="整體音量"
                  onChange={(e) =>
                    handleChangeVolume(Number(e.target.value) / 100)
                  }
                  className="h-1.5 w-full cursor-pointer accent-[#b9772e]"
                />
              </label>

              <button
                type="button"
                onClick={handleToggleAmbience}
                className="flex cursor-pointer items-center justify-between rounded-lg border border-bark/15 bg-white/55 px-2.5 py-1.5 text-left text-xs font-medium text-bark transition hover:bg-amber-glow/25"
              >
                <span className="flex items-center gap-1.5">
                  <WindSnowIcon className="size-3.5 text-frost" />
                  雪夜微風聲
                </span>
                <span className="text-[11px] font-bold text-pine">
                  {ambienceOn && !muted ? "開" : "關"}
                </span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setShowAudioPanel(false);
              setShowSettings((prev) => !prev);
            }}
            aria-expanded={showSettings}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold shadow-sm transition sm:text-sm ${
              showSettings
                ? "border-amber-warm/60 bg-[#fff5db] text-bark"
                : "border-bark/30 bg-[#f7efd9]/94 text-bark hover:bg-[#fff9ea]"
            }`}
          >
            <SettingsIcon className="size-4 text-bark-soft" />
            <span className="hidden sm:inline">設定</span>
          </button>

          {/* Compact settings popover */}
          {showSettings && (
            <div className="absolute top-10 right-0 z-50 flex w-52 flex-col gap-1 rounded-xl border border-bark/25 bg-[#f7efd9]/98 p-2 shadow-lg">
              <button
                type="button"
                onClick={handleToggleGameMode}
                className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-bark transition hover:bg-amber-glow/25"
              >
                <span>尋寶模式</span>
                <span className="text-[11px] font-bold text-pine">
                  {gameMode === "targeted" ? "點名" : "自由"}
                </span>
              </button>
              <button
                type="button"
                onClick={handleCycleTimeOfDay}
                className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-bark transition hover:bg-amber-glow/25"
              >
                <span className="flex items-center gap-1.5">
                  <SunMoonIcon className="size-3.5 text-amber-warm" />
                  樹洞天色
                </span>
                <span className="text-[11px] font-bold text-bark-soft">
                  {timeOfDayLabel(atmosphere.timeOfDay)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowChecklist((prev) => !prev)}
                className="hidden cursor-pointer rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-bark transition hover:bg-amber-glow/25 lg:block"
              >
                {showChecklist ? "隱藏右側清單" : "顯示右側清單"}
              </button>
              <button
                type="button"
                onClick={() => setShowMarkers((prev) => !prev)}
                className="cursor-pointer rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-bark transition hover:bg-amber-glow/25"
              >
                {showMarkers ? "隱藏尋獲標記" : "顯示尋獲標記"}
              </button>
              <button
                type="button"
                onClick={handleToggleAmbience}
                className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-bark transition hover:bg-amber-glow/25"
              >
                <span className="flex items-center gap-1.5">
                  <WindSnowIcon className="size-3.5 text-frost" />
                  雪夜微風聲
                </span>
                <span className="text-[11px] font-bold text-pine">
                  {ambienceOn && !muted ? "開" : "關"}
                </span>
              </button>
              <button
                type="button"
                onClick={handleToggleProps}
                className="cursor-pointer rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-bark transition hover:bg-amber-glow/25"
              >
                {showProps ? "預覽空樹洞" : "恢復擺設圖層"}
              </button>
              <hr className="my-0.5 border-bark/15" />
              <button
                type="button"
                onClick={() => {
                  setShowSettings(false);
                  setScreen("title");
                }}
                className="cursor-pointer rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-bark transition hover:bg-amber-glow/25"
              >
                回到標題畫面
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-toadstool transition hover:bg-toadstool/10"
              >
                <ResetIcon className="size-3.5" />
                重新開始
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Non-overlapping two-column full-height layout: Left stage + Right hanging scroll */}
      <main className="relative z-10 mx-auto flex size-full max-w-[2560px] items-center justify-center px-2 pt-11 pb-1 xl:px-4">
        {/* Left/Center primary 4:3 tree-hollow stage + bottom story scroll */}
        <div className="relative flex h-full min-w-0 flex-1 items-center justify-center">
          <div
            style={{ containerType: "size" }}
            className="relative flex size-full items-center justify-center"
          >
            {areaReveal && (
              <AreaRevealOverlay
                reveal={areaReveal}
                onDone={() => setAreaReveal(null)}
              />
            )}
            <SceneStage
              activeScene={activeScene}
              foundItemIds={foundItemIds}
              atmosphere={atmosphere}
              hintItem={hintItem}
              burst={burst}
              showMarkers={showMarkers}
              showProps={showProps}
              magnifierOn={magnifierOn}
              elfCheering={elfCheering}
              elfEvil={
                activeScene === "hollow" &&
                (speech?.tone === "dark" || showDarkModal)
              }
              mouseBone={Boolean(speech?.mouseBone)}
              isBloodMoon={
                atmosphere.timeOfDay === "night" &&
                (speech?.tone === "dark" || showDarkModal)
              }
              doorOpen={atmosphere.timeOfDay === "day" && doorOpen}
              doorKnocking={
                atmosphere.timeOfDay === "night" && doorKnocking
              }
              doorMonsterOpen={
                atmosphere.timeOfDay === "night" && doorMonsterOpen
              }
              caveShattered={caveShattered}
              crossroadsLeftBlocked={!canyonUnlocked}
              graveSoulRevealed={graveSoulRevealed}
              maroAwakened={maroAwakened}
              maroTrialCleared={maroTrialCleared}
              fishingMode={fishingMode}
              hasGraveHint={hasGraveHint}
              hasRainbowFish={caughtFishingIds.has("special-rainbow-fish")}
              maroFedFish={maroFedFish}
              hasSnowKey={hasSnowKey}
              caughtFishingCount={caughtFishingIds.size}
              normalWorms={normalWorms}
              goldenWorms={goldenWorms}
              selectedBait={selectedBait}
              layerPulse={layerPulse}
              onCloseMagnifier={() => setMagnifierOn(false)}
              onFindItem={handleFindItem}
              onInspectFoundItem={handleInspectFoundItem}
              onTriggerEgg={handleTriggerEgg}
              onTriggerForestHotspot={handleTriggerForestHotspot}
              onTriggerSceneHotspot={handleTriggerSceneHotspot}
              onNavigateScene={handleNavigateScene}
              onEnterForest={handleEnterForest}
              onReturnHollow={handleReturnHollow}
              onToggleFishing={setFishingMode}
              onSelectBait={setSelectedBait}
              onConsumeBait={handleConsumeBait}
              onCatchFishingItem={(item: FishingLootItem) => {
                setCaughtFishingIds((prev) => {
                  const next = new Set(prev);
                  next.add(item.id);
                  return next;
                });
                if (item.rarity === "special-key") {
                  setHasSnowKey(true);
                }
                const isSpecial =
                  item.rarity === "special-fish" || item.rarity === "special-key";
                showScrollSpeech({
                  x: 50,
                  y: 62,
                  title: isSpecial ? `★ 特殊釣獲 · ${item.name}` : `冬湖釣獲 · ${item.name}`,
                  text: item.dialogue,
                  tone: isSpecial ? "find" : "egg",
                });
              }}
              onInteractGraveSoul={() => {
                if (maroTrialCleared) {
                  audioEngine.playHintPing();
                  showScrollSpeech({
                    x: 50,
                    y: 55,
                    title: "馬羅的靈魂（已覺醒）",
                    text: "「我已經記起一切了……去雪人峽谷盡頭的山洞吧，我會陪你一起面對哥哥。」",
                    tone: "egg",
                    mood: "hope",
                  });
                  return;
                }
                if (maroAwakened) {
                  setShowMaroBattle(true);
                  return;
                }
                if (!maroFedFish) {
                  if (caughtFishingIds.has("special-rainbow-fish")) {
                    setMaroFedFish(true);
                    setHasGraveHint(true);
                    audioEngine.playFindChime(3);
                    triggerBurst(50, 55, "heart");
                    showScrollSpeech({
                      x: 50,
                      y: 55,
                      title: "無名靈魂",
                      text: "你將那條「特殊的魚」遞給無名靈魂，他的靈光變得溫暖了許多——「……謝謝你，好好吃……我稍微想起了一點事！還有一把很重要的「冰晶雪花鑰匙」掉在了『冬湖』的冰面底下……你能再幫我釣回來嗎？」",
                      tone: "egg",
                      mood: "warm",
                    });
                    return;
                  }
                  setHasGraveHint(true);
                  audioEngine.playEggSound("lullaby");
                  triggerBurst(50, 55, "egg");
                  showScrollSpeech({
                    x: 50,
                    y: 55,
                    title: "無名靈魂",
                    text: "「……好餓……好冷……我連自己的名字都記不起來了……好想吃在『冬湖』深處才釣得到的一種「特殊的魚」……」（現在可以回門外雪林或三岔路挖蚯蚓當魚餌了！）",
                    tone: "egg",
                    mood: "sorrow",
                  });
                  return;
                }
                if (hasSnowKey) {
                  setMaroAwakened(true);
                  audioEngine.playFindChime(4);
                  triggerBurst(50, 55, "heart");
                  showScrollSpeech({
                    x: 50,
                    y: 55,
                    title: "馬羅的覺醒",
                    text: "「冰晶雪花鑰匙」化作微光融入無名靈魂體內——「……我想起來了！我是『馬羅』……哥哥為了救我，把大家困在了冬天裡……」現在你可以再次點擊馬羅進行共鳴，挑戰彩蛋 Boss 戰！",
                    tone: "egg",
                    mood: "hope",
                  });
                  return;
                }
                setHasGraveHint(true);
                audioEngine.playEggSound("lullaby");
                triggerBurst(50, 55, "egg");
                showScrollSpeech({
                  x: 50,
                  y: 55,
                  title: "無名靈魂",
                  text: "「……吃飽後想起來一些片段了……還有一把很重要的「冰晶雪花鑰匙」掉在了『冬湖』的冰面底下……你能幫我釣回來嗎？」",
                  tone: "egg",
                  mood: "sorrow",
                });
              }}
              onTriggerDynamicEgg={handleTriggerDynamicEgg}
              onMissClick={handleMissClick}
            />
          </div>

          {/* Floating bottom-center story scroll anchored inside the stage column */}
          <div className="pointer-events-none absolute inset-x-0 bottom-2 z-30 flex justify-center px-2 sm:px-4">
            <div className="w-[min(95%,1060px)]">
              <StoryScroll
                activeScene={activeScene}
                speech={speech}
                progressLabel={hudProgress.hudText}
                collapsed={scrollCollapsed}
                onToggleCollapse={() => setScrollCollapsed((prev) => !prev)}
              />
            </div>
          </div>
        </div>

        {/* Right dedicated hanging scroll column (container-type: size locks 3:4 aspect ratio) */}
        {showChecklist && (
          <div
            style={{ containerType: "size" }}
            className="relative z-[35] hidden h-full shrink-0 items-center justify-center py-1 lg:-ml-3 lg:flex lg:w-[420px] xl:-ml-4 xl:w-[min(32vw,560px)] 2xl:w-[min(32vw,650px)]"
          >
            <ChecklistPanel
              activeTab={scrollTab}
              sceneJournal={sceneJournal}
              foundItemIds={foundItemIds}
              discoveredEggIds={discoveredEggIds}
              discoveredSecretIds={discoveredSecretIds}
              unlockedClueIds={unlockedClueIds}
              selectedItemId={selectedItemId}
              heldItemId={heldItemId}
              gameMode={gameMode}
              targetItemId={targetItemId}
              volume={volume}
              muted={muted}
              onChangeTab={setScrollTab}
              onSelectItem={(item) => setSelectedItemId(item.id)}
              onToggleHoldItem={handleToggleHoldItem}
              onRequestHintForItem={triggerHintForItem}
              onNavigateScene={handleNavigateScene}
              onReturnHollow={handleReturnHollow}
              onToggleFishing={setFishingMode}
              onShowJournalNote={handleShowJournalNote}
              onOpenBossBattle={() => setShowBossBattle(true)}
              onTriggerTrueEnding={() => {
                handleNavigateScene("cave", true, true);
                setShowBossBattle(true);
              }}
              onTestMaroBattle={() => setShowMaroBattle(true)}
              onTestMash2DBattle={() => {
                handleNavigateScene("cave", true, true);
                setCaveShattered(true);
                setShowMash2DFinalBattle(true);
              }}
              onTestKaiBattle={() => {
                const villageRoute = EXPEDITION_ROUTES.find(
                  (r) => r.id === "forest-crossroads",
                );
                if (!villageRoute) return;
                setVisitedVillage(true);
                setTownQuestState((prev) => ({
                  ...prev,
                  talkedBaron: true,
                  gateRaidCleared: true,
                  tailKaiWitnessed: true,
                  talkedMarketWitness: true,
                  talkedSquareWitness: true,
                  talkedSimon: true,
                }));
                setActiveExpedition({
                  route: villageRoute,
                  entrySide: "a",
                  initialMapIndexOverride: 4,
                  initialSpawnXOverride: 1050,
                  autoStartKaiBoss: true,
                });
              }}
              onTestGoldenWormBattle={() => {
                const wormRoute = EXPEDITION_ROUTES.find((r) =>
                  r.maps.some((m) =>
                    m.enemies.some((e) => e.kind === "goldenWorm"),
                  ),
                );
                if (!wormRoute) return;
                const wormMapIdx = wormRoute.maps.findIndex((m) =>
                  m.enemies.some((e) => e.kind === "goldenWorm"),
                );
                setActiveExpedition({
                  route: wormRoute,
                  entrySide: "a",
                  initialMapIndexOverride: wormMapIdx >= 0 ? wormMapIdx : 1,
                  initialSpawnXOverride: 240,
                  forceGoldenBossOverride: true,
                });
              }}
              onTestTrainingGround={() => setShowTrainingGround(true)}
              onChangeVolume={handleChangeVolume}
            />
          </div>
        )}
      </main>

      {/* Mobile / tablet slide-over drawer for ChecklistPanel (<1024px) */}
      {mobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="樹洞尋寶筆記本"
          className="fixed inset-0 z-50 flex justify-end bg-bark/40 backdrop-blur-xs lg:hidden"
        >
          <div className="flex h-full w-[min(92vw,390px)] flex-col border-l border-bark/25 bg-[#f7efd9] p-4 shadow-2xl">
            <div className="mb-2 flex items-center justify-between border-b border-bark/15 pb-2">
              <span className="font-(--font-serif-story) text-base font-bold text-bark">
                {activeScene === "hollow"
                  ? "樹洞筆記本"
                  : `${SCENE_LABELS[activeScene]}手札`}
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="關閉筆記本"
                className="cursor-pointer rounded-lg border border-bark/20 bg-white/70 p-1 text-bark transition hover:bg-white"
              >
                <CloseIcon className="size-4" />
              </button>
            </div>
            <ChecklistPanel
              compactDrawer
              activeTab={scrollTab}
              sceneJournal={sceneJournal}
              foundItemIds={foundItemIds}
              discoveredEggIds={discoveredEggIds}
              discoveredSecretIds={discoveredSecretIds}
              unlockedClueIds={unlockedClueIds}
              selectedItemId={selectedItemId}
              heldItemId={heldItemId}
              gameMode={gameMode}
              targetItemId={targetItemId}
              volume={volume}
              muted={muted}
              onChangeTab={setScrollTab}
              onSelectItem={(item) => setSelectedItemId(item.id)}
              onToggleHoldItem={handleToggleHoldItem}
              onRequestHintForItem={(item) => {
                triggerHintForItem(item);
                setMobileDrawerOpen(false);
              }}
              onNavigateScene={(scene) => {
                setMobileDrawerOpen(false);
                handleNavigateScene(scene);
              }}
              onReturnHollow={() => {
                setMobileDrawerOpen(false);
                handleReturnHollow();
              }}
              onToggleFishing={(active) => {
                setMobileDrawerOpen(false);
                setFishingMode(active);
              }}
              onShowJournalNote={(title, text, tone) => {
                setMobileDrawerOpen(false);
                handleShowJournalNote(title, text, tone);
              }}
              onOpenBossBattle={() => {
                setMobileDrawerOpen(false);
                setShowBossBattle(true);
              }}
              onTriggerTrueEnding={() => {
                setMobileDrawerOpen(false);
                handleNavigateScene("cave", true, true);
                setShowBossBattle(true);
              }}
              onTestMaroBattle={() => {
                setMobileDrawerOpen(false);
                setShowMaroBattle(true);
              }}
              onTestMash2DBattle={() => {
                setMobileDrawerOpen(false);
                handleNavigateScene("cave", true, true);
                setCaveShattered(true);
                setShowMash2DFinalBattle(true);
              }}
              onTestKaiBattle={() => {
                setMobileDrawerOpen(false);
                const villageRoute = EXPEDITION_ROUTES.find(
                  (r) => r.id === "forest-crossroads",
                );
                if (!villageRoute) return;
                setVisitedVillage(true);
                setTownQuestState((prev) => ({
                  ...prev,
                  talkedBaron: true,
                  gateRaidCleared: true,
                  tailKaiWitnessed: true,
                  talkedMarketWitness: true,
                  talkedSquareWitness: true,
                  talkedSimon: true,
                }));
                setActiveExpedition({
                  route: villageRoute,
                  entrySide: "a",
                  initialMapIndexOverride: 4,
                  initialSpawnXOverride: 1050,
                  autoStartKaiBoss: true,
                });
              }}
              onTestGoldenWormBattle={() => {
                const wormRoute = EXPEDITION_ROUTES.find((r) =>
                  r.maps.some((m) =>
                    m.enemies.some((e) => e.kind === "goldenWorm"),
                  ),
                );
                if (!wormRoute) return;
                const wormMapIdx = wormRoute.maps.findIndex((m) =>
                  m.enemies.some((e) => e.kind === "goldenWorm"),
                );
                setActiveExpedition({
                  route: wormRoute,
                  entrySide: "a",
                  initialMapIndexOverride: wormMapIdx >= 0 ? wormMapIdx : 1,
                  initialSpawnXOverride: 240,
                  forceGoldenBossOverride: true,
                });
              }}
              onTestTrainingGround={() => setShowTrainingGround(true)}
              onChangeVolume={handleChangeVolume}
            />
          </div>
        </div>
      )}

      {/* Door-Closing Struggle Event */}
      {showDoorStruggle && (
        <DoorStruggleOverlay
          initialProgress={doorReinforced ? 48 : 35}
          onClosed={() => {
            setShowDoorStruggle(false);
            setDoorMonsterOpen(false);
            setDoorKnocking(false);
            setDoorReinforced(false);
            unlockTruthClue("shadow-identity");
            showScrollSpeech({
              x: 35.5,
              y: 43,
              title: "成功關上木門",
              text: "你用力把木門關上並扣緊門栓，外頭的黑影不甘心地抓撓幾下後消失在夜雪中……等等，他剛才好像在喊『快出來』？",
              tone: "dark",
            });
          }}
          onFailed={() => {
            setShowDoorStruggle(false);
            setDoorReinforced(false);
            setShowChaseGame(true);
          }}
        />
      )}

      {/* 2D Night Forest Chase Minigame */}
      {showChaseGame && (
        <ChaseMinigame
          playerGender={playerGender}
          onEscaped={() => {
            setShowChaseGame(false);
            setDoorMonsterOpen(false);
            setDoorKnocking(false);
            unlockTruthClue("shadow-identity");
            showScrollSpeech({
              x: 35.5,
              y: 43,
              title: "平安逃回樹洞",
              text: "喘著氣把木門反鎖了……但剛才在雪林裡追著你的黑影，為什麼一直伸手想拉住你的衣角？",
              tone: "dark",
            });
          }}
          onGiveUp={() => {
            setShowChaseGame(false);
            setDoorMonsterOpen(false);
            setDoorKnocking(false);
            setCorpsesEndingReason(
              "你在黑夜雪林裡放棄了奔跑，被過去的玩家們拖進了寒冷的深處……",
            );
          }}
        />
      )}

      {/* 30-click dark fairytale interruption modal */}
      {showDarkModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dark-modal-title"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0d0303]/90 p-6 backdrop-blur-sm"
        >
          <div className="relative flex w-full max-w-2xl flex-col items-center rounded-2xl border border-[#7a1212]/60 bg-gradient-to-b from-[#1a0909] to-[#0f0404] px-6 py-8 text-center shadow-[0_0_70px_rgba(140,15,15,0.45)] sm:px-8 sm:py-10">
            <img
              src={SCENE_ASSETS.elfRotten}
              alt="腐爛的馬許"
              draggable={false}
              className="mb-4 h-52 w-auto object-contain drop-shadow-[0_0_28px_rgba(160,18,18,0.55)] sm:h-64"
            />
            <div className="relative">
              <h2
                id="dark-modal-title"
                className="blood-text font-(--font-serif-story) text-3xl font-black tracking-wider sm:text-4xl lg:text-5xl"
              >
                人類，你不會覺得你走得了吧？
              </h2>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-visible"
              >
                <span
                  style={{ left: "12%", width: "6px", height: "14px", animationDelay: "0s" }}
                  className="blood-drip"
                />
                <span
                  style={{ left: "34%", width: "7px", height: "16px", animationDelay: "0.7s" }}
                  className="blood-drip"
                />
                <span
                  style={{ left: "58%", width: "6px", height: "14px", animationDelay: "1.4s" }}
                  className="blood-drip"
                />
                <span
                  style={{ left: "82%", width: "7px", height: "16px", animationDelay: "2.1s" }}
                  className="blood-drip"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowDarkModal(false)}
              className="mt-12 cursor-pointer rounded-lg border border-[#8c1212]/50 bg-[#290b0b]/80 px-5 py-2 font-(--font-serif-story) text-xs font-semibold tracking-widest text-[#d4a3a3] transition hover:border-[#b31919] hover:bg-[#3d0e0e] hover:text-[#f2d0d0]"
            >
              ……繼續留在樹洞裡
            </button>
          </div>
        </div>
      )}

      {/* Victory storybook modal */}
      {showVictoryModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="victory-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-bark/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border-2 border-amber-warm/40 bg-parchment p-6 text-center shadow-2xl">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-amber-glow/30 text-amber-warm">
              <SparkleIcon className="size-6" />
            </div>
            <h2
              id="victory-title"
              className="mt-3 font-(--font-serif-story) text-2xl font-bold text-bark"
            >
              過冬清單全部收齊！
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-bark-soft">
              馬許端起熱可可向你道謝，熟睡的小老鼠也安心地翻了個身。樹洞已經準備好迎接溫暖的雪夜了！
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-bark/10 bg-white/60 p-3 text-center">
              <div>
                <div className="text-[11px] text-bark-soft">完成時間</div>
                <div className="mt-0.5 font-mono text-base font-bold text-bark">
                  {formatTime(elapsedSeconds)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-bark-soft">使用提示</div>
                <div className="mt-0.5 font-mono text-base font-bold text-bark">
                  {hintsUsed} 次
                </div>
              </div>
              <div>
                <div className="text-[11px] text-bark-soft">發現彩蛋</div>
                <div className="mt-0.5 font-mono text-base font-bold text-amber-warm">
                  {discoveredEggIds.size + discoveredSecretIds.size}/
                  {EASTER_EGGS.length + SECRET_EGGS.length}
                </div>
              </div>
            </div>

            {/* Earned Storybook Badges */}
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {hintsUsed === 0 && (
                <span className="rounded-full border border-pine/30 bg-pine/12 px-2.5 py-0.5 text-[11px] font-semibold text-pine">
                  ★ 零提示神探
                </span>
              )}
              {elapsedSeconds <= 60 && (
                <span className="rounded-full border border-amber-warm/40 bg-amber-glow/25 px-2.5 py-0.5 text-[11px] font-semibold text-bark">
                  ⚡ 閃電尋寶手
                </span>
              )}
              {discoveredEggIds.size === EASTER_EGGS.length &&
                discoveredSecretIds.size === SECRET_EGGS.length && (
                  <span className="rounded-full border border-toadstool/35 bg-toadstool/12 px-2.5 py-0.5 text-[11px] font-semibold text-toadstool">
                    ✨ 彩蛋全收藏家
                  </span>
                )}
              {gameMode === "targeted" && (
                <span className="rounded-full border border-bark/25 bg-white/75 px-2.5 py-0.5 text-[11px] font-semibold text-bark">
                  🎯 點名達人
                </span>
              )}
            </div>

            {bestSeconds !== null && (
              <p className="mt-2.5 text-xs text-pine">
                歷史最快紀錄：{formatTime(bestSeconds)}
              </p>
            )}

            <p className="mt-2 text-xs text-toadstool/85">
              {unlockedClueIds.size >= TRUTH_CLUES.length
                ? "你已集齊所有異樣線索，可以選擇揭穿樹洞的真相。"
                : `異樣筆記進度：${unlockedClueIds.size}/${TRUTH_CLUES.length}（試著手持道具與場景互動）`}
            </p>

            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              {unlockedClueIds.size >= TRUTH_CLUES.length && (
                <button
                  type="button"
                  onClick={() => {
                    setShowVictoryModal(false);
                    handleNavigateScene("cave", true, true);
                    setShowBossBattle(true);
                  }}
                  className="cursor-pointer rounded-xl bg-toadstool px-4 py-2 text-sm font-bold text-parchment shadow transition hover:bg-toadstool/90"
                >
                  揭穿真相・進入法陣山洞
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowVictoryModal(false)}
                className="cursor-pointer rounded-xl border border-bark/20 bg-white/75 px-4 py-2 text-sm font-semibold text-bark transition hover:bg-white"
              >
                繼續逛樹洞
              </button>
              <button
                type="button"
                onClick={() => resetWithLoopMemory("cage")}
                className="cursor-pointer rounded-xl bg-pine px-4 py-2 text-sm font-semibold text-parchment shadow-xs transition hover:bg-pine/90"
              >
                留在樹洞過冬（重開）
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sewn Storybook Last Pages Modal */}
      {showSewnBookModal && (
        <SewnBookModal onClose={() => setShowSewnBookModal(false)} />
      )}

      {/* Canyon Guardian: The Unreached (3 Stages) */}
      {showUnreachedGuardian && (
        <UnreachedGuardianModal
          playerGender={playerGender}
          onPass={() => {
            setUnreachedCleared(true);
            setShowUnreachedGuardian(false);
            if (!caveKlotskiSolved) {
              if (!caveGateIntroSeen) {
                setShowCaveGateCutscene(true);
              } else {
                setShowCaveKlotski(true);
              }
            } else {
              handleNavigateScene("cave");
            }
          }}
          onRetreat={() => setShowUnreachedGuardian(false)}
        />
      )}

      {/* Cave Entrance Sealed Gate Cutscene */}
      {showCaveGateCutscene && (
        <CaveGateCutscene
          playerGender={playerGender}
          onStartPuzzle={() => {
            setCaveGateIntroSeen(true);
            setShowCaveGateCutscene(false);
            setShowCaveKlotski(true);
          }}
          onRetreat={() => setShowCaveGateCutscene(false)}
        />
      )}

      {/* Cave Entrance Klotski Stone Seal Puzzle */}
      {showCaveKlotski && (
        <CaveKlotskiModal
          onSolved={() => {
            setCaveKlotskiSolved(true);
            setShowCaveKlotski(false);
            handleNavigateScene("cave", true);
          }}
          onClose={() => setShowCaveKlotski(false)}
        />
      )}

      {/* Final Boss Battle inside Ritual Cave (Mash Route) */}
      {showBossBattle && (
        <BossBattleModal
          loopCount={loopMemory.loopCount}
          playerGender={playerGender}
          canMaroRevive={
            loopMemory.clearedMaroBoss || maroTrialCleared || maroAwakened
          }
          onVictory={() => {
            setShowBossBattle(false);
            setCaveShattered(true);
            setShowMash2DFinalBattle(true);
          }}
          onDefeat={(reasonText) => {
            setShowBossBattle(false);
            setCorpsesEndingReason(reasonText);
          }}
        />
      )}

      {showTrainingGround && (
        <TrainingGroundModal
          playerGender={playerGender}
          onClose={() => setShowTrainingGround(false)}
        />
      )}

      {/* 2D Berserk Remnant Final Battle ("終焉殘軀・馬許") */}
      {showMash2DFinalBattle && (
        <MashRemnant2DBattleModal
          loopCount={loopMemory.loopCount}
          playerGender={playerGender}
          canMaroRevive={
            loopMemory.clearedMaroBoss || maroTrialCleared || maroAwakened
          }
          onVictory={() => {
            setShowMash2DFinalBattle(false);
            setShowMashEndCutscene(true);
          }}
          onDefeat={(reasonText) => {
            setShowMash2DFinalBattle(false);
            setCorpsesEndingReason(reasonText);
          }}
          onEscape={() => {
            setShowMash2DFinalBattle(false);
          }}
        />
      )}

      {/* Maro Route: Soul Resonance & Memory Chain Purification */}
      {showMaroBattle && (
        <MaroBattleModal
          loopCount={loopMemory.loopCount}
          initialStage={maroCheckpointStage}
          onStageChange={setMaroCheckpointStage}
          onVictory={() => {
            setLoopMemory((prev) => markMaroBossCleared(prev));
            setMaroTrialCleared(true);
            setMaroCheckpointStage(1);
            setShowMaroBattle(false);
            setShowMaroMemory(true);
          }}
          onRetreat={() => setShowMaroBattle(false)}
          onDefeat={() => setShowMaroBattle(false)}
        />
      )}

      {/* Maro Death Memories (8 Scenes -> Awaken Maro Spirit) */}
      {showMaroMemory && (
        <MaroMemoryCutscene
          onComplete={() => {
            setShowMaroMemory(false);
            setMaroAwakened(true);
            setActiveScene("grave");
            setVisitedScenes((prev) => {
              if (prev.has("grave")) return prev;
              const next = new Set(prev);
              next.add("grave");
              return next;
            });
            showScrollSpeech({
              x: 50,
              y: 50,
              title: "馬羅的靈魂已覺醒",
              text: "「哥哥……我全都想起來了。去雪人峽谷盡頭的山洞吧，我會陪你一起面對馬許！」",
              tone: "egg",
              mood: "hope",
            });
          }}
        />
      )}

      {/* Post-Boss 9-Slide Farewell & Barrier Escape Cutscene */}
      {showMashEndCutscene && (
        <MashEndCutscene
          playerGender={playerGender}
          onComplete={() => {
            setShowMashEndCutscene(false);
            setShowPostBossChoice(true);
          }}
        />
      )}

      {/* Post-Boss Ending Choice (Pocket Watch Choice after defeating Mash) */}
      {showPostBossChoice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="永冬祭壇・最終抉擇"
          className="fixed inset-0 z-[71] flex items-center justify-center bg-[#060910]/92 p-4 backdrop-blur-sm"
        >
          <div className="animate-fade-in-story relative flex w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-amber-glow/40 bg-[#101520] text-parchment shadow-[0_28px_90px_rgba(0,0,0,0.85)]">
            <div className="relative aspect-[16/9] w-full overflow-hidden">
              <img
                src={SCENE_ASSETS.caveShattered}
                alt="永冬法陣碎裂的山洞"
                draggable={false}
                className="h-full w-full object-cover"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,rgba(16,21,32,0.95)_0%,transparent_55%)]"
              />
            </div>

            <div className="px-6 pb-6 pt-3 text-center sm:px-8 sm:pb-7">
              <span className="inline-block rounded-full border border-amber-glow/45 bg-amber-glow/15 px-3 py-0.5 text-[11px] font-bold tracking-wider text-amber-glow">
                永冬法陣已碎裂・最終抉擇
              </span>
              <h2 className="mt-2 font-(--font-serif-story) text-xl font-bold text-parchment sm:text-2xl">
                冰晶懷錶靜靜停在碎石之間……
              </h2>
              <p className="mt-2 font-(--font-serif-story) text-xs leading-relaxed text-parchment/80 sm:text-sm">
                馬許的執念已然崩解，但只要再次轉動這枚因果懷錶，時間便能再次被凍結。你要怎麼做？
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playDoorMonsterOpen();
                    setShowPostBossChoice(false);
                    setShowDarkEnding(true);
                  }}
                  className="cursor-pointer rounded-xl border border-[#7dd3fc]/35 bg-[#1e293b] px-4 py-2.5 text-xs font-bold text-[#bae6fd] transition hover:bg-[#334155] sm:text-sm"
                >
                  拾起冰晶懷錶（延續輪迴）
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playCompleteFanfare();
                    setShowPostBossChoice(false);
                    setShowFinalQuoteInterlude(true);
                  }}
                  className="cursor-pointer rounded-xl bg-gradient-to-r from-[#f5c065] to-[#ffe19c] px-5 py-2.5 text-xs font-bold text-bark shadow-[0_0_24px_rgba(245,192,101,0.45)] transition hover:brightness-105 sm:text-sm"
                >
                  讓懷錶停下・走向下一個四季 →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-Black Epilogue Quote Interlude with Fireflies before Final Ending */}
      {showFinalQuoteInterlude && (
        <FinalQuoteInterludeModal
          onContinue={() => {
            audioEngine.playWoodTap();
            setShowFinalQuoteInterlude(false);
            if (loopMemory.clearedMaroBoss) {
              setShowMaroEnding(true);
            } else {
              setShowGoodEnding(true);
            }
          }}
        />
      )}

      {/* Good Ending: Smiling Farewell & Winter Ends */}
      {showGoodEnding && (
        <GoodEndingModal
          loopCount={loopMemory.loopCount}
          elapsedSeconds={elapsedSeconds}
          onRestart={() => resetWithLoopMemory("good")}
        />
      )}

      {/* Maro True Ending: Spring Sunlight */}
      {showMaroEnding && (
        <MaroEndingModal
          playerGender={playerGender}
          loopCount={loopMemory.loopCount}
          elapsedSeconds={elapsedSeconds}
          onRestart={() => resetWithLoopMemory("good")}
        />
      )}

      {/* Dark Ending: Inherit the Pocket Watch */}
      {showDarkEnding && (
        <DarkEndingModal
          playerGender={playerGender}
          loopCount={loopMemory.loopCount}
          onRestart={() => resetWithLoopMemory("cage")}
        />
      )}

      {/* Bad Ending: Countless Failed Loop Corpses */}
      {corpsesEndingReason && (
        <CorpsesEndingModal
          playerGender={playerGender}
          loopCount={loopMemory.loopCount}
          reasonText={corpsesEndingReason}
          onNextLoop={() => resetWithLoopMemory("corpses")}
        />
      )}

      {/* Independent 2D Side-Scrolling Action Expedition (All Outdoor Scene Transitions) */}
      {activeExpedition && (
        <SideScrollExpeditionModal
          key={`${activeExpedition.route.id}-${activeExpedition.entrySide}`}
          route={activeExpedition.route}
          entrySide={activeExpedition.entrySide}
          playerGender={playerGender}
          timeOfDay={atmosphere.timeOfDay}
          unlockedWormDig={
            hasGraveHint || Boolean(activeExpedition.forceGoldenBossOverride)
          }
          normalWorms={normalWorms}
          goldenWorms={goldenWorms}
          canQuickSkip={visitedScenes.has(
            activeExpedition.entrySide === "a"
              ? activeExpedition.route.sceneB
              : activeExpedition.route.sceneA,
          )}
          forceGoldenBoss={
            goldenBossDryCountRef.current >= 3 ||
            Boolean(activeExpedition.forceGoldenBossOverride)
          }
          initialMapIndexOverride={activeExpedition.initialMapIndexOverride}
          initialSpawnXOverride={activeExpedition.initialSpawnXOverride}
          autoStartKaiBoss={activeExpedition.autoStartKaiBoss}
          hasVisitedVillage={visitedVillage || visitedScenes.has("crossroads")}
          townQuestState={townQuestState}
          onUpdateTownQuest={setTownQuestState}
          onEnterVillage={() => setVisitedVillage(true)}
          onGoldenBossResult={(encountered) => {
            goldenBossDryCountRef.current = encountered
              ? 0
              : goldenBossDryCountRef.current + 1;
          }}
          onCollectWorm={(kind) => {
            if (kind === "golden") {
              setGoldenWorms((prev) => prev + 1);
            } else {
              setNormalWorms((prev) => prev + 1);
            }
          }}
          onArriveScene={(targetScene) => {
            setActiveExpedition(null);
            if (targetScene !== activeScene) {
              handleNavigateScene(targetScene, true, true);
            }
          }}
        />
      )}

      {/* First-Visit Chapter Story Cutscene */}
      {activeStoryChapter && (
        <StoryCutsceneModal
          chapterId={activeStoryChapter}
          playerGender={playerGender}
          onComplete={() => setActiveStoryChapter(null)}
        />
      )}

      {/* World Map Modal */}
      {showWorldMap && (
        <WorldMapModal
          activeScene={activeScene}
          visitedScenes={visitedScenes}
          onNavigateScene={(scene) => handleNavigateScene(scene, false, true)}
          onClose={() => setShowWorldMap(false)}
        />
      )}

      {/* Floating volume control during full-screen battles, cutscenes & endings */}
      {(showDarkModal ||
        activeExpedition !== null ||
        activeStoryChapter !== null ||
        showBossBattle ||
        showMash2DFinalBattle ||
        showUnreachedGuardian ||
        showMaroBattle ||
        showMaroMemory ||
        showMashEndCutscene ||
        showPostBossChoice ||
        showFinalQuoteInterlude ||
        showGoodEnding ||
        showMaroEnding ||
        showDarkEnding ||
        Boolean(corpsesEndingReason)) && (
        <CompactVolumeBar
          muted={muted}
          bgmVolume={bgmVolume}
          onToggleMute={handleToggleMute}
          onChangeBgmVolume={handleChangeBgmVolume}
          className="fixed bottom-3 left-3 z-[85]"
        />
      )}
    </div>
  );
}
