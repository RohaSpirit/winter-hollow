import { SCENE_ASSETS } from "@/data/sceneData";

export type LuminaryColor =
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "cyan"
  | "blue"
  | "purple";

export const LUMINARY_ORDER: readonly LuminaryColor[] = [
  "red",
  "orange",
  "yellow",
  "green",
  "cyan",
  "blue",
  "purple",
];

export interface LuminaryMeta {
  color: LuminaryColor;
  name: string;
  shortName: string;
  element: string;
  hex: string;
  bgTint: string;
  borderTint: string;
  resonanceTitle: string;
  resonanceDesc: string;
  image: string;
}

export const LUMINARY_META: Record<LuminaryColor, LuminaryMeta> = {
  red: {
    color: "red",
    name: "赤・炎曜",
    shortName: "赤炎",
    element: "火焰",
    hex: "#ef4444",
    bgTint: "rgba(239, 68, 68, 0.20)",
    borderTint: "rgba(248, 113, 113, 0.72)",
    resonanceTitle: "赤炎破陣",
    resonanceDesc: "熄滅對手 1 枚未受保護的曜印（也可單張直接破冰）",
    image: SCENE_ASSETS.cardLuminaryRed,
  },
  orange: {
    color: "orange",
    name: "橙・岩曜",
    shortName: "橙岩",
    element: "大地",
    hex: "#f97316",
    bgTint: "rgba(249, 115, 22, 0.20)",
    borderTint: "rgba(251, 146, 60, 0.72)",
    resonanceTitle: "磐石護盾",
    resonanceDesc: "為己方 1 枚已點亮的曜印加上護盾，免疫熄滅、凍結與交換",
    image: SCENE_ASSETS.cardLuminaryOrange,
  },
  yellow: {
    color: "yellow",
    name: "黃・雷曜",
    shortName: "黃雷",
    element: "雷電",
    hex: "#eab308",
    bgTint: "rgba(234, 179, 8, 0.20)",
    borderTint: "rgba(250, 204, 21, 0.75)",
    resonanceTitle: "雷光封脈",
    resonanceDesc: "封鎖對手下回合發動共鳴技，並獲得 +1 融雪分（也可單張破冰）",
    image: SCENE_ASSETS.cardLuminaryYellow,
  },
  green: {
    color: "green",
    name: "綠・森曜",
    shortName: "綠森",
    element: "自然",
    hex: "#22c55e",
    bgTint: "rgba(34, 197, 94, 0.20)",
    borderTint: "rgba(74, 222, 128, 0.72)",
    resonanceTitle: "春芽滋生",
    resonanceDesc: "從共用牌庫額外抽取最多 2 張牌（手牌上限 5 張）",
    image: SCENE_ASSETS.cardLuminaryGreen,
  },
  cyan: {
    color: "cyan",
    name: "青・風曜",
    shortName: "青風",
    element: "疾風",
    hex: "#06b6d4",
    bgTint: "rgba(6, 182, 212, 0.20)",
    borderTint: "rgba(34, 211, 238, 0.72)",
    resonanceTitle: "疾風回溯",
    resonanceDesc: "獲得 +1 融雪分，並從棄牌堆取回 1 張尚未點亮的曜印（無則抽 1 張）",
    image: SCENE_ASSETS.cardLuminaryCyan,
  },
  blue: {
    color: "blue",
    name: "藍・霜曜",
    shortName: "藍霜",
    element: "冰霜",
    hex: "#3b82f6",
    bgTint: "rgba(59, 130, 246, 0.20)",
    borderTint: "rgba(96, 165, 250, 0.75)",
    resonanceTitle: "寒霜封鎖",
    resonanceDesc: "凍結對手 1 枚未受保護的曜印（須再出同色牌才可解凍計入七曜）",
    image: SCENE_ASSETS.cardLuminaryBlue,
  },
  purple: {
    color: "purple",
    name: "紫・虛空曜",
    shortName: "紫空",
    element: "虛空",
    hex: "#a855f7",
    bgTint: "rgba(168, 85, 247, 0.20)",
    borderTint: "rgba(192, 132, 252, 0.75)",
    resonanceTitle: "裂隙奪取",
    resonanceDesc: "從對手手牌隨機奪取 1 張牌（對手無手牌則改為 +2 融雪分）",
    image: SCENE_ASSETS.cardLuminaryPurple,
  },
};

export interface LuminaryCard {
  id: string;
  color: LuminaryColor;
}

export type MemoryCardId =
  | "daisy"
  | "cocoa"
  | "watch"
  | "dawn"
  | "lantern"
  | "mushroom"
  | "fish"
  | "boots";

export interface MemoryCard {
  id: MemoryCardId;
  title: string;
  loreTag: string;
  effectText: string;
  image: string;
}

