#!/usr/bin/env python3
"""
智慧切割 4x4 或 4x2 角色動作圖集並輸出為透明 AVIF。
特色：
1. 在預估格線附近搜尋「最少不透明像素」的縫隙作為切線，避免一刀切斷帽子、尾巴或攻擊光弧。
2. 將每格安全置中放入等寬目標畫布，並自動清理跨格殘留雜點。
用法：
  python3 scripts/slice_sprite_sheet.py <input.png> <out_dir> <prefix> --grid 4x4
  python3 scripts/slice_sprite_sheet.py <input2.png> <out_dir> <prefix> --grid 4x2
"""

import argparse
import json
import os
import struct
import subprocess
import tempfile
import zlib


def write_rgba_png(path: str, width: int, height: int, rgba: bytes) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    raw_rows = bytearray()
    stride = width * 4
    for y in range(height):
        raw_rows.append(0)
        raw_rows.extend(rgba[y * stride : (y + 1) * stride])
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)))
        f.write(chunk(b"IDAT", zlib.compress(bytes(raw_rows), level=6)))
        f.write(chunk(b"IEND", b""))


def find_best_seams(
    raw: bytes, w: int, h: int, count: int, horizontal: bool
) -> list[int]:
    """在等分座標附近 ±8% 範圍內尋找不透明像素最少的最佳切線。"""
    length = h if horizontal else w
    cross = w if horizontal else h
    density = [0] * length

    if horizontal:
        for y in range(h):
            row = raw[y * w * 4 : (y + 1) * w * 4]
            density[y] = sum(1 for x in range(w) if row[x * 4 + 3] >= 32)
    else:
        for y in range(h):
            row = raw[y * w * 4 : (y + 1) * w * 4]
            for x in range(w):
                if row[x * 4 + 3] >= 32:
                    density[x] += 1

    seams = [0]
    margin = max(8, round(length / count * 0.14))
    for i in range(1, count):
        ideal = round(length * i / count)
        lo = max(seams[-1] + 16, ideal - margin)
        hi = min(length - 16, ideal + margin)
        best_pos = ideal
        best_val = 10**9
        for pos in range(lo, hi + 1):
            # Prefer exact center among equal-minimum seams
            val = density[pos] * 1000 + abs(pos - ideal)
            if val < best_val:
                best_val = val
                best_pos = pos
        seams.append(best_pos)
    seams.append(length)
    return seams


def measure_cell_bounds(raw: bytes, w: int, x0: int, y0: int, x1: int, y1: int) -> tuple[int, int, int, int]:
    cw = x1 - x0
    ch = y1 - y0
    min_x, max_x = cw, -1
    min_y, max_y = ch, -1
    for y in range(ch):
        row = raw[(y0 + y) * w * 4 : (y0 + y + 1) * w * 4]
        for x in range(cw):
            if row[(x0 + x) * 4 + 3] >= 24:
                if x < min_x:
                    min_x = x
                if x > max_x:
                    max_x = x
                if y < min_y:
                    min_y = y
                if y > max_y:
                    max_y = y
    return min_x, max_x, min_y, max_y


def extract_cell(
    raw: bytes,
    w: int,
    x0: int,
    y0: int,
    x1: int,
    y1: int,
    out_size: int,
    forced_scale: float | None = None,
) -> bytearray:
    """從 (x0,y0)-(x1,y1) 裁出格內容並置中放進 out_size x out_size 畫布；可指定整列共用 scale 確保幀間完全不忽大忽小。"""
    cell = bytearray(out_size * out_size * 4)
    min_x, max_x, min_y, max_y = measure_cell_bounds(raw, w, x0, y0, x1, y1)

    if max_x < min_x or max_y < min_y:
        return cell

    bw = max_x - min_x + 1
    bh = max_y - min_y + 1
    scale = forced_scale if forced_scale is not None else 1.0
    dst_w = max(1, round(bw * scale))
    dst_h = max(1, round(bh * scale))
    ox = (out_size - dst_w) // 2
    oy = max(0, out_size - dst_h - 4)

    for dy in range(dst_h):
        sy = y0 + min_y + min(bh - 1, int(dy / scale))
        for dx in range(dst_w):
            sx = x0 + min_x + min(bw - 1, int(dx / scale))
            sp = (sy * w + sx) * 4
            dp = ((oy + dy) * out_size + (ox + dx)) * 4
            cell[dp : dp + 4] = raw[sp : sp + 4]
    return cell


