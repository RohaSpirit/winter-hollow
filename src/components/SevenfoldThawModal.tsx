import { useEffect, useMemo, useRef, useState } from "react";
import { CloseIcon, ResetIcon } from "@/components/Icons";
import { SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";
import { CUTSCENE_16_9_SHELL_CLASS } from "@/lib/modalLayout";
import {
  breakFrostCell,
  canPlayResonance,
  createInitialMatchState,
  cycleCard,
  executeAiTurn,
  getActiveLitCount,
  getTotalScore,
  isValidFrostDiscard,
  LUMINARY_META,
  LUMINARY_ORDER,
  MAX_CYCLES_PER_MATCH,
  playLuminaryCard,
  TAVERN_OPPONENTS,
  type MatchState,
  type PlayerSideState,
  type TavernDifficulty,
} from "@/lib/sevenfoldThaw";

interface SevenfoldThawModalProps {
  onClose: () => void;
  onMatchWin?: (
    difficulty: TavernDifficulty,
    winReason: "sevenfold" | "score",
  ) => void;
}

const STATS_STORAGE_KEY = "winter-hollow-tavern-stats-v1";

interface TavernStats {
  wins: Record<TavernDifficulty, number>;
  losses: Record<TavernDifficulty, number>;
}

function loadTavernStats(): TavernStats {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) {
      return {
        wins: { standard: 0, hard: 0, master: 0 },
        losses: { standard: 0, hard: 0, master: 0 },
      };
    }
    const parsed = JSON.parse(raw) as Partial<TavernStats>;
    return {
      wins: {
        standard: parsed.wins?.standard ?? 0,
        hard: parsed.wins?.hard ?? 0,
        master: parsed.wins?.master ?? 0,
      },
      losses: {
        standard: parsed.losses?.standard ?? 0,
        hard: parsed.losses?.hard ?? 0,
        master: parsed.losses?.master ?? 0,
      },
    };
  } catch {
    return {
      wins: { standard: 0, hard: 0, master: 0 },
      losses: { standard: 0, hard: 0, master: 0 },
    };
  }
}