export const MEMORY_CARDS: readonly MemoryCard[] = [
  {
    id: "daisy",
    title: "最後的迎春雛菊",
    loreTag: "馬羅的守護",
    effectText: "立刻點亮己方任意 1 個尚未點亮的曜環空位。",
    image: SCENE_ASSETS.cardMemDaisy,
  },
  {
    id: "cocoa",
    title: "雙倍棉花糖熱可可",
    loreTag: "馬許的款待",
    effectText: "立刻從牌庫補滿手牌（最多抽 2 張），但下回合無法發動共鳴。",
    image: SCENE_ASSETS.cardMemCocoa,
  },
  {
    id: "watch",
    title: "永冬懷錶的指針",
    loreTag: "因果律逆轉",
    effectText: "強制交換雙方各自 1 枚未受保護的曜印（使己方補齊缺色）。",
    image: SCENE_ASSETS.cardMemWatch,
  },
  {
    id: "dawn",
    title: "「黎明」的護手",
    loreTag: "凱的佩劍",
    effectText: "保護己方 1 枚曜印（加上護盾），並額外獲得 +2 融雪分。",
    image: SCENE_ASSETS.cardMemDawn,
  },
  {
    id: "lantern",
    title: "未至者的提燈",
    loreTag: "迷途者的微光",
    effectText: "從棄牌堆撿回 1 張尚未點亮的七曜卡加入手牌（無則抽 1 張）。",
    image: SCENE_ASSETS.questCandle,
  },
  {
    id: "mushroom",
    title: "樹洞壁上的白菌",
    loreTag: "時間鎖的養分",
    effectText: "凍結對手 1 枚未受保護的已點亮曜印。",
    image: SCENE_ASSETS.cardMemMushroom,
  },
  {
    id: "fish",
    title: "冬湖的幻冬魚",
    loreTag: "冰面下的奇蹟",
    effectText: "獲得 +3 融雪分，為追趕比分的強力翻盤記憶。",
    image: SCENE_ASSETS.cardMemFish,
  },
  {
    id: "boots",
    title: "戴耳罩女孩的紅靴",
    loreTag: "二十年前的雪",
    effectText: "獲得 +2 融雪分；若己方已點亮 ≥ 4 色，改為獲得 +4 分。",
    image: SCENE_ASSETS.cardMemBoots,
  },
];

export type TavernDifficulty = "standard" | "hard" | "master";

export interface TavernOpponent {
  id: TavernDifficulty;
  name: string;
  title: string;
  tableName: string;
  difficultyLabel: string;
  expectedWinRate: string;
  description: string;
  avatar: string;
  quoteStart: string;
  quoteWin: string;
  quoteLose: string;
}

export const TAVERN_OPPONENTS: readonly TavernOpponent[] = [
  {
    id: "standard",
    name: "看板娘・小鈴",
    title: "霜鐘酒館爐邊發牌娘",
    tableName: "一號暖爐桌",
    difficultyLabel: "標準",
    expectedWinRate: "約 60%",
    description: "酒館裡最受歡迎的發牌娘，會專注點亮七曜之環、較少刻意破壞你的節奏，最適合暖身對弈。",
    avatar: SCENE_ASSETS.tavernDealerBelle,
    quoteStart: "「歡迎來到霜鐘酒館！今天想來一杯熱蘋果酒，還是先陪我玩一局《曜雪弈》呢？」",
    quoteWin: "「哇啊，你點亮七曜的瞬間好漂亮！這局是我輸啦～下次可不會輕易讓你喔！」",
    quoteLose: "「嘿嘿，承讓囉！別忘了『橙岩護盾』能幫你擋住不少麻煩呢。」",
  },
  {
    id: "hard",
    name: "雪夜精靈・芙蕾雅",
    title: "偷溜進酒館的雪林精靈",
    tableName: "二號橡木桌",
    difficultyLabel: "進階",
    expectedWinRate: "約 45%",
    description: "古靈精怪的雪林精靈少女，特別喜歡搶破中央寒霜拿取記憶卡，也會調皮地用藍霜凍住你的曜印。",
    avatar: SCENE_ASSETS.tavernElfGirl,
    quoteStart: "「嘻嘻，別看我年紀小喔！這桌上的寒霜和記憶卡，我可不會讓給你！」",
    quoteWin: "「唔……居然被你看穿了我的小把戲！算你厲害，這局算你贏！」",
    quoteLose: "「略～你的顏色被我凍住啦！想贏我的話，要記得先把中央的冰塊搶走喔！」",
  },
  {
    id: "master",
    name: "孤影劍客",
    title: "角落深席的牌王",
    tableName: "角落深席",
    difficultyLabel: "極難",
    expectedWinRate: "約 30%–40%",
    description: "不作弊、不看底牌，卻能精準計算七曜進度與威脅阻斷的高手；唯有善用護盾、鎖招與破冰才能戰勝。",
    avatar: SCENE_ASSETS.opponentShadowSwordsman,
    quoteStart: "「……坐吧。七種光芒若不能合一，便只會散落在風雪裡。」",
    quoteWin: "「……竟然能在我的封鎖下湊齊七曜。你的『黎明』，確實比我更堅定。」",
    quoteLose: "「節奏被我鎖住了。下次記得留好黃雷或橙岩，別把破綻露在最後兩色。」",
  },
];