def encode_avif(rgba: bytes, w: int, h: int, out_avif: str) -> int:
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tf:
        tmp = tf.name
    try:
        write_rgba_png(tmp, w, h, rgba)
        subprocess.check_call(
            ["avifenc", "-q", "80", "--qalpha", "90", "-s", "6", tmp, out_avif],
            stdout=subprocess.DEVNULL,
        )
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)
    return os.path.getsize(out_avif)


def main() -> None:
    parser = argparse.ArgumentParser(description="Smart seam-aware sprite sheet slicer")
    parser.add_argument("input_png")
    parser.add_argument("out_dir")
    parser.add_argument("prefix")
    parser.add_argument("--grid", choices=["4x4", "4x2"], required=True)
    parser.add_argument("--cell-size", type=int, default=320)
    args = parser.parse_args()

    probe = json.loads(
        subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-select_streams",
                "v:0",
                "-show_entries",
                "stream=width,height",
                "-of",
                "json",
                args.input_png,
            ]
        )
    )["streams"][0]
    w, h = int(probe["width"]), int(probe["height"])
    raw = subprocess.check_output(
        ["ffmpeg", "-v", "error", "-i", args.input_png, "-f", "rawvideo", "-pix_fmt", "rgba", "-"]
    )

    rows = 4 if args.grid == "4x4" else 2
    cols = 4
    col_seams = find_best_seams(raw, w, h, cols, horizontal=False)
    row_seams = find_best_seams(raw, w, h, rows, horizontal=True)
    cs = args.cell_size

    def save_strip(row_idx: int, name_suffix: str) -> None:
        y0, y1 = row_seams[row_idx], row_seams[row_idx + 1]
        # Never shrink character to fit big VFX; expand cell size instead (scale strictly 1.0)
        max_dim = cs
        for c in range(cols):
            mnx, mxx, mny, mxy = measure_cell_bounds(raw, w, col_seams[c], y0, col_seams[c + 1], y1)
            if mxx >= mnx and mxy >= mny:
                max_dim = max(max_dim, mxx - mnx + 1 + 8, mxy - mny + 1 + 8)
        actual_cs = max_dim if max_dim % 2 == 0 else max_dim + 1
        strip = bytearray(actual_cs * cols * actual_cs * 4)
        for c in range(cols):
            cell = extract_cell(raw, w, col_seams[c], y0, col_seams[c + 1], y1, actual_cs, 1.0)
            for y in range(actual_cs):
                dst_off = (y * (actual_cs * cols) + c * actual_cs) * 4
                strip[dst_off : dst_off + actual_cs * 4] = cell[y * actual_cs * 4 : (y + 1) * actual_cs * 4]
        out_path = os.path.join(args.out_dir, f"{args.prefix}-{name_suffix}.avif")
        sz = encode_avif(bytes(strip), actual_cs * cols, actual_cs, out_path)
        print(f"{os.path.basename(out_path)}: {sz // 1024}KB (cell={actual_cs}x{actual_cs})")

    def save_single(row_idx: int, col_idx: int, name_suffix: str) -> None:
        cell = extract_cell(
            raw, w, col_seams[col_idx], row_seams[row_idx], col_seams[col_idx + 1], row_seams[row_idx + 1], cs
        )
        out_path = os.path.join(args.out_dir, f"{args.prefix}-{name_suffix}.avif")
        sz = encode_avif(bytes(cell), cs, cs, out_path)
        print(f"{os.path.basename(out_path)}: {sz // 1024}KB")

    if args.grid == "4x4":
        save_strip(0, "walk")
        save_strip(1, "idle")
        save_single(2, 0, "jump")
        save_single(2, 1, "double-jump")
        save_single(2, 2, "crouch")
        save_single(2, 3, "knockdown")
        save_strip(3, "atk-uppercut")
    else:
        save_strip(0, "atk-thrust")
        save_strip(1, "atk-spin")


if __name__ == "__main__":
    main()
