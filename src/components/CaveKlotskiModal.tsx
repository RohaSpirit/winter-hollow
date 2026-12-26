import { useMemo, useRef, useState } from "react";
import { CloseIcon, ResetIcon, SearchHintIcon } from "@/components/Icons";
import { SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";
import { CUTSCENE_16_9_SHELL_CLASS } from "@/lib/modalLayout";

interface CaveKlotskiModalProps {
  onSolved: () => void;
  onClose: () => void;
}

interface KlotskiPiece {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  src: string;
  isMain?: boolean;
}

const COLS = 4;
const ROWS = 5;

const INITIAL_PIECES: readonly KlotskiPiece[] = [
  { id: "main", label: "雪花懷錶", x: 0, y: 1, w: 2, h: 2, src: SCENE_ASSETS.klotskiWatch, isMain: true },
  { id: "h1", label: "紅藍橫石", x: 0, y: 0, w: 2, h: 1, src: SCENE_ASSETS.klotskiHBar },
  { id: "v1", label: "藍紋豎石(中)", x: 2, y: 0, w: 1, h: 2, src: SCENE_ASSETS.klotskiVBlue },
  { id: "v2", label: "紅紋豎石", x: 3, y: 0, w: 1, h: 2, src: SCENE_ASSETS.klotskiVRed },
  { id: "s1", label: "雪花石(上)", x: 2, y: 2, w: 1, h: 1, src: SCENE_ASSETS.klotskiSSnow },
  { id: "s2", label: "六芒石(上)", x: 3, y: 2, w: 1, h: 1, src: SCENE_ASSETS.klotskiSHex },
  { id: "v3", label: "藍紋豎石(下)", x: 0, y: 3, w: 1, h: 2, src: SCENE_ASSETS.klotskiVBlue },
  { id: "s3", label: "六芒石(中)", x: 1, y: 3, w: 1, h: 1, src: SCENE_ASSETS.klotskiSHex },
  { id: "s4", label: "雪花石(中)", x: 2, y: 3, w: 1, h: 1, src: SCENE_ASSETS.klotskiSSnow },
  { id: "s5", label: "六芒石(右)", x: 3, y: 3, w: 1, h: 1, src: SCENE_ASSETS.klotskiSHex },
  { id: "s6", label: "雪花石(右下)", x: 3, y: 4, w: 1, h: 1, src: SCENE_ASSETS.klotskiSSnow },
];

interface SolutionStep {
  pieceId: string;
  label: string;
  dx: number;
  dy: number;
  dirText: string;
}

function buildOccupancy(pieces: readonly KlotskiPiece[]): boolean[][] {
  const grid: boolean[][] = Array.from({ length: ROWS }, () =>
    Array.from({ length: COLS }, () => false),
  );
  for (const p of pieces) {
    for (let dy = 0; dy < p.h; dy += 1) {
      for (let dx = 0; dx < p.w; dx += 1) {
        const row = grid[p.y + dy];
        if (row) row[p.x + dx] = true;
      }
    }
  }
  return grid;
}

function canMove(
  pieces: readonly KlotskiPiece[],
  piece: KlotskiPiece,
  dx: number,
  dy: number,
): boolean {
  const nx = piece.x + dx;
  const ny = piece.y + dy;
  if (nx < 0 || ny < 0 || nx + piece.w > COLS || ny + piece.h > ROWS) {
    return false;
  }
  const grid = buildOccupancy(pieces);
  for (let py = 0; py < piece.h; py += 1) {
    for (let px = 0; px < piece.w; px += 1) {
      const gx = nx + px;
      const gy = ny + py;
      const insideSelf =
        gx >= piece.x &&
        gx < piece.x + piece.w &&
        gy >= piece.y &&
        gy < piece.y + piece.h;
      if (!insideSelf && grid[gy]?.[gx]) {
        return false;
      }
    }
  }
  return true;
}

function dirLabel(dx: number, dy: number): string {
  if (dx === 1) return "向右 →";
  if (dx === -1) return "向左 ←";
  if (dy === 1) return "向下 ↓";
  return "向上 ↑";
}

interface SolveResult {
  steps: SolutionStep[];
  finalState: KlotskiPiece[] | null;
}

function solveKlotskiBFS(startPieces: readonly KlotskiPiece[]): SolveResult {
  type Compact = Array<{ x: number; y: number; w: number; h: number }>;
  const toKey = (arr: Compact) => {
    const main = arr[0] ? `${arr[0].x},${arr[0].y}` : "";
    const rest = arr
      .slice(1)
      .map((p) => `${p.w}x${p.h}@${p.x},${p.y}`)
      .sort()
      .join("|");
    return `${main}#${rest}`;
  };

  const startState: Compact = startPieces.map((p) => ({
    x: p.x,
    y: p.y,
    w: p.w,
    h: p.h,
  }));

  const queue: Array<{
    state: Compact;
    parent: number;
    move: { idx: number; dx: number; dy: number } | null;
  }> = [{ state: startState, parent: -1, move: null }];
  const seen = new Set<string>([toKey(startState)]);

  let head = 0;
  const MAX_VISITED = 45000;

  while (head < queue.length && seen.size < MAX_VISITED) {
    const cur = queue[head]!;
    const main = cur.state[0]!;
    if (main.x === 1 && main.y === 3) {
      const path: SolutionStep[] = [];
      let ptr = head;
      while (ptr > 0) {
        const node = queue[ptr]!;
        if (node.move) {
          const pieceMeta = startPieces[node.move.idx]!;
          path.push({
            pieceId: pieceMeta.id,
            label: pieceMeta.label,
            dx: node.move.dx,
            dy: node.move.dy,
            dirText: dirLabel(node.move.dx, node.move.dy),
          });
        }
        ptr = node.parent;
      }
      const finalState: KlotskiPiece[] = cur.state.map((item, idx) => ({
        ...startPieces[idx]!,
        x: item.x,
        y: item.y,
      }));
      return { steps: path.reverse(), finalState };
    }

    const grid: boolean[][] = Array.from({ length: ROWS }, () =>
      Array.from({ length: COLS }, () => false),
    );
    for (const p of cur.state) {
      for (let dy = 0; dy < p.h; dy += 1) {
        for (let dx = 0; dx < p.w; dx += 1) {
          grid[p.y + dy]![p.x + dx] = true;
        }
      }
    }

    for (let idx = 0; idx < cur.state.length; idx += 1) {
      const p = cur.state[idx]!;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = p.x + dx;
        const ny = p.y + dy;
        if (nx < 0 || ny < 0 || nx + p.w > COLS || ny + p.h > ROWS) continue;
        let ok = true;
        for (let py = 0; py < p.h && ok; py += 1) {
          for (let px = 0; px < p.w; px += 1) {
            const gx = nx + px;
            const gy = ny + py;
            const insideSelf =
              gx >= p.x && gx < p.x + p.w && gy >= p.y && gy < p.y + p.h;
            if (!insideSelf && grid[gy]![gx]) {
              ok = false;
              break;
            }
          }
        }
        if (!ok) continue;

        const nextState = cur.state.map((item, i) =>
          i === idx ? { ...item, x: nx, y: ny } : item,
        );
        const key = toKey(nextState);
        if (!seen.has(key)) {
          seen.add(key);
          queue.push({ state: nextState, parent: head, move: { idx, dx, dy } });
        }
      }
    }

    head += 1;
  }

  return { steps: [], finalState: null };
}