export interface RingSlotState {
  lit: boolean;
  shielded: boolean;
  frozen: boolean;
}

export interface PlayerSideState {
  hand: LuminaryCard[];
  ring: Record<LuminaryColor, RingSlotState>;
  bonusScore: number;
  frostBrokenCount: number;
  silencedResonance: boolean;
  cycleUsed: number;
}

export interface FrostCell {
  id: string;
  broken: boolean;
  brokenBy: "player" | "ai" | null;
  memory: MemoryCard;
}

export interface MatchState {
  deck: LuminaryCard[];
  discard: LuminaryCard[];
  frostCells: FrostCell[];
  player: PlayerSideState;
  ai: PlayerSideState;
  turn: "player" | "ai";
  turnNumber: number;
  difficulty: TavernDifficulty;
  winner: "player" | "ai" | "draw" | null;
  winReason: "sevenfold" | "score" | null;
  logs: string[];
  lastActionSummary: string;
  lastMemoryTriggered: {
    actor: "player" | "ai";
    memory: MemoryCard;
    detail: string;
  } | null;
  lastFx: {
    id: number;
    kind: "burn" | "frost" | "shield" | "dawn" | "thunder" | "void" | "light";
    target: "player" | "ai" | "center";
    color?: LuminaryColor;
  } | null;
  lastPlayedCard?: {
    id: number;
    actor: "player" | "ai";
    color: LuminaryColor;
    actionLabel: string;
  } | null;
}

export const MAX_HAND_SIZE = 5;
export const MAX_CYCLES_PER_MATCH = 3;

function shuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

function createEmptyRing(): Record<LuminaryColor, RingSlotState> {
  return {
    red: { lit: false, shielded: false, frozen: false },
    orange: { lit: false, shielded: false, frozen: false },
    yellow: { lit: false, shielded: false, frozen: false },
    green: { lit: false, shielded: false, frozen: false },
    cyan: { lit: false, shielded: false, frozen: false },
    blue: { lit: false, shielded: false, frozen: false },
    purple: { lit: false, shielded: false, frozen: false },
  };
}

function cloneSide(side: PlayerSideState): PlayerSideState {
  return {
    hand: [...side.hand],
    ring: {
      red: { ...side.ring.red },
      orange: { ...side.ring.orange },
      yellow: { ...side.ring.yellow },
      green: { ...side.ring.green },
      cyan: { ...side.ring.cyan },
      blue: { ...side.ring.blue },
      purple: { ...side.ring.purple },
    },
    bonusScore: side.bonusScore,
    frostBrokenCount: side.frostBrokenCount,
    silencedResonance: side.silencedResonance,
    cycleUsed: side.cycleUsed,
  };
}

export function getActiveLitCount(side: PlayerSideState): number {
  let count = 0;
  for (const color of LUMINARY_ORDER) {
    const slot = side.ring[color];
    if (slot.lit && !slot.frozen) count += 1;
  }
  return count;
}

export function getTotalScore(side: PlayerSideState): number {
  return (
    getActiveLitCount(side) * 2 +
    side.frostBrokenCount * 3 +
    side.bonusScore
  );
}

export function createInitialMatchState(
  difficulty: TavernDifficulty,
): MatchState {
  const rawDeck: LuminaryCard[] = [];
  let seq = 1;
  for (const color of LUMINARY_ORDER) {
    for (let copy = 0; copy < 4; copy += 1) {
      rawDeck.push({ id: `lum-${color}-${seq}`, color });
      seq += 1;
    }
  }
  const deck = shuffle(rawDeck);
  const playerHand = deck.splice(0, 4);
  const aiHand = deck.splice(0, 4);

  const firstActor: "player" | "ai" = difficulty === "master" ? "ai" : "player";
  const firstDraw = deck.shift();
  if (firstDraw) {
    if (firstActor === "player") playerHand.push(firstDraw);
    else aiHand.push(firstDraw);
  }

  const selectedMemories = shuffle(MEMORY_CARDS).slice(0, 3);
  const frostCells: FrostCell[] = selectedMemories.map((memory, idx) => ({
    id: `frost-${idx}`,
    broken: false,
    brokenBy: null,
    memory,
  }));

  return {
    deck,
    discard: [],
    frostCells,
    player: {
      hand: playerHand,
      ring: createEmptyRing(),
      bonusScore: 0,
      frostBrokenCount: 0,
      silencedResonance: false,
      cycleUsed: 0,
    },
    ai: {
      hand: aiHand,
      ring: createEmptyRing(),
      bonusScore: 0,
      frostBrokenCount: 0,
      silencedResonance: false,
      cycleUsed: 0,
    },
    turn: firstActor,
    turnNumber: 1,
    difficulty,
    winner: null,
    winReason: null,
    logs: [
      firstActor === "ai"
        ? "牌局開始！角落深席的孤影劍客率先出牌，請小心應對！"
        : "牌局開始！你的回合：請點亮七曜、發動共鳴，或融化中央寒霜。",
    ],
    lastActionSummary: "對局開始，請選擇手牌行動",
    lastMemoryTriggered: null,
    lastFx: null,
  };
}