function saveTavernStats(stats: TavernStats): void {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

function TableRuneRing({
  side,
  highlightColor,
  isDropTarget,
  compact = false,
}: {
  side: PlayerSideState;
  highlightColor?: string | undefined;
  isDropTarget?: boolean | undefined;
  compact?: boolean | undefined;
}) {
  return (
    <div
      className={`flex items-center justify-center gap-1.5 rounded-full border px-3 py-1.5 transition-all duration-200 sm:gap-2.5 sm:px-4 ${
        isDropTarget
          ? "border-amber-300 bg-amber-500/20 shadow-[0_0_24px_rgba(251,191,36,0.45)]"
          : "border-amber-200/20 bg-slate-950/55 shadow-[0_8px_20px_rgba(0,0,0,0.6)]"
      }`}
    >
      {LUMINARY_ORDER.map((color) => {
        const slot = side.ring[color];
        const meta = LUMINARY_META[color];
        const isHighlighted = highlightColor === color;
        const sizeClass = compact
          ? "h-7 w-7 sm:h-8 sm:w-8"
          : "h-8 w-8 sm:h-10 sm:w-10";
        return (
          <div
            key={color}
            title={`${meta.name}：${meta.resonanceDesc}`}
            className={`relative flex items-center justify-center rounded-full border-2 transition-all duration-300 ${sizeClass} ${
              isHighlighted ? "scale-125 ring-2 ring-amber-200" : ""
            }`}
            style={{
              borderColor: slot.lit
                ? slot.shielded
                  ? "#fbbf24"
                  : meta.hex
                : isHighlighted
                  ? "#fde68a"
                  : "rgba(148, 163, 184, 0.35)",
              backgroundColor: slot.lit
                ? meta.bgTint
                : "rgba(15, 23, 42, 0.72)",
              boxShadow:
                slot.lit && !slot.frozen
                  ? `0 0 14px ${meta.hex}aa, inset 0 0 8px ${meta.hex}55`
                  : "inset 0 2px 6px rgba(0,0,0,0.7)",
            }}
          >
            <span
              className="text-[11px] font-bold sm:text-xs"
              style={{
                color: slot.lit ? "#fff" : "rgba(148, 163, 184, 0.5)",
              }}
            >
              {meta.shortName.slice(0, 1)}
            </span>

            {slot.shielded && (
              <span
                className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[9px] font-bold text-slate-950 shadow"
                title="磐石護盾保護中"
              >
                🛡
              </span>
            )}

            {slot.frozen && (
              <img
                src={SCENE_ASSETS.fxFrostLockOverlay}
                alt="已凍結"
                className="pointer-events-none absolute inset-0 h-full w-full rounded-full object-cover opacity-90"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

type DropZoneKind = "ring" | "cycle" | "frost-0" | "frost-1" | "frost-2" | null;

export function SevenfoldThawModal({
  onClose,
  onMatchWin,
}: SevenfoldThawModalProps) {
  const [match, setMatch] = useState<MatchState | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [frostPickMode, setFrostPickMode] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [stats, setStats] = useState<TavernStats>(() => loadTavernStats());
  const [recordedWinnerKey, setRecordedWinnerKey] = useState<string | null>(
    null,
  );
  const [activeFx, setActiveFx] = useState<MatchState["lastFx"]>(null);
  const [revealedAiCard, setRevealedAiCard] =
    useState<MatchState["lastPlayedCard"]>(null);
  const [memorySpotlight, setMemorySpotlight] =
    useState<MatchState["lastMemoryTriggered"]>(null);
  const [tableShake, setTableShake] = useState(false);
  const [showResultOverlay, setShowResultOverlay] = useState(false);

  // Drag-and-drop state for realistic card-to-table play
  const [dragState, setDragState] = useState<{
    cardId: string;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    active: boolean;
    hoverZone: DropZoneKind;
  } | null>(null);

  const dragRef = useRef(dragState);
  dragRef.current = dragState;
  const matchRef = useRef(match);
  matchRef.current = match;
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;
  const frostPickRef = useRef(frostPickMode);
  frostPickRef.current = frostPickMode;

  const currentOpponent = useMemo(
    () =>
      TAVERN_OPPONENTS.find((o) => o.id === (match?.difficulty ?? "standard")) ??
      TAVERN_OPPONENTS[0]!,
    [match?.difficulty],
  );

  const startMatch = (difficulty: TavernDifficulty) => {
    audioEngine.playWoodTap();
    setSelectedIds([]);
    setHoveredCardId(null);
    setFrostPickMode(false);
    setDragState(null);
    setRecordedWinnerKey(null);
    setActiveFx(null);
    setRevealedAiCard(null);
    setMemorySpotlight(null);
    setTableShake(false);
    setShowResultOverlay(false);
    setMatch(createInitialMatchState(difficulty));
  };

  // Trigger transient VFX, AI card reveal, memory spotlight & delayed dawn celebration
  useEffect(() => {
    if (!match) return;
    const timers: number[] = [];

    if (match.lastFx) {
      setActiveFx(match.lastFx);
      if (
        match.lastFx.kind === "burn" ||
        match.lastFx.kind === "thunder" ||
        match.lastFx.kind === "frost"
      ) {
        setTableShake(true);
        timers.push(window.setTimeout(() => setTableShake(false), 320));
      }
      timers.push(window.setTimeout(() => setActiveFx(null), 950));
    }

    if (match.lastPlayedCard?.actor === "ai") {
      setRevealedAiCard(match.lastPlayedCard);
      timers.push(window.setTimeout(() => setRevealedAiCard(null), 950));
    }

    if (match.lastMemoryTriggered) {
      setMemorySpotlight(match.lastMemoryTriggered);
      timers.push(window.setTimeout(() => setMemorySpotlight(null), 1500));
    }

    if (match.winner) {
      const delayMs = match.winReason === "sevenfold" ? 1150 : 380;
      timers.push(window.setTimeout(() => setShowResultOverlay(true), delayMs));
    } else {
      setShowResultOverlay(false);
    }

    return () => {
      for (const t of timers) window.clearTimeout(t);
    };
  }, [
    match?.lastFx?.id,
    match?.lastPlayedCard?.id,
    match?.lastMemoryTriggered?.memory.id,
    match?.winner,
    match?.winReason,
  ]);

  // AI turn automation
  useEffect(() => {
    if (!match || match.winner || match.turn !== "ai") return;
    const timer = window.setTimeout(() => {
      setMatch((prev) => {
        if (!prev || prev.winner || prev.turn !== "ai") return prev;
        const next = executeAiTurn(prev);
        if (next.winner === "player") {
          audioEngine.playCompleteFanfare();
        } else if (next.lastFx?.kind === "burn" || next.lastFx?.kind === "frost") {
          audioEngine.playDoorKnock();
        } else {
          audioEngine.playWoodTap();
        }
        return next;
      });
    }, 680);
    return () => window.clearTimeout(timer);
  }, [match]);

  // Stats tracking
  useEffect(() => {
    if (!match?.winner) return;
    const key = `${match.difficulty}-${match.turnNumber}-${match.winner}-${match.deck.length}`;
    if (recordedWinnerKey === key) return;
    setRecordedWinnerKey(key);

    if (match.winner === "player") {
      audioEngine.playCompleteFanfare();
      setStats((prev) => {
        const next: TavernStats = {
          wins: {
            ...prev.wins,
            [match.difficulty]: (prev.wins[match.difficulty] ?? 0) + 1,
          },
          losses: { ...prev.losses },
        };
        saveTavernStats(next);
        return next;
      });
      onMatchWin?.(match.difficulty, match.winReason ?? "score");
    } else if (match.winner === "ai") {
      setStats((prev) => {
        const next: TavernStats = {
          wins: { ...prev.wins },
          losses: {
            ...prev.losses,
            [match.difficulty]: (prev.losses[match.difficulty] ?? 0) + 1,
          },
        };
        saveTavernStats(next);
        return next;
      });
    }
  }, [match, onMatchWin, recordedWinnerKey]);

  const detectDropZone = (x: number, y: number): DropZoneKind => {
    const els = document.elementsFromPoint(x, y);
    for (const el of els) {
      const zone = (el as HTMLElement).dataset?.dropZone;
      if (
        zone === "ring" ||
        zone === "cycle" ||
        zone === "frost-0" ||
        zone === "frost-1" ||
        zone === "frost-2"
      ) {
        return zone;
      }
    }
    return null;
  };

  // Global pointer listeners while dragging a card
  useEffect(() => {
    if (!dragState) return;

    const handleMove = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const dist = Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY);
      const isNowActive = cur.active || dist > 10;
      const zone = isNowActive ? detectDropZone(e.clientX, e.clientY) : null;
      setDragState({
        ...cur,
        curX: e.clientX,
        curY: e.clientY,
        active: isNowActive,
        hoverZone: zone,
      });
    };

    const handleUp = (e: PointerEvent) => {
      const cur = dragRef.current;
      const m = matchRef.current;
      setDragState(null);
      if (!cur || !m || m.winner || m.turn !== "player") return;

      if (!cur.active) {
        // Treat as click / tap
        audioEngine.playWoodTap();
        setSelectedIds((prev) => {
          if (prev.includes(cur.cardId)) {
            return prev.filter((id) => id !== cur.cardId);
          }
          if (frostPickRef.current) {
            return prev.length >= 2 ? [prev[1]!, cur.cardId] : [...prev, cur.cardId];
          }
          return [cur.cardId];
        });
        return;
      }

      // Dropped onto a table zone!
      const zone = detectDropZone(e.clientX, e.clientY);
      const card = m.player.hand.find((c) => c.id === cur.cardId);
      if (!card || !zone) return;

      if (zone === "ring") {
        if (canPlayResonance(m, "player", card.color)) {
          audioEngine.playFindChime(getActiveLitCount(m.player) + 1);
          setMatch((prev) =>
            prev ? playLuminaryCard(prev, "player", card.id) : prev,
          );
          setSelectedIds([]);
          setFrostPickMode(false);
        } else {
          audioEngine.playStumble();
        }
        return;
      }

      if (zone === "cycle") {
        if (m.player.cycleUsed < MAX_CYCLES_PER_MATCH) {
          audioEngine.playWoodTap();
          setMatch((prev) => (prev ? cycleCard(prev, "player", card.id) : prev));
          setSelectedIds([]);
          setFrostPickMode(false);
        } else {
          audioEngine.playStumble();
        }
        return;
      }

      if (zone.startsWith("frost-")) {
        const idx = Number(zone.split("-")[1]);
        const cell = m.frostCells[idx];
        if (!cell || cell.broken) return;

        // 1-card break with red or yellow
        if (card.color === "red" || card.color === "yellow") {
          audioEngine.playHintPing();
          setMatch((prev) =>
            prev ? breakFrostCell(prev, "player", idx, [card.id]) : prev,
          );
          setSelectedIds([]);
          setFrostPickMode(false);
          return;
        }

        // If another card was already selected, break with 2 cards
        const other = selectedIdsRef.current.find((id) => id !== card.id);
        if (other) {
          audioEngine.playHintPing();
          setMatch((prev) =>
            prev ? breakFrostCell(prev, "player", idx, [other, card.id]) : prev,
          );
          setSelectedIds([]);
          setFrostPickMode(false);
          return;
        }

        // Otherwise enter frost pick mode with this 1st card selected
        audioEngine.playWoodTap();
        setFrostPickMode(true);
        setSelectedIds([card.id]);
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [Boolean(dragState)]);

  const selectedCards = useMemo(() => {
    if (!match) return [];
    const idSet = new Set(selectedIds);
    return match.player.hand.filter((c) => idSet.has(c.id));
  }, [match, selectedIds]);

  const singleSelectedCard =
    selectedCards.length === 1 ? selectedCards[0]! : null;
  const activeInspectCard = useMemo(() => {
    if (!match) return null;
    if (dragState?.active) {
      return match.player.hand.find((c) => c.id === dragState.cardId) ?? null;
    }
    if (hoveredCardId) {
      return match.player.hand.find((c) => c.id === hoveredCardId) ?? null;
    }
    return singleSelectedCard;
  }, [match, dragState, hoveredCardId, singleSelectedCard]);

  const canBreakSelectedFrost = isValidFrostDiscard(selectedCards);

  const inspectHint = useMemo(() => {
    if (!match || !activeInspectCard) return null;
    const slot = match.player.ring[activeInspectCard.color];
    const meta = LUMINARY_META[activeInspectCard.color];
    const allowed = canPlayResonance(
      match,
      "player",
      activeInspectCard.color,
    );
    if (!slot.lit) {
      return {
        title: `✨ 拖至己方曜陣：點亮「${meta.name}」`,
        desc: "點亮全部 7 色立即獲勝",
        allowed: true,
      };
    }
    if (slot.frozen) {
      return {
        title: `❄️ 拖至己方曜陣：融化「${meta.name}」寒冰`,
        desc: "解除凍結並恢復計入七曜",
        allowed: true,
      };
    }
    return {
      title: `⚡ 拖至己方曜陣：${meta.resonanceTitle}`,
      desc: allowed ? meta.resonanceDesc : "本回合共鳴遭黃雷／可可封鎖中",
      allowed,
    };
  }, [match, activeInspectCard]);

  const handlePlaySelected = () => {
    if (!match || !singleSelectedCard || match.turn !== "player") return;
    audioEngine.playFindChime(getActiveLitCount(match.player) + 1);
    setMatch((prev) =>
      prev ? playLuminaryCard(prev, "player", singleSelectedCard.id) : prev,
    );
    setSelectedIds([]);
    setFrostPickMode(false);
  };

  const handleCycleSelected = () => {
    if (!match || !singleSelectedCard || match.turn !== "player") return;
    audioEngine.playWoodTap();
    setMatch((prev) =>
      prev ? cycleCard(prev, "player", singleSelectedCard.id) : prev,
    );
    setSelectedIds([]);
    setFrostPickMode(false);
  };

  const handleBreakFrost = (frostIndex: number) => {
    if (!match || match.turn !== "player" || !canBreakSelectedFrost) return;
    audioEngine.playHintPing();
    setMatch((prev) =>
      prev ? breakFrostCell(prev, "player", frostIndex, selectedIds) : prev,
    );
    setSelectedIds([]);
    setFrostPickMode(false);
  };

  const draggedCard = useMemo(() => {
    if (!match || !dragState?.active) return null;
    return match.player.hand.find((c) => c.id === dragState.cardId) ?? null;
  }, [match, dragState]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-2 backdrop-blur-md sm:p-4">
      <div
        className={`${CUTSCENE_16_9_SHELL_CLASS} relative flex flex-col overflow-hidden rounded-2xl border border-amber-300/35 bg-slate-950 shadow-[0_24px_80px_rgba(0,0,0,0.9)] select-none`}
      >
        {/* Realistic Tavern Background */}
        <img
          src={SCENE_ASSETS.tavernCardTableBg}
          alt="霜鐘酒館・爐邊牌室"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
        <div
          className={`pointer-events-none absolute inset-0 ${
            match
              ? "bg-gradient-to-b from-slate-950/55 via-slate-950/20 to-slate-950/75"
              : "bg-gradient-to-b from-slate-950/75 via-slate-950/55 to-slate-950/85"
          }`}
        />

        {/* Minimal Floating Header */}
        <header className="relative z-20 flex items-center justify-between gap-2 px-3 pt-2 sm:px-5 sm:pt-3">
          <div className="flex items-center gap-2">
            <span className="rounded-lg border border-amber-300/40 bg-slate-950/75 px-2.5 py-1 text-xs font-bold text-amber-200 backdrop-blur-sm">
              霜鐘酒館・《曜雪弈》
            </span>
            {match && (
              <span
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold backdrop-blur-sm ${
                  match.turn === "player"
                    ? "border-emerald-400/60 bg-emerald-950/75 text-emerald-200"
                    : "border-amber-400/50 bg-amber-950/75 text-amber-200"
                }`}
              >
                {match.turn === "player"
                  ? `第 ${match.turnNumber} 輪・你的回合`
                  : "對手思考中…"}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                audioEngine.playWoodTap();
                setShowRules((v) => !v);
              }}
              className="cursor-pointer rounded-lg border border-sky-300/40 bg-slate-950/75 px-2.5 py-1 text-xs font-semibold text-sky-100 backdrop-blur-sm transition hover:bg-sky-900/80"
            >
              📖 規則
            </button>
            {match && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playWoodTap();
                  setMatch(null);
                  setSelectedIds([]);
                  setFrostPickMode(false);
                }}
                className="cursor-pointer rounded-lg border border-amber-300/40 bg-slate-950/75 px-2.5 py-1 text-xs font-semibold text-amber-100 backdrop-blur-sm transition hover:bg-slate-800"
              >
                ← 回大廳
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                audioEngine.playWoodTap();
                onClose();
              }}
              aria-label="關閉牌室"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/25 bg-slate-950/75 text-slate-200 backdrop-blur-sm transition hover:bg-slate-800 hover:text-white"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Main Content */}
        {!match ? (
          /* ================= TAVERN LOBBY VIEW ================= */
          <div className="relative z-10 flex min-h-0 flex-1 flex-col justify-between gap-3 overflow-y-auto p-3 sm:p-5">
            <div className="rounded-xl border border-amber-200/25 bg-slate-950/75 p-3 backdrop-blur-sm sm:p-4">
              <p className="text-xs leading-relaxed text-amber-100/90 sm:text-sm">
                爐火在風雪夜裡劈啪作響。選一張木桌坐下，與酒館裡的對手展開一場《曜雪弈》——
                <span className="font-semibold text-amber-300">
                  點亮面前全部 7 色七曜，或在牌庫抽盡時以最高融雪分勝出！
                </span>
              </p>
            </div>

            <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
              {TAVERN_OPPONENTS.map((opp) => {
                const winCount = stats.wins[opp.id] ?? 0;
                const lossCount = stats.losses[opp.id] ?? 0;
                const isMaster = opp.id === "master";
                return (
                  <div
                    key={opp.id}
                    className={`flex flex-col justify-between rounded-2xl border p-3 backdrop-blur-md transition sm:p-4 ${
                      isMaster
                        ? "border-purple-400/50 bg-slate-950/85 shadow-[0_0_24px_rgba(168,85,247,0.25)]"
                        : "border-amber-200/25 bg-slate-950/80"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-3">
                        <img
                          src={opp.avatar}
                          alt={opp.name}
                          className="h-14 w-14 rounded-xl border border-amber-200/30 bg-slate-900/80 object-contain p-1 sm:h-16 sm:w-16"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                opp.id === "master"
                                  ? "bg-purple-500/30 text-purple-200"
                                  : opp.id === "hard"
                                    ? "bg-amber-500/30 text-amber-200"
                                    : "bg-emerald-500/30 text-emerald-200"
                              }`}
                            >
                              {opp.difficultyLabel}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {opp.tableName}
                            </span>
                          </div>
                          <h3 className="truncate text-sm font-bold text-amber-50 sm:text-base">
                            {opp.name}
                          </h3>
                          <p className="text-[11px] text-amber-200/75">
                            {opp.title}（勝率 {opp.expectedWinRate}）
                          </p>
                        </div>
                      </div>

                      <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                        {opp.description}
                      </p>
                      <p className="mt-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] italic text-amber-100/85">
                        {opp.quoteStart}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                      <span className="text-xs text-slate-300">
                        戰績：<strong className="text-emerald-300">{winCount} 勝</strong>{" "}
                        / <span className="text-rose-300">{lossCount} 敗</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => startMatch(opp.id)}
                        className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-bold text-white shadow transition sm:text-sm ${
                          isMaster
                            ? "bg-purple-600 hover:bg-purple-500"
                            : "bg-amber-600 hover:bg-amber-500"
                        }`}
                      >
                        入座對弈
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* ================= REALISTIC 3D CARD TABLE VIEW ================= */
          <div className="relative z-10 flex min-h-0 flex-1 flex-col justify-between">
            {/* Dynamic "Winter Thaw" Ambient Lighting (cold mist fades -> warm hearth grows) */}
            {(() => {
              const thawRatio = Math.min(1, getActiveLitCount(match.player) / 7);
              return (
                <>
                  <div
                    className="pointer-events-none absolute inset-0 transition-opacity duration-700"
                    style={{
                      opacity: (1 - thawRatio) * 0.45,
                      background:
                        "radial-gradient(circle at 50% 50%, transparent 42%, rgba(56, 189, 248, 0.35) 100%)",
                    }}
                  />
                  <div
                    className="pointer-events-none absolute inset-0 transition-opacity duration-700"
                    style={{
                      opacity: 0.14 + thawRatio * 0.42,
                      background:
                        "radial-gradient(circle at 50% 62%, rgba(251, 191, 36, 0.28) 0%, transparent 65%)",
                    }}
                  />
                </>
              );
            })()}

            {/* 1. FAR HORIZON: Large True-to-Scale Opponent Seated Directly Across the Table */}
            <div className="relative z-10 -mb-7 flex flex-col items-center justify-end sm:-mb-10">
              <div className="relative flex items-end justify-center">
                {/* Upper-body portrait flush with the far edge of the oak table (object-bottom prevents floating!) */}
                <div className="relative flex flex-col items-center">
                  <img
                    src={currentOpponent.avatar}
                    alt={currentOpponent.name}
                    className="h-44 w-auto object-contain object-bottom drop-shadow-[0_14px_30px_rgba(0,0,0,0.95)] sm:h-60"
                  />

                  {/* Opponent's Fanned Hand — smaller for far-table perspective, resting at chest/table edge */}
                  <div className="-mt-12 flex items-end justify-center sm:-mt-16">
                    {match.ai.hand.map((c, idx) => {
                      const n = match.ai.hand.length;
                      const offset = idx - (n - 1) / 2;
                      const rotateDeg = offset * 6.5;
                      const arcY = Math.abs(offset) * Math.abs(offset) * 2.5;
                      return (
                        <img
                          key={c.id}
                          src={SCENE_ASSETS.cardBack}
                          alt="對手手牌"
                          className="-mx-2 w-10 rounded-md border border-amber-200/60 object-cover shadow-[0_8px_18px_rgba(0,0,0,0.92)] transition-transform duration-300 sm:-mx-2.5 sm:w-14"
                          style={{
                            aspectRatio: "2 / 3",
                            transform: `translateY(${arcY}px) rotate(${rotateDeg}deg)`,
                            zIndex: 10 + idx,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Floating Nameplate & Speech Bubble beside opponent */}
                <div className="mb-10 ml-1 max-w-[155px] rounded-2xl rounded-bl-sm border border-amber-200/35 bg-slate-950/85 px-2.5 py-1.5 backdrop-blur-sm shadow-xl sm:mb-16 sm:ml-2 sm:max-w-[235px] sm:px-3 sm:py-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-amber-100 sm:text-xs">
                      {currentOpponent.name}
                    </span>
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                      {getActiveLitCount(match.ai)}/7 色 ｜ {getTotalScore(match.ai)} 分
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[10px] leading-tight text-amber-100/85 sm:text-[11px]">
                    {match.lastActionSummary}
                  </p>
                </div>
              </div>
            </div>

            {/* 2. 3D PERSPECTIVE OAK TABLE SURFACE (directly on the wood) */}
            <div
              className={`relative z-10 flex flex-1 items-center justify-center px-2 transition-transform duration-150 sm:px-6 ${
                tableShake ? "translate-x-1 -translate-y-0.5 scale-[1.01]" : ""
              }`}
              style={{ perspective: "1050px" }}
            >
              <div
                className="relative flex w-full max-w-4xl flex-col items-center justify-between gap-2.5 px-3 py-2 sm:gap-3.5 sm:px-6 sm:py-3"
                style={{
                  transform: "rotateX(22deg)",
                  transformStyle: "preserve-3d",
                }}
              >
                {/* Far Table Edge: Opponent's Rune Ring */}
                <div className="relative flex flex-col items-center gap-1">
                  <TableRuneRing
                    side={match.ai}
                    compact
                    isDropTarget={activeFx?.target === "ai"}
                    highlightColor={
                      activeFx?.target === "ai" ? activeFx.color : undefined
                    }
                  />
                  {activeFx?.target === "ai" && activeFx.kind === "burn" && (
                    <img
                      src={SCENE_ASSETS.fxCardBurnTear}
                      alt=""
                      className="pointer-events-none absolute -top-4 h-16 w-28 animate-pulse object-contain opacity-90"
                    />
                  )}
                  {match.ai.silencedResonance && (
                    <span className="rounded-full bg-yellow-500/25 px-2 py-0.5 text-[10px] font-bold text-yellow-200">
                      ⚡ 對手共鳴封鎖中
                    </span>
                  )}
                </div>

                {/* Center Table: Stacked Deck + 3 Frost Slabs + Discard Pile */}
                <div className="grid w-full grid-cols-12 items-center gap-2 sm:gap-4">
                  {/* Left: Physical Stacked Deck (bottom layer 0 on table -> top layer 3 facing up) */}
                  <div className="col-span-2 flex flex-col items-center justify-center">
                    <div className="relative h-16 w-11 sm:h-24 sm:w-16">
                      {[0, 1, 2, 3].map((layer) => (
                        <img
                          key={layer}
                          src={SCENE_ASSETS.cardBack}
                          alt="共用牌庫"
                          className="absolute inset-0 h-full w-full rounded-lg border border-amber-200/45 object-cover shadow-[0_3px_8px_rgba(0,0,0,0.85)]"
                          style={{
                            transform: `translate3d(0px, ${-layer * 2.5}px, ${layer * 2}px)`,
                            opacity: match.deck.length > (3 - layer) * 4 ? 1 : 0.25,
                          }}
                        />
                      ))}
                      <span className="absolute -bottom-3 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-sky-300/40 bg-slate-950/90 px-2 py-0.5 text-[10px] font-bold text-sky-200 shadow">
                        牌庫 {match.deck.length}
                      </span>
                    </div>
                  </div>

                  {/* Center: 3 Frost Seal Tiles lying on the table */}
                  <div className="col-span-8 grid grid-cols-3 gap-2 sm:gap-3">
                    {match.frostCells.map((cell, idx) => {
                      const zoneId = `frost-${idx}` as const;
                      const isDragHover = dragState?.hoverZone === zoneId;
                      const canClickBreak =
                        !cell.broken &&
                        match.turn === "player" &&
                        !match.winner &&
                        canBreakSelectedFrost;
                      return (
                        <button
                          key={cell.id}
                          type="button"
                          data-drop-zone={cell.broken ? undefined : zoneId}
                          disabled={!canClickBreak}
                          onClick={() => handleBreakFrost(idx)}
                          className={`group relative flex flex-col items-center justify-center rounded-xl border p-1.5 text-center transition-all sm:p-2 ${
                            cell.broken
                              ? "border-amber-300/40 bg-slate-950/80 shadow-inner"
                              : isDragHover
                                ? "scale-105 border-amber-300 bg-amber-500/30 shadow-[0_0_24px_rgba(251,191,36,0.65)]"
                                : canClickBreak
                                  ? "cursor-pointer border-amber-400 bg-amber-500/20 shadow-[0_0_16px_rgba(251,191,36,0.45)] hover:scale-[1.03]"
                                  : "border-sky-300/35 bg-slate-950/65 shadow-[0_8px_16px_rgba(0,0,0,0.6)]"
                          }`}
                        >
                          {!cell.broken ? (
                            <>
                              <img
                                src={SCENE_ASSETS.frostSealTile}
                                alt="永冬寒霜"
                                className="pointer-events-none h-12 w-16 rounded-lg object-cover sm:h-16 sm:w-24"
                              />
                              <span className="pointer-events-none mt-1 text-[10px] font-bold text-sky-100 sm:text-[11px]">
                                {isDragHover || canClickBreak
                                  ? "🔥 放開／點擊破冰 (+3)"
                                  : "永冬寒霜 (+3分)"}
                              </span>
                            </>
                          ) : (
                            <div className="flex flex-col items-center">
                              <img
                                src={cell.memory.image}
                                alt={cell.memory.title}
                                className="h-10 w-10 rounded-lg border border-amber-200/50 object-cover shadow sm:h-12 sm:w-12"
                              />
                              <div className="mt-1 text-[10px] font-bold text-amber-100 sm:text-[11px]">
                                {cell.memory.title}
                              </div>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Right: Discard / Cycle Drop Zone */}
                  <div
                    data-drop-zone="cycle"
                    className={`col-span-2 flex flex-col items-center justify-center rounded-xl border p-1.5 transition ${
                      dragState?.hoverZone === "cycle"
                        ? "scale-105 border-amber-300 bg-amber-500/25 shadow-[0_0_18px_rgba(251,191,36,0.5)]"
                        : "border-white/15 bg-slate-950/45"
                    }`}
                  >
                    <div className="pointer-events-none relative h-14 w-10 sm:h-20 sm:w-14">
                      {match.discard.length === 0 ? (
                        <div className="flex h-full w-full items-center justify-center rounded-lg border border-dashed border-slate-500/50 text-[10px] text-slate-400">
                          棄牌區
                        </div>
                      ) : (
                        match.discard.slice(-3).map((d, di) => (
                          <img
                            key={d.id}
                            src={LUMINARY_META[d.color].image}
                            alt="棄牌"
                            className="absolute inset-0 h-full w-full rounded-lg border border-amber-200/35 object-cover shadow-md"
                            style={{
                              transform: `rotate(${(di - 1) * 7}deg)`,
                            }}
                          />
                        ))
                      )}
                    </div>
                    <span className="pointer-events-none mt-1 text-center text-[10px] font-semibold text-slate-300">
                      換牌 ({MAX_CYCLES_PER_MATCH - match.player.cycleUsed})
                    </span>
                  </div>
                </div>

                {/* Near Table Edge: Player's Rune Ring (Drop Target!) */}
                <div
                  data-drop-zone="ring"
                  className="relative flex flex-col items-center gap-1"
                >
                  <TableRuneRing
                    side={match.player}
                    highlightColor={
                      dragState?.hoverZone === "ring" && draggedCard
                        ? draggedCard.color
                        : activeFx?.target === "player" && activeFx.color
                          ? activeFx.color
                          : activeInspectCard?.color
                    }
                    isDropTarget={
                      dragState?.hoverZone === "ring" ||
                      activeFx?.target === "player"
                    }
                  />
                  {activeFx?.target === "player" && activeFx.kind === "burn" && (
                    <img
                      src={SCENE_ASSETS.fxCardBurnTear}
                      alt=""
                      className="pointer-events-none absolute -top-4 h-16 w-28 animate-pulse object-contain opacity-90"
                    />
                  )}
                  <div className="flex items-center gap-2 text-[11px] font-bold text-amber-100">
                    <span>
                      你的曜環：{getActiveLitCount(match.player)}/7 色 ｜{" "}
                      {getTotalScore(match.player)} 分
                    </span>
                    {match.player.silencedResonance && (
                      <span className="rounded-full bg-yellow-500/25 px-2 py-0.5 text-[10px] text-yellow-200">
                        ⚡ 本回合共鳴封鎖中
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 3. FOREGROUND: Tooltip Line + Fanned Hand + Right-Side Big Action Dock */}
            <div className="relative z-20 flex flex-col items-center pb-1 sm:pb-2">
              {/* Pure Tooltip / Hint Line (no buttons to get blocked) */}
              <div className="relative z-30 mb-3 flex min-h-[28px] items-center justify-center px-3 sm:mb-4">
                {frostPickMode ? (
                  <div className="rounded-full border border-amber-300/60 bg-slate-950/90 px-3.5 py-1 text-xs font-semibold text-amber-200 shadow-lg">
                    🔥 破冰模式：請選「1 張赤/黃」或「2 張牌」，再點擊上方寒霜冰塊
                  </div>
                ) : inspectHint ? (
                  <div className="rounded-full border border-amber-200/35 bg-slate-950/90 px-3.5 py-1 text-xs shadow-lg backdrop-blur-sm">
                    <span className="font-bold text-amber-200">
                      {inspectHint.title}
                    </span>
                    <span className="hidden text-slate-300 sm:inline">
                      {" "}
                      — {inspectHint.desc}
                    </span>
                  </div>
                ) : (
                  <div className="rounded-full border border-white/15 bg-slate-950/75 px-3.5 py-1 text-[11px] text-slate-300 backdrop-blur-sm">
                    💡 按住手牌<strong>直接拖上木桌</strong>，或點擊選取後按右側大按鈕
                  </div>
                )}
              </div>

              {/* Bottom Row: Left spacer (for centering) | Center Fanned Hand | Right Big Action Buttons */}
              <div className="relative flex w-full items-end justify-center px-3 sm:px-6">
                {/* Realistic Arc Fanned Hand */}
                <div className="relative flex h-28 items-end justify-center sm:h-36">
                  {match.player.hand.map((card, i) => {
                    const n = match.player.hand.length;
                    const offset = i - (n - 1) / 2;
                    const meta = LUMINARY_META[card.color];
                    const isSelected = selectedIds.includes(card.id);
                    const isHovered = hoveredCardId === card.id;
                    const isBeingDragged =
                      dragState?.active && dragState.cardId === card.id;
                    const isLit = match.player.ring[card.color].lit;
                    const isFrozen = match.player.ring[card.color].frozen;

                    const rotateDeg = isHovered || isSelected ? 0 : offset * 6.5;
                    const arcY =
                      isHovered || isSelected
                        ? -14
                        : Math.abs(offset) * Math.abs(offset) * 5;
                    const scale = isHovered || isSelected ? 1.12 : 1;

                    return (
                      <div
                        key={card.id}
                        onPointerEnter={() => setHoveredCardId(card.id)}
                        onPointerLeave={() =>
                          setHoveredCardId((prev) =>
                            prev === card.id ? null : prev,
                          )
                        }
                        onPointerDown={(e) => {
                          if (match.winner || match.turn !== "player") return;
                          e.currentTarget.releasePointerCapture?.(e.pointerId);
                          setDragState({
                            cardId: card.id,
                            startX: e.clientX,
                            startY: e.clientY,
                            curX: e.clientX,
                            curY: e.clientY,
                            active: false,
                            hoverZone: null,
                          });
                        }}
                        style={{
                          transform: `translateY(${arcY}px) rotate(${rotateDeg}deg) scale(${scale})`,
                          zIndex: isHovered || isSelected ? 40 : 10 + i,
                          opacity: isBeingDragged ? 0.15 : 1,
                        }}
                        className={`-mx-2 w-20 cursor-grab touch-none transition-transform duration-200 active:cursor-grabbing sm:-mx-2.5 sm:w-24 ${
                          match.turn !== "player" || match.winner
                            ? "pointer-events-none opacity-65"
                            : ""
                        }`}
                      >
                        <div
                          className={`relative overflow-hidden rounded-xl border-2 bg-slate-900 shadow-[0_10px_24px_rgba(0,0,0,0.85)] ${
                            isSelected
                              ? "border-amber-300 shadow-[0_0_22px_rgba(251,191,36,0.7)]"
                              : "border-amber-200/45"
                          }`}
                        >
                          <div className="relative aspect-[2/3] w-full">
                            <img
                              src={meta.image}
                              alt={meta.name}
                              draggable={false}
                              className="h-full w-full object-cover"
                            />
                            <span
                              className="absolute left-1 top-1 rounded px-1.5 py-0.5 text-[9px] font-bold text-white shadow"
                              style={{ backgroundColor: `${meta.hex}dd` }}
                            >
                              {isFrozen ? "解凍" : isLit ? "共鳴" : "點亮"}
                            </span>
                          </div>
                          <div className="bg-slate-950/95 py-0.5 text-center text-[10px] font-bold text-amber-50">
                            {meta.name}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Right-Side Large Action Dock (spacious, never blocked by cards) */}
                <div className="absolute bottom-1 right-2 z-40 flex flex-col items-end gap-2 sm:bottom-2 sm:right-5">
                  {singleSelectedCard && !frostPickMode && inspectHint && (
                    <button
                      type="button"
                      disabled={!inspectHint.allowed || match.turn !== "player"}
                      onClick={handlePlaySelected}
                      className="cursor-pointer rounded-2xl border-2 border-amber-200/70 bg-gradient-to-b from-amber-500 to-amber-700 px-4 py-2.5 text-xs font-bold text-white shadow-[0_10px_28px_rgba(245,158,11,0.45)] transition hover:scale-105 hover:from-amber-400 hover:to-amber-600 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:px-6 sm:py-3 sm:text-sm"
                    >
                      ✨ 確認打出
                    </button>
                  )}

                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      disabled={
                        match.turn !== "player" ||
                        match.frostCells.every((f) => f.broken)
                      }
                      onClick={() => {
                        audioEngine.playWoodTap();
                        setFrostPickMode((v) => !v);
                        setSelectedIds((prev) => prev.slice(0, 2));
                      }}
                      className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold shadow-lg transition disabled:cursor-not-allowed disabled:opacity-40 sm:px-3.5 ${
                        frostPickMode
                          ? "border-amber-300 bg-amber-600 text-white"
                          : "border-sky-300/50 bg-slate-950/85 text-sky-100 hover:bg-sky-900/90"
                      }`}
                    >
                      {frostPickMode ? "取消破冰" : "🔥 破冰"}
                    </button>

                    {singleSelectedCard && !frostPickMode && (
                      <button
                        type="button"
                        disabled={
                          match.turn !== "player" ||
                          match.player.cycleUsed >= MAX_CYCLES_PER_MATCH
                        }
                        onClick={handleCycleSelected}
                        className="cursor-pointer rounded-xl border border-slate-400/50 bg-slate-950/85 px-3 py-2 text-xs font-bold text-slate-100 shadow-lg transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 sm:px-3.5"
                      >
                        🔄 換牌 ({MAX_CYCLES_PER_MATCH - match.player.cycleUsed})
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Dragging Card Ghost */}
            {draggedCard && dragState && (
              <div
                className="pointer-events-none fixed z-50 w-24 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl border-2 border-amber-300 bg-slate-900 shadow-[0_24px_48px_rgba(0,0,0,0.9)]"
                style={{
                  left: dragState.curX,
                  top: dragState.curY,
                  transform: "translate(-50%, -50%) scale(1.08)",
                }}
              >
                <div className="aspect-[2/3] w-full">
                  <img
                    src={LUMINARY_META[draggedCard.color].image}
                    alt={LUMINARY_META[draggedCard.color].name}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            )}

            {/* VFX Overlay 1: Opponent Card Reveal Showcase */}
            {revealedAiCard && !memorySpotlight && (
              <div className="pointer-events-none absolute inset-x-0 top-24 z-30 flex flex-col items-center animate-bounce sm:top-28" style={{ animationIterationCount: 1, animationDuration: "0.45s" }}>
                <div
                  className="overflow-hidden rounded-xl border-2 bg-slate-900 shadow-[0_18px_40px_rgba(0,0,0,0.9)]"
                  style={{
                    borderColor: LUMINARY_META[revealedAiCard.color].hex,
                    boxShadow: `0 0 28px ${LUMINARY_META[revealedAiCard.color].hex}aa`,
                  }}
                >
                  <img
                    src={LUMINARY_META[revealedAiCard.color].image}
                    alt={LUMINARY_META[revealedAiCard.color].name}
                    className="h-28 w-20 object-cover sm:h-36 sm:w-24"
                  />
                </div>
                <span className="mt-1.5 rounded-full border border-amber-300/60 bg-slate-950/90 px-3 py-0.5 text-xs font-bold text-amber-100 shadow-lg">
                  對手打出：{revealedAiCard.actionLabel}
                </span>
              </div>
            )}

            {/* VFX Overlay 2: Center Burn / Frost-Break Impact */}
            {activeFx?.kind === "burn" && activeFx.target === "center" && (
              <img
                src={SCENE_ASSETS.fxCardBurnTear}
                alt=""
                className="pointer-events-none absolute left-1/2 top-1/2 z-30 h-44 w-44 -translate-x-1/2 -translate-y-1/2 animate-ping object-contain opacity-85"
                style={{ animationDuration: "0.75s", animationIterationCount: 1 }}
              />
            )}

            {/* VFX Overlay 3: Sevenfold Pure White Dawn Table Burst */}
            {match.winner && match.winReason === "sevenfold" && !showResultOverlay && (
              <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
                <img
                  src={SCENE_ASSETS.fxPureWhiteDawn}
                  alt="七曜合一"
                  className="h-72 w-72 animate-spin object-contain drop-shadow-[0_0_40px_rgba(255,255,255,0.9)] sm:h-96 sm:w-96"
                  style={{ animationDuration: "4s" }}
                />
              </div>
            )}

            {/* VFX Overlay 4: Memory Card Reveal Spotlight */}
            {memorySpotlight && (
              <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-slate-950/40 backdrop-blur-[1px]">
                <div className="flex max-w-xs flex-col items-center rounded-2xl border-2 border-amber-300/80 bg-slate-950/95 p-4 text-center shadow-[0_0_50px_rgba(251,191,36,0.5)]">
                  <span className="rounded-full bg-amber-500/25 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                    {memorySpotlight.actor === "player" ? "你翻開了主線記憶" : "對手翻開了主線記憶"} ・ {memorySpotlight.memory.loreTag}
                  </span>
                  <img
                    src={memorySpotlight.memory.image}
                    alt={memorySpotlight.memory.title}
                    className="mt-2 h-28 w-28 rounded-xl border border-amber-200/50 object-cover shadow-lg sm:h-32 sm:w-32"
                  />
                  <h4 className="mt-2 text-sm font-bold text-amber-100 sm:text-base">
                    {memorySpotlight.memory.title}
                  </h4>
                  <p className="mt-1 text-xs text-slate-200">
                    {memorySpotlight.detail}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 30-Second Rules Overlay */}
        {showRules && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
            <div className="max-h-full w-full max-w-2xl overflow-y-auto rounded-2xl border border-amber-300/40 bg-slate-900 p-4 text-slate-100 shadow-2xl sm:p-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <h3 className="text-base font-bold text-amber-200">
                  📖 《曜雪弈》30 秒上手指南
                </h3>
                <button
                  type="button"
                  onClick={() => setShowRules(false)}
                  className="cursor-pointer rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700"
                >
                  關閉
                </button>
              </div>
              <div className="mt-3 space-y-2.5 text-xs leading-relaxed sm:text-sm">
                <p>
                  <strong className="text-amber-300">獲勝條件（二選一）：</strong>
                  ① 率先點亮自己「曜環」的全部 <strong>7 種不同顏色</strong>（七曜合一立即獲勝）；
                  ② 共用牌庫抽盡時，<strong>融雪分</strong>較高者獲勝（每亮 1 色 +2 分、每破 1 冰 +3 分）。
                </p>
                <p>
                  <strong className="text-amber-300">操作方式：</strong>
                  直接<strong>拖曳手牌放到桌上目標區</strong>（己方曜環＝點亮／共鳴、寒霜冰塊＝破冰、右側棄牌區＝換牌），或點擊選取後按提示按鈕。
                </p>
                <div className="grid grid-cols-1 gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 p-2.5 text-[11px] sm:grid-cols-2">
                  {LUMINARY_ORDER.map((c) => {
                    const m = LUMINARY_META[c];
                    return (
                      <div key={c}>
                        <strong style={{ color: m.hex }}>{m.name}</strong>：
                        {m.resonanceDesc}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Match Result Overlay */}
        {match?.winner && showResultOverlay && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
            <div className="relative flex w-full max-w-md flex-col items-center overflow-hidden rounded-2xl border border-amber-300/50 bg-slate-900/95 p-5 text-center shadow-2xl">
              {match.winReason === "sevenfold" && (
                <img
                  src={SCENE_ASSETS.fxPureWhiteDawn}
                  alt="七曜合一"
                  className="pointer-events-none absolute -top-12 h-44 w-44 animate-spin object-contain opacity-35"
                  style={{ animationDuration: "18s" }}
                />
              )}

              <div className="relative z-10">
                <span className="rounded-full border border-amber-300/40 bg-amber-500/20 px-3 py-0.5 text-xs font-bold text-amber-200">
                  {match.winReason === "sevenfold"
                    ? "✦ 七曜合一・純白破曉"
                    : "❄ 冬夜終局・融雪結算"}
                </span>

                <h3 className="mt-2 text-2xl font-bold text-white">
                  {match.winner === "player"
                    ? "你贏得了這局《曜雪弈》！"
                    : match.winner === "ai"
                      ? `${currentOpponent.name} 略勝一籌`
                      : "平手！勢均力敵的冬夜對局"}
                </h3>

                <p className="mt-2 text-xs italic text-amber-100/90">
                  {match.winner === "player"
                    ? currentOpponent.quoteWin
                    : currentOpponent.quoteLose}
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-slate-950/75 p-3 text-xs">
                  <div>
                    <div className="text-slate-400">你的最終成績</div>
                    <div className="mt-0.5 text-base font-bold text-emerald-300">
                      {getActiveLitCount(match.player)}/7 色 ｜{" "}
                      {getTotalScore(match.player)} 分
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">{currentOpponent.name}</div>
                    <div className="mt-0.5 text-base font-bold text-amber-200">
                      {getActiveLitCount(match.ai)}/7 色 ｜{" "}
                      {getTotalScore(match.ai)} 分
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => startMatch(match.difficulty)}
                    className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow transition hover:bg-amber-500"
                  >
                    <ResetIcon className="h-3.5 w-3.5" />
                    再戰一局
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playWoodTap();
                      setMatch(null);
                    }}
                    className="cursor-pointer rounded-xl border border-white/20 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                  >
                    返回酒館大廳
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