export function CaveKlotskiModal({ onSolved, onClose }: CaveKlotskiModalProps) {
  const [pieces, setPieces] = useState<KlotskiPiece[]>(() =>
    INITIAL_PIECES.map((p) => ({ ...p })),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [moves, setMoves] = useState(0);
  const [gateOpened, setGateOpened] = useState(false);
  const [showTargetPreview, setShowTargetPreview] = useState(true);
  const [showRescueHelp, setShowRescueHelp] = useState(false);

  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  const solvedPreviewPieces = useMemo(
    () => solveKlotskiBFS(INITIAL_PIECES).finalState,
    [],
  );

  const solutionSteps = useMemo(() => {
    if (!showRescueHelp || gateOpened) return [];
    return solveKlotskiBFS(pieces).steps;
  }, [pieces, showRescueHelp, gateOpened]);

  const nextHint = solutionSteps[0] ?? null;

  const tryMovePiece = (id: string, dx: number, dy: number): boolean => {
    const target = pieces.find((p) => p.id === id);
    if (!target || !canMove(pieces, target, dx, dy)) return false;

    const next = pieces.map((p) =>
      p.id === id ? { ...p, x: p.x + dx, y: p.y + dy } : p,
    );
    setPieces(next);
    setMoves((m) => m + 1);
    setSelectedId(null);

    const main = next.find((p) => p.isMain);
    if (main && main.x === 1 && main.y === 3) {
      audioEngine.playCompleteFanfare();
      window.setTimeout(() => setGateOpened(true), 260);
    } else {
      audioEngine.playWoodTap();
    }
    return true;
  };

  const handlePiecePointerDown = (
    id: string,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (gateOpened) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
  };

  const handlePiecePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dxPx = e.clientX - drag.startX;
    const dyPx = e.clientY - drag.startY;
    const threshold = 14;
    if (Math.abs(dxPx) < threshold && Math.abs(dyPx) < threshold) return;

    let dx = 0;
    let dy = 0;
    if (Math.abs(dxPx) >= Math.abs(dyPx)) {
      dx = dxPx > 0 ? 1 : -1;
    } else {
      dy = dyPx > 0 ? 1 : -1;
    }
    if (tryMovePiece(drag.id, dx, dy)) {
      drag.moved = true;
      drag.startX = e.clientX;
      drag.startY = e.clientY;
    }
  };

  const handlePiecePointerUp = (id: string) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.moved || gateOpened) return;

    const target = pieces.find((p) => p.id === id);
    if (!target) return;
    const dirs = [
      { dx: 0, dy: -1 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 },
    ].filter((d) => canMove(pieces, target, d.dx, d.dy));

    if (dirs.length === 1 && dirs[0]) {
      tryMovePiece(id, dirs[0].dx, dirs[0].dy);
    } else if (dirs.length > 1) {
      setSelectedId((prev) => (prev === id ? null : id));
    }
  };

  const handleReset = () => {
    audioEngine.playWoodTap();
    setPieces(INITIAL_PIECES.map((p) => ({ ...p })));
    setSelectedId(null);
    setMoves(0);
  };

  // Compute directional buttons when a piece has >1 valid move directions
  const selectedPiece = selectedId
    ? pieces.find((p) => p.id === selectedId) ?? null
    : null;
  const selectedDirs = selectedPiece
    ? [
        { dx: 0, dy: -1, label: "↑" },
        { dx: 0, dy: 1, label: "↓" },
        { dx: -1, dy: 0, label: "←" },
        { dx: 1, dy: 0, label: "→" },
      ].filter((d) => canMove(pieces, selectedPiece, d.dx, d.dy))
    : [];

  if (gateOpened) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="洞口石門開啟"
        className="fixed inset-0 z-[66] flex items-center justify-center bg-black/88 p-4 backdrop-blur-sm"
      >
        <div
          className={`animate-fade-in-story flex ${CUTSCENE_16_9_SHELL_CLASS} flex-col overflow-hidden rounded-3xl border border-amber-glow/45 bg-[#12161f] shadow-[0_28px_90px_rgba(0,0,0,0.85)]`}
        >
          <div className="relative aspect-[16/9] w-full overflow-hidden">
            <img
              src={SCENE_ASSETS.klotskiGateOpen}
              alt="開啟的永冬祭壇洞口"
              draggable={false}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="flex flex-col items-center justify-between gap-4 border-t border-white/10 bg-[#151a24] px-6 py-4 text-parchment sm:flex-row">
            <div>
              <p className="font-serif-story text-base font-bold text-amber-glow sm:text-lg">
                石鎖應聲解開——沉重的洞門緩緩向內敞開！
              </p>
              <p className="mt-0.5 text-xs text-parchment/75">
                共移動 {moves} 步。洞窟深處傳來微弱的法陣光芒與懷錶滴答聲……
              </p>
            </div>
            <button
              type="button"
              onClick={onSolved}
              className="shrink-0 cursor-pointer rounded-xl bg-amber-warm px-6 py-2.5 text-sm font-bold text-parchment shadow-lg transition hover:bg-amber-warm/90"
            >
              步入永冬祭壇 →
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="洞口符文石鎖"
      className="fixed inset-0 z-[66] flex items-center justify-center bg-[#060910]/90 p-2 backdrop-blur-sm sm:p-3"
    >
      <img
        src={SCENE_ASSETS.klotskiGateClosed}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20 blur-sm"
      />

      <div
        className="relative z-10 flex max-h-[95dvh] w-full max-w-[min(96vw,1120px)] flex-col overflow-hidden rounded-3xl border border-amber-warm/40 bg-[#151820]/95 shadow-[0_28px_90px_rgba(0,0,0,0.85)]"
      >
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#1c212c] px-5 py-3 text-parchment">
          <div>
            <h2 className="font-serif-story text-base font-bold tracking-wider text-amber-glow sm:text-lg">
              洞口封印・符文石鎖
            </h2>
            <p className="text-[11px] text-parchment/75">
              拖曳或點擊石塊（多方向時點選箭頭），將中央「雪花懷錶」移至最下方中央出口
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-white/10 px-2.5 py-1 font-mono text-xs text-parchment">
              步數：{moves}
            </span>
            <button
              type="button"
              onClick={() => setShowTargetPreview((prev) => !prev)}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                showTargetPreview
                  ? "border-amber-glow bg-amber-warm/30 text-amber-glow"
                  : "border-white/20 bg-white/10 text-parchment hover:bg-white/20"
              }`}
            >
              <SearchHintIcon className="size-3.5" />
              <span>{showTargetPreview ? "隱藏目標圖" : "最終完成畫面"}</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              title="重置棋盤"
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-semibold text-parchment transition hover:bg-white/20"
            >
              <ResetIcon className="size-3.5" />
              <span>重置</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="暫時離開石門"
              className="cursor-pointer rounded-full border border-white/20 bg-white/10 p-1.5 text-parchment transition hover:bg-white/20"
            >
              <CloseIcon className="size-4" />
            </button>
          </div>
        </div>

        {/* Content: Board + Optional Solution Guide Side Panel */}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 bg-[#0e1117] p-3 sm:flex-row sm:p-5">
          {/* Klotski Stone Board */}
          <div className="relative aspect-[4/5] w-full max-w-[min(680px,calc((95dvh-7.5rem)*4/5))] shrink-0 select-none">
            <img
              src={SCENE_ASSETS.klotskiBoard}
              alt="符文石鎖盤面"
              draggable={false}
              className="h-full w-full object-contain"
            />

            <div
              style={{
                left: "19.8%",
                top: "19.2%",
                width: "60.4%",
                height: "64.3%",
              }}
              className="absolute"
            >
              {pieces.map((p) => {
                const isHintTarget = nextHint?.pieceId === p.id;
                const isSelected = selectedId === p.id;

                return (
                  <button
                    key={p.id}
                    type="button"
                    onPointerDown={(e) => handlePiecePointerDown(p.id, e)}
                    onPointerMove={handlePiecePointerMove}
                    onPointerUp={() => handlePiecePointerUp(p.id)}
                    style={{
                      left: `${(p.x / COLS) * 100}%`,
                      top: `${(p.y / ROWS) * 100}%`,
                      width: `${(p.w / COLS) * 100}%`,
                      height: `${(p.h / ROWS) * 100}%`,
                    }}
                    className={`absolute cursor-grab touch-none p-[2px] transition-all duration-150 active:cursor-grabbing ${
                      p.isMain
                        ? "z-20 drop-shadow-[0_0_12px_rgba(245,192,101,0.55)]"
                        : "z-10 hover:brightness-110"
                    }`}
                  >
                    <img
                      src={p.src}
                      alt={p.label}
                      draggable={false}
                      className={`h-full w-full rounded-md object-cover shadow-md ${
                        isHintTarget
                          ? "ring-2 ring-emerald-400"
                          : isSelected
                            ? "ring-2 ring-amber-glow"
                            : ""
                      }`}
                    />
                    {isHintTarget && nextHint && (
                      <span className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-600/90 px-2 py-0.5 text-[11px] font-bold text-white shadow">
                        {nextHint.dirText}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Directional picker overlay when a piece with >1 valid move is clicked */}
              {selectedPiece && selectedDirs.length > 1 && (
                <div
                  style={{
                    left: `${((selectedPiece.x + selectedPiece.w / 2) / COLS) * 100}%`,
                    top: `${((selectedPiece.y + selectedPiece.h / 2) / ROWS) * 100}%`,
                  }}
                  className="absolute z-30 flex -translate-x-1/2 -translate-y-1/2 gap-1 rounded-full border border-amber-glow/60 bg-black/85 p-1 shadow-xl"
                >
                  {selectedDirs.map((d) => (
                    <button
                      key={d.label}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        tryMovePiece(selectedPiece.id, d.dx, d.dy);
                      }}
                      className="flex size-7 cursor-pointer items-center justify-center rounded-full bg-amber-warm/80 text-xs font-bold text-parchment transition hover:bg-amber-warm"
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Target Completed Preview + Optional Rescue Help Side Panel */}
          {showTargetPreview && (
            <div className="flex max-h-[min(620px,calc(95dvh-8rem))] w-full flex-col gap-3 rounded-2xl border border-amber-glow/30 bg-[#131b24] p-4 text-parchment sm:w-72">
              <div>
                <h3 className="text-xs font-bold tracking-wider text-amber-glow">
                  ✦ 最終完成畫面（過關目標）
                </h3>
                <p className="mt-0.5 text-[11px] leading-relaxed text-parchment/70">
                  將「雪花懷錶」移至最下方中央出口即可開啟石門。
                </p>
              </div>

              {/* Mini Solved Board Preview */}
              <div className="relative mx-auto aspect-[4/5] w-40 shrink-0 select-none overflow-hidden rounded-xl border border-white/10 bg-[#0b0e14]">
                <img
                  src={SCENE_ASSETS.klotskiBoard}
                  alt="最終完成畫面示意"
                  draggable={false}
                  className="h-full w-full object-contain opacity-90"
                />
                <div
                  style={{
                    left: "19.8%",
                    top: "19.2%",
                    width: "60.4%",
                    height: "64.3%",
                  }}
                  className="absolute"
                >
                  {(solvedPreviewPieces ?? INITIAL_PIECES).map((p) => (
                    <div
                      key={p.id}
                      style={{
                        left: `${(p.x / COLS) * 100}%`,
                        top: `${(p.y / ROWS) * 100}%`,
                        width: `${(p.w / COLS) * 100}%`,
                        height: `${(p.h / ROWS) * 100}%`,
                      }}
                      className={`absolute p-[1px] ${
                        p.isMain
                          ? "z-20 drop-shadow-[0_0_8px_rgba(245,192,101,0.7)]"
                          : "z-10 opacity-85"
                      }`}
                    >
                      <img
                        src={p.src}
                        alt={p.label}
                        draggable={false}
                        className={`h-full w-full rounded-[3px] object-cover ${
                          p.isMain ? "ring-1 ring-amber-glow" : ""
                        }`}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Rescue Help Toggle */}
              <div className="border-t border-white/10 pt-2.5">
                <button
                  type="button"
                  onClick={() => setShowRescueHelp((prev) => !prev)}
                  className={`w-full cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                    showRescueHelp
                      ? "border-emerald-400/50 bg-emerald-600/25 text-emerald-200"
                      : "border-white/20 bg-white/10 text-parchment/85 hover:bg-white/15"
                  }`}
                >
                  {showRescueHelp ? "收起求救提示" : "實在解不出來・求救"}
                </button>
              </div>

              {showRescueHelp && (
                <div className="flex min-h-0 flex-1 flex-col border-t border-white/10 pt-2">
                  <div className="flex items-center justify-between pb-1.5">
                    <span className="text-[11px] font-bold text-emerald-300">
                      最短解法（剩 {solutionSteps.length} 步）
                    </span>
                    {nextHint && (
                      <button
                        type="button"
                        onClick={() =>
                          tryMovePiece(nextHint.pieceId, nextHint.dx, nextHint.dy)
                        }
                        className="cursor-pointer rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white transition hover:bg-emerald-500"
                      >
                        幫我走這步
                      </button>
                    )}
                  </div>

                  <ol className="scrollbar-parchment mt-1 flex-1 space-y-1 overflow-y-auto pr-1 text-[11px]">
                    {solutionSteps.length === 0 ? (
                      <li className="text-parchment/60">
                        目前局面距離過關過遠，請先點擊「重置」從頭對照。
                      </li>
                    ) : (
                      solutionSteps.map((step, idx) => (
                        <li
                          key={`${step.pieceId}-${idx}`}
                          className={`flex items-center justify-between rounded-lg px-2 py-1 ${
                            idx === 0
                              ? "border border-emerald-400/50 bg-emerald-500/15 font-bold text-emerald-200"
                              : "bg-white/5 text-parchment/80"
                          }`}
                        >
                          <span>
                            {idx + 1}. {step.label}
                          </span>
                          <span className="font-mono text-[10px] text-amber-glow">
                            {step.dirText}
                          </span>
                        </li>
                      ))
                    )}
                  </ol>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