function appendLog(logs: string[], entry: string): string[] {
  return [entry, ...logs].slice(0, 24);
}

function finalizeTurnOrDeckEnd(
  state: MatchState,
  justActed: "player" | "ai",
): MatchState {
  // Check Sevenfold Victory first
  if (getActiveLitCount(state.player) >= 7) {
    return {
      ...state,
      winner: "player",
      winReason: "sevenfold",
      lastFx: { id: Date.now(), kind: "dawn", target: "player" },
      logs: appendLog(
        state.logs,
        "✦ 七曜合一・純白破曉！你集齊了全部七色曜印，贏得勝利！",
      ),
    };
  }
  if (getActiveLitCount(state.ai) >= 7) {
    return {
      ...state,
      winner: "ai",
      winReason: "sevenfold",
      lastFx: { id: Date.now(), kind: "dawn", target: "ai" },
      logs: appendLog(
        state.logs,
        "✦ 對手集齊了七色曜印，觸發「七曜合一・純白破曉」！",
      ),
    };
  }

  // Advance turn to the other actor and draw 1 card
  const nextActor: "player" | "ai" = justActed === "player" ? "ai" : "player";
  const nextDeck = [...state.deck];
  const nextDiscard = [...state.discard];
  const nextPlayer = cloneSide(state.player);
  const nextAi = cloneSide(state.ai);

  // Clear just-acted actor's silence after their turn ends
  if (justActed === "player") {
    nextPlayer.silencedResonance = false;
  } else {
    nextAi.silencedResonance = false;
  }

  if (nextDeck.length === 0) {
    const pScore = getTotalScore(nextPlayer);
    const aScore = getTotalScore(nextAi);
    const winner: "player" | "ai" | "draw" =
      pScore > aScore ? "player" : aScore > pScore ? "ai" : "draw";
    return {
      ...state,
      player: nextPlayer,
      ai: nextAi,
      deck: nextDeck,
      discard: nextDiscard,
      winner,
      winReason: "score",
      logs: appendLog(
        state.logs,
        `牌庫已抽盡！最終融雪分：你 ${pScore} 分 vs 對手 ${aScore} 分。`,
      ),
    };
  }

  const targetSide = nextActor === "player" ? nextPlayer : nextAi;
  if (targetSide.hand.length < MAX_HAND_SIZE) {
    const drawn = nextDeck.shift();
    if (drawn) targetSide.hand.push(drawn);
  }

  return {
    ...state,
    deck: nextDeck,
    discard: nextDiscard,
    player: nextPlayer,
    ai: nextAi,
    turn: nextActor,
    turnNumber: nextActor === "player" ? state.turnNumber + 1 : state.turnNumber,
  };
}

function pickBestTargetToHurt(
  opponent: PlayerSideState,
  requireUnfrozen: boolean,
): LuminaryColor | null {
  const candidates = LUMINARY_ORDER.filter((c) => {
    const slot = opponent.ring[c];
    if (!slot.lit || slot.shielded) return false;
    if (requireUnfrozen && slot.frozen) return false;
    return true;
  });
  if (candidates.length === 0) return null;
  // Prefer attacking colors that opponent hasn't frozen yet, or red/blue/orange
  const priority: LuminaryColor[] = [
    "orange",
    "red",
    "blue",
    "purple",
    "yellow",
    "green",
    "cyan",
  ];
  for (const p of priority) {
    if (candidates.includes(p)) return p;
  }
  return candidates[0] ?? null;
}

function pickBestSlotToShield(self: PlayerSideState): LuminaryColor | null {
  const candidates = LUMINARY_ORDER.filter(
    (c) => self.ring[c].lit && !self.ring[c].frozen && !self.ring[c].shielded,
  );
  if (candidates.length === 0) return null;
  return candidates[0] ?? null;
}

export function canPlayResonance(
  state: MatchState,
  actor: "player" | "ai",
  color: LuminaryColor,
): boolean {
  const side = actor === "player" ? state.player : state.ai;
  const slot = side.ring[color];
  if (!slot.lit) return true; // Lighting new slot is always allowed
  if (slot.frozen) return true; // Thawing frozen slot is always allowed
  return !side.silencedResonance;
}

export function playLuminaryCard(
  state: MatchState,
  actor: "player" | "ai",
  cardId: string,
): MatchState {
  if (state.winner || state.turn !== actor) return state;
  const nextPlayer = cloneSide(state.player);
  const nextAi = cloneSide(state.ai);
  const self = actor === "player" ? nextPlayer : nextAi;
  const opp = actor === "player" ? nextAi : nextPlayer;

  const cardIdx = self.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) return state;
  const card = self.hand[cardIdx]!;
  const meta = LUMINARY_META[card.color];
  const slot = self.ring[card.color];

  if (slot.lit && !slot.frozen && self.silencedResonance) {
    return state;
  }

  self.hand.splice(cardIdx, 1);
  const nextDeck = [...state.deck];
  const nextDiscard = [...state.discard, card];
  const actorLabel = actor === "player" ? "你" : "對手";
  let summary = "";
  let fx: MatchState["lastFx"] = null;

  if (!slot.lit) {
    slot.lit = true;
    summary = `${actorLabel}點亮了「${meta.name}」！`;
    fx = {
      id: Date.now(),
      kind: "light",
      target: actor,
      color: card.color,
    };
  } else if (slot.frozen) {
    slot.frozen = false;
    summary = `${actorLabel}打出「${meta.name}」融化了該槽位的寒冰！`;
    fx = {
      id: Date.now(),
      kind: "light",
      target: actor,
      color: card.color,
    };
  } else {
    // Resonance!
    switch (card.color) {
      case "red": {
        const target = pickBestTargetToHurt(opp, false);
        if (target) {
          opp.ring[target] = { lit: false, shielded: false, frozen: false };
          summary = `${actorLabel}發動【赤炎破陣】，熄滅了對方的「${LUMINARY_META[target].shortName}」！`;
          fx = {
            id: Date.now(),
            kind: "burn",
            target: actor === "player" ? "ai" : "player",
            color: target,
          };
        } else {
          self.bonusScore += 1;
          summary = `${actorLabel}發動【赤炎破陣】（無可熄滅目標，改獲 +1 融雪分）。`;
          fx = { id: Date.now(), kind: "burn", target: "center" };
        }
        break;
      }
      case "orange": {
        const target = pickBestSlotToShield(self);
        if (target) {
          self.ring[target].shielded = true;
          summary = `${actorLabel}發動【磐石護盾】，保護了「${LUMINARY_META[target].shortName}」！`;
          fx = { id: Date.now(), kind: "shield", target: actor, color: target };
        } else {
          self.bonusScore += 1;
          summary = `${actorLabel}發動【磐石護盾】，獲得 +1 融雪分。`;
          fx = { id: Date.now(), kind: "shield", target: actor };
        }
        break;
      }
      case "yellow": {
        opp.silencedResonance = true;
        self.bonusScore += 1;
        summary = `${actorLabel}發動【雷光封脈】，封鎖對方下回合共鳴並獲得 +1 分！`;
        fx = {
          id: Date.now(),
          kind: "thunder",
          target: actor === "player" ? "ai" : "player",
        };
        break;
      }
      case "green": {
        let drawnCount = 0;
        for (let i = 0; i < 2; i += 1) {
          if (self.hand.length >= MAX_HAND_SIZE || nextDeck.length === 0) break;
          const d = nextDeck.shift();
          if (d) {
            self.hand.push(d);
            drawnCount += 1;
          }
        }
        summary = `${actorLabel}發動【春芽滋生】，抽了 ${drawnCount} 張牌！`;
        fx = { id: Date.now(), kind: "light", target: actor, color: "green" };
        break;
      }
      case "cyan": {
        self.bonusScore += 1;
        const wantedIdx = nextDiscard.findIndex(
          (d) => !self.ring[d.color].lit && d.id !== card.id,
        );
        if (wantedIdx !== -1 && self.hand.length < MAX_HAND_SIZE) {
          const [picked] = nextDiscard.splice(wantedIdx, 1);
          if (picked) {
            self.hand.push(picked);
            summary = `${actorLabel}發動【疾風回溯】，+1 分並取回未點亮的「${LUMINARY_META[picked.color].shortName}」！`;
          }
        } else if (nextDeck.length > 0 && self.hand.length < MAX_HAND_SIZE) {
          const d = nextDeck.shift();
          if (d) self.hand.push(d);
          summary = `${actorLabel}發動【疾風回溯】，+1 分並抽 1 張牌！`;
        } else {
          summary = `${actorLabel}發動【疾風回溯】，獲得 +1 融雪分！`;
        }
        fx = { id: Date.now(), kind: "light", target: actor, color: "cyan" };
        break;
      }
      case "blue": {
        const target = pickBestTargetToHurt(opp, true);
        if (target) {
          opp.ring[target].frozen = true;
          summary = `${actorLabel}發動【寒霜封鎖】，凍結了對方的「${LUMINARY_META[target].shortName}」！`;
          fx = {
            id: Date.now(),
            kind: "frost",
            target: actor === "player" ? "ai" : "player",
            color: target,
          };
        } else {
          self.bonusScore += 1;
          summary = `${actorLabel}發動【寒霜封鎖】（無可凍結目標，改獲 +1 分）。`;
          fx = { id: Date.now(), kind: "frost", target: "center" };
        }
        break;
      }
      case "purple": {
        if (opp.hand.length > 0 && self.hand.length < MAX_HAND_SIZE) {
          const stealIdx = Math.floor(Math.random() * opp.hand.length);
          const [stolen] = opp.hand.splice(stealIdx, 1);
          if (stolen) {
            self.hand.push(stolen);
            summary = `${actorLabel}發動【裂隙奪取】，從對方手中奪走 1 張牌！`;
          }
        } else {
          self.bonusScore += 2;
          summary = `${actorLabel}發動【裂隙奪取】，獲得 +2 融雪分！`;
        }
        fx = {
          id: Date.now(),
          kind: "void",
          target: actor === "player" ? "ai" : "player",
        };
        break;
      }
    }
  }

  return finalizeTurnOrDeckEnd(
    {
      ...state,
      deck: nextDeck,
      discard: nextDiscard,
      player: nextPlayer,
      ai: nextAi,
      lastActionSummary: summary,
      lastMemoryTriggered: null,
      lastFx: fx,
      lastPlayedCard: {
        id: Date.now(),
        actor,
        color: card.color,
        actionLabel: !slot.lit
          ? `點亮「${meta.shortName}」`
          : slot.frozen
            ? `解凍「${meta.shortName}」`
            : meta.resonanceTitle,
      },
      logs: appendLog(state.logs, summary),
    },
    actor,
  );
}

export function isValidFrostDiscard(cards: readonly LuminaryCard[]): boolean {
  if (cards.length === 1) {
    return cards[0]!.color === "red" || cards[0]!.color === "yellow";
  }
  return cards.length === 2;
}

export function breakFrostCell(
  state: MatchState,
  actor: "player" | "ai",
  frostIndex: number,
  discardCardIds: readonly string[],
): MatchState {
  if (state.winner || state.turn !== actor) return state;
  const cell = state.frostCells[frostIndex];
  if (!cell || cell.broken) return state;

  const nextPlayer = cloneSide(state.player);
  const nextAi = cloneSide(state.ai);
  const self = actor === "player" ? nextPlayer : nextAi;
  const opp = actor === "player" ? nextAi : nextPlayer;

  const selectedCards = discardCardIds
    .map((id) => self.hand.find((c) => c.id === id))
    .filter((c): c is LuminaryCard => Boolean(c));
  if (selectedCards.length !== discardCardIds.length) return state;
  if (!isValidFrostDiscard(selectedCards)) return state;

  const idSet = new Set(discardCardIds);
  self.hand = self.hand.filter((c) => !idSet.has(c.id));
  const nextDeck = [...state.deck];
  const nextDiscard = [...state.discard, ...selectedCards];

  self.frostBrokenCount += 1;
  const nextFrostCells = state.frostCells.map((fc, i) =>
    i === frostIndex ? { ...fc, broken: true, brokenBy: actor } : fc,
  );

  // Trigger Memory Card Effect
  const mem = cell.memory;
  let memDetail = "";
  switch (mem.id) {
    case "daisy": {
      const unlit = LUMINARY_ORDER.find((c) => !self.ring[c].lit);
      if (unlit) {
        self.ring[unlit].lit = true;
        memDetail = `點亮了「${LUMINARY_META[unlit].shortName}」！`;
      } else {
        self.bonusScore += 2;
        memDetail = "七色已滿，改獲 +2 融雪分！";
      }
      break;
    }
    case "cocoa": {
      let drawn = 0;
      for (let i = 0; i < 2; i += 1) {
        if (self.hand.length >= MAX_HAND_SIZE || nextDeck.length === 0) break;
        const d = nextDeck.shift();
        if (d) {
          self.hand.push(d);
          drawn += 1;
        }
      }
      self.silencedResonance = true;
      memDetail = `補抽 ${drawn} 張牌（下回合不可發動共鳴）。`;
      break;
    }
    case "watch": {
      const oppTarget = pickBestTargetToHurt(opp, true);
      const selfGive = LUMINARY_ORDER.find(
        (c) => self.ring[c].lit && !self.ring[c].shielded && c !== oppTarget,
      );
      if (oppTarget && !self.ring[oppTarget].lit && selfGive) {
        self.ring[oppTarget].lit = true;
        self.ring[selfGive].lit = false;
        opp.ring[oppTarget].lit = false;
        opp.ring[selfGive].lit = true;
        memDetail = `與對方交換了「${LUMINARY_META[oppTarget].shortName}」與「${LUMINARY_META[selfGive].shortName}」！`;
      } else if (oppTarget && !self.ring[oppTarget].lit) {
        opp.ring[oppTarget].lit = false;
        self.ring[oppTarget].lit = true;
        memDetail = `奪取了對方的「${LUMINARY_META[oppTarget].shortName}」！`;
      } else {
        self.bonusScore += 2;
        memDetail = "無可交換目標，改獲 +2 融雪分！";
      }
      break;
    }
    case "dawn": {
      const target = pickBestSlotToShield(self);
      if (target) self.ring[target].shielded = true;
      self.bonusScore += 2;
      memDetail = target
        ? `為「${LUMINARY_META[target].shortName}」加上護盾並獲 +2 分！`
        : "獲得 +2 融雪分！";
      break;
    }
    case "lantern": {
      const idx = nextDiscard.findIndex((d) => !self.ring[d.color].lit);
      if (idx !== -1 && self.hand.length < MAX_HAND_SIZE) {
        const [picked] = nextDiscard.splice(idx, 1);
        if (picked) {
          self.hand.push(picked);
          memDetail = `從棄牌堆撿回了「${LUMINARY_META[picked.color].shortName}」！`;
        }
      } else if (nextDeck.length > 0 && self.hand.length < MAX_HAND_SIZE) {
        const d = nextDeck.shift();
        if (d) self.hand.push(d);
        memDetail = "從牌庫抽了 1 張牌！";
      } else {
        self.bonusScore += 1;
        memDetail = "獲得 +1 融雪分！";
      }
      break;
    }
    case "mushroom": {
      const target = pickBestTargetToHurt(opp, true);
      if (target) {
        opp.ring[target].frozen = true;
        memDetail = `凍結了對方的「${LUMINARY_META[target].shortName}」！`;
      } else {
        self.bonusScore += 1;
        memDetail = "無可凍結目標，改獲 +1 融雪分！";
      }
      break;
    }
    case "fish": {
      self.bonusScore += 3;
      memDetail = "獲得 +3 融雪分！";
      break;
    }
    case "boots": {
      const gain = getActiveLitCount(self) >= 4 ? 4 : 2;
      self.bonusScore += gain;
      memDetail = `獲得 +${gain} 融雪分！`;
      break;
    }
  }

  const actorLabel = actor === "player" ? "你" : "對手";
  const summary = `${actorLabel}破除了寒霜（+3分），翻開記憶【${mem.title}】：${memDetail}`;

  return finalizeTurnOrDeckEnd(
    {
      ...state,
      deck: nextDeck,
      discard: nextDiscard,
      frostCells: nextFrostCells,
      player: nextPlayer,
      ai: nextAi,
      lastActionSummary: summary,
      lastMemoryTriggered: { actor, memory: mem, detail: memDetail },
      lastFx: { id: Date.now(), kind: "burn", target: "center" },
      lastPlayedCard: selectedCards[0]
        ? {
            id: Date.now(),
            actor,
            color: selectedCards[0].color,
            actionLabel: "破冰融霜",
          }
        : null,
      logs: appendLog(state.logs, summary),
    },
    actor,
  );
}

export function cycleCard(
  state: MatchState,
  actor: "player" | "ai",
  cardId: string,
): MatchState {
  if (state.winner || state.turn !== actor) return state;
  const nextPlayer = cloneSide(state.player);
  const nextAi = cloneSide(state.ai);
  const self = actor === "player" ? nextPlayer : nextAi;

  if (self.cycleUsed >= MAX_CYCLES_PER_MATCH) return state;
  const idx = self.hand.findIndex((c) => c.id === cardId);
  if (idx === -1) return state;

  const [removed] = self.hand.splice(idx, 1);
  if (!removed) return state;
  self.cycleUsed += 1;

  const nextDeck = [...state.deck];
  const nextDiscard = [...state.discard, removed];
  if (nextDeck.length > 0 && self.hand.length < MAX_HAND_SIZE) {
    const drawn = nextDeck.shift();
    if (drawn) self.hand.push(drawn);
  }

  const actorLabel = actor === "player" ? "你" : "對手";
  const summary = `${actorLabel}棄掉「${LUMINARY_META[removed.color].shortName}」並重抽了 1 張牌。`;

  return finalizeTurnOrDeckEnd(
    {
      ...state,
      deck: nextDeck,
      discard: nextDiscard,
      player: nextPlayer,
      ai: nextAi,
      lastActionSummary: summary,
      lastMemoryTriggered: null,
      lastFx: null,
      lastPlayedCard: {
        id: Date.now(),
        actor,
        color: removed.color,
        actionLabel: "換牌重抽",
      },
      logs: appendLog(state.logs, summary),
    },
    actor,
  );
}

// ============================================================================
// AI Decision Engine (Fair — no hidden hand peeking; tactical lookahead)
// ============================================================================

export type AiAction =
  | { type: "play"; cardId: string }
  | { type: "frost"; frostIndex: number; discardIds: string[] }
  | { type: "cycle"; cardId: string };

function evaluateStateForActor(
  state: MatchState,
  actor: "ai" | "player",
  difficulty: TavernDifficulty,
): number {
  const self = actor === "ai" ? state.ai : state.player;
  const opp = actor === "ai" ? state.player : state.ai;

  if (state.winner === actor) return 100000;
  if (state.winner && state.winner !== "draw") return -100000;

  const selfLit = getActiveLitCount(self);
  const oppLit = getActiveLitCount(opp);
  const selfScore = getTotalScore(self);
  const oppScore = getTotalScore(opp);

  const oppThreatWeight =
    difficulty === "standard" ? 0.6 : difficulty === "hard" ? 1.4 : 2.5;
  const scoreWeight =
    state.deck.length <= 6
      ? 4.0
      : difficulty === "standard"
        ? 1.5
        : 2.2;

  let shieldBonus = 0;
  let frozenPenalty = 0;
  let oppFrozenBonus = 0;
  for (const c of LUMINARY_ORDER) {
    if (self.ring[c].shielded) shieldBonus += 1;
    if (self.ring[c].frozen) frozenPenalty += 1;
    if (opp.ring[c].frozen) oppFrozenBonus += 1;
  }

  // Unique unlit colors in self hand give future flexibility
  const unlitInHand = new Set(
    self.hand.filter((c) => !self.ring[c.color].lit).map((c) => c.color),
  ).size;

  const oppNearWinPenalty =
    oppLit >= 6
      ? 42 * oppThreatWeight
      : oppLit >= 5
        ? 22 * oppThreatWeight
        : oppLit * 6 * oppThreatWeight;

  return (
    selfLit * 16 +
    selfLit * selfLit * 1.6 +
    (selfScore - oppScore) * scoreWeight +
    unlitInHand * 4.5 +
    shieldBonus * (difficulty === "master" ? 4.2 : 2.0) -
    frozenPenalty * 10 +
    oppFrozenBonus * (6 * oppThreatWeight) -
    oppNearWinPenalty
  );
}

export function chooseStrategicAction(
  state: MatchState,
  actor: "ai" | "player",
  difficulty: TavernDifficulty,
): AiAction | null {
  if (state.winner || state.turn !== actor) return null;
  const self = actor === "ai" ? state.ai : state.player;
  if (self.hand.length === 0) return null;

  const candidates: { action: AiAction; score: number }[] = [];

  // 1. Evaluate playing each card
  const seenColors = new Set<LuminaryColor>();
  for (const card of self.hand) {
    if (seenColors.has(card.color)) continue;
    seenColors.add(card.color);
    if (!canPlayResonance(state, actor, card.color)) continue;

    const nextState = playLuminaryCard(state, actor, card.id);
    if (nextState === state) continue;
    let score = evaluateStateForActor(nextState, actor, difficulty);

    // Master AI avoids wasting Purple if opponent hand is empty, or Green if hand full
    if (difficulty === "master" && self.ring[card.color].lit && !self.ring[card.color].frozen) {
      const opp = actor === "ai" ? state.player : state.ai;
      if (card.color === "green" && self.hand.length >= MAX_HAND_SIZE) score -= 12;
      if (card.color === "purple" && opp.hand.length === 0) score -= 8;
    }

    candidates.push({ action: { type: "play", cardId: card.id }, score });
  }

  // 2. Evaluate breaking frost cells
  const firstUnbrokenIdx = state.frostCells.findIndex((f) => !f.broken);
  if (firstUnbrokenIdx !== -1) {
    // 1-card break with red or yellow
    for (const card of self.hand) {
      if (card.color === "red" || card.color === "yellow") {
        // Don't burn unlit red/yellow if we desperately need them unless standard/master sees high value
        const nextState = breakFrostCell(state, actor, firstUnbrokenIdx, [card.id]);
        if (nextState !== state) {
          candidates.push({
            action: {
              type: "frost",
              frostIndex: firstUnbrokenIdx,
              discardIds: [card.id],
            },
            score: evaluateStateForActor(nextState, actor, difficulty),
          });
        }
      }
    }

    // 2-card break using least valuable duplicates first
    if (self.hand.length >= 2) {
      const sorted = [...self.hand].sort((a, b) => {
        const aLit = self.ring[a.color].lit ? 0 : 10;
        const bLit = self.ring[b.color].lit ? 0 : 10;
        return aLit - bLit;
      });
      const pair = [sorted[0]!.id, sorted[1]!.id];
      const nextState = breakFrostCell(state, actor, firstUnbrokenIdx, pair);
      if (nextState !== state) {
        candidates.push({
          action: {
            type: "frost",
            frostIndex: firstUnbrokenIdx,
            discardIds: pair,
          },
          score: evaluateStateForActor(nextState, actor, difficulty),
        });
      }
    }
  }

  // 3. Evaluate cycling a duplicate card if allowed
  if (self.cycleUsed < MAX_CYCLES_PER_MATCH) {
    const dupCard = self.hand.find((c) => self.ring[c.color].lit);
    if (dupCard) {
      candidates.push({
        action: { type: "cycle", cardId: dupCard.id },
        score: evaluateStateForActor(state, actor, difficulty) - 2,
      });
    }
  }

  if (candidates.length === 0) {
    // Fallback cycle or frost
    return { type: "cycle", cardId: self.hand[0]!.id };
  }

  candidates.sort((a, b) => b.score - a.score);

  // Standard AI occasionally picks 2nd best move so it feels natural & approachable
  if (difficulty === "standard" && candidates.length > 1 && Math.random() < 0.35) {
    return candidates[1]!.action;
  }
  if (difficulty === "hard" && candidates.length > 1 && Math.random() < 0.12) {
    return candidates[1]!.action;
  }
  return candidates[0]!.action;
}

export function executeAiTurn(state: MatchState): MatchState {
  if (state.winner || state.turn !== "ai") return state;
  const action = chooseStrategicAction(state, "ai", state.difficulty);
  if (!action) return state;
  if (action.type === "play") {
    return playLuminaryCard(state, "ai", action.cardId);
  }
  if (action.type === "frost") {
    return breakFrostCell(state, "ai", action.frostIndex, action.discardIds);
  }
  return cycleCard(state, "ai", action.cardId);
}
