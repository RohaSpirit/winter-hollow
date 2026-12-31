#!/usr/bin/env python3
"""
將黑底或透明 GIF 自動抽幀、邊緣 Flood-Fill 去背、橫排拼接，並壓縮為透明 AVIF Sprite Sheet。
用法：
  python3 scripts/gif_to_avif_sheet.py <input.gif> <output.avif> [--max-frames 12] [--height 360] [--no-bg-remove]
"""

import argparse
import json
import os
import struct
import subprocess
import tempfile
import zlib
from collections import deque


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
        raw_rows.append(0)  # filter type 0
        raw_rows.extend(rgba[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw_rows), level=6)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", ihdr))
        f.write(chunk(b"IDAT", idat))
        f.write(chunk(b"IEND", b""))


def remove_black_bg(rgba: bytearray, w: int, h: int) -> None:
    total = w * h
    visited = bytearray(total)
    q: deque[int] = deque()

    def is_dark(idx: int) -> bool:
        p = idx * 4
        if rgba[p + 3] < 16:
            return True
        return rgba[p] < 30 and rgba[p + 1] < 30 and rgba[p + 2] < 30

    def enqueue(idx: int) -> None:
        if not visited[idx] and is_dark(idx):
            visited[idx] = 1
            q.append(idx)

    for x in range(w):
        enqueue(x)
        enqueue((h - 1) * w + x)
    for y in range(1, h - 1):
        enqueue(y * w)
        enqueue(y * w + (w - 1))

    while q:
        idx = q.popleft()
        rgba[idx * 4 + 3] = 0
        x = idx % w
        y = idx // w
        if x > 0:
            enqueue(idx - 1)
        if x + 1 < w:
            enqueue(idx + 1)
        if y > 0:
            enqueue(idx - w)
        if y + 1 < h:
            enqueue(idx + w)

    # Soft-feather dark pixels bordering removed background
    for i in range(total):
        if visited[i]:
            continue
        p = i * 4
        if rgba[p + 3] == 0:
            continue
        x = i % w
        y = i // w
        near = (
            (x > 0 and visited[i - 1])
            or (x + 1 < w and visited[i + 1])
            or (y > 0 and visited[i - w])
            or (y + 1 < h and visited[i + w])
        )
        if near:
            lum = max(rgba[p], rgba[p + 1], rgba[p + 2])
            if lum < 72:
                rgba[p + 3] = max(0, round(((lum - 24) / 48) * 180))


def convert_gif_to_avif_sheet(
    src_gif: str,
    dst_avif: str,
    max_frames: int = 12,
    target_h: int = 0,
    strip_black_bg: bool = True,
) -> tuple[int, float, int, int]:
    probe = json.loads(
        subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-select_streams",
                "v:0",
                "-show_entries",
                "stream=width,height,nb_frames,r_frame_rate,duration",
                "-of",
                "json",
                src_gif,
            ]
        )
    )["streams"][0]

    src_w = int(probe["width"])
    src_h = int(probe["height"])
    out_h = target_h if target_h > 0 else src_h
    out_w = round(src_w * (out_h / src_h))
    if out_w % 2 != 0:
        out_w += 1
    if out_h % 2 != 0:
        out_h += 1

    vf = f"scale={out_w}:{out_h}:flags=neighbor" if (out_w != src_w or out_h != src_h) else "null"
    raw = subprocess.check_output(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            src_gif,
            "-vf",
            vf,
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgba",
            "-",
        ]
    )

    frame_bytes = out_w * out_h * 4
    total_frames = max(1, len(raw) // frame_bytes)
    dur = float(probe.get("duration") or 0)
    if dur <= 0:
        num, den = map(int, (probe.get("r_frame_rate") or "10/1").split("/"))
        fps_orig = num / max(1, den)
        dur = total_frames / max(1.0, fps_orig)

    # Sample evenly up to max_frames
    if total_frames > max_frames:
        indices = [
            round(i * (total_frames - 1) / (max_frames - 1)) for i in range(max_frames)
        ]
    else:
        indices = list(range(total_frames))

    kept = len(indices)
    out_fps = round(kept / max(0.1, dur), 1)

    sheet_w = out_w * kept
    sheet = bytearray(sheet_w * out_h * 4)

    for col, f_idx in enumerate(indices):
        chunk_data = bytearray(raw[f_idx * frame_bytes : (f_idx + 1) * frame_bytes])
        if strip_black_bg:
            remove_black_bg(chunk_data, out_w, out_h)
        for y in range(out_h):
            src_row = y * out_w * 4
            dst_row = (y * sheet_w + col * out_w) * 4
            sheet[dst_row : dst_row + out_w * 4] = chunk_data[
                src_row : src_row + out_w * 4
            ]

    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tf:
        tmp_png = tf.name
    try:
        write_rgba_png(tmp_png, sheet_w, out_h, bytes(sheet))
        subprocess.check_call(
            [
                "avifenc",
                "-q",
                "80",
                "--qalpha",
                "90",
                "-s",
                "6",
                tmp_png,
                dst_avif,
            ],
            stdout=subprocess.DEVNULL,
        )
    finally:
        if os.path.exists(tmp_png):
            os.remove(tmp_png)

    return kept, out_fps, os.path.getsize(src_gif), os.path.getsize(dst_avif)


def main() -> None:
    parser = argparse.ArgumentParser(description="Convert GIF to transparent AVIF Sprite Sheet")
    parser.add_argument("input_gif")
    parser.add_argument("output_avif")
    parser.add_argument("--max-frames", type=int, default=12)
    parser.add_argument("--height", type=int, default=0)
    parser.add_argument("--no-bg-remove", action="store_true")
    args = parser.parse_args()

    frames, fps, in_sz, out_sz = convert_gif_to_avif_sheet(
        args.input_gif,
        args.output_avif,
        max_frames=args.max_frames,
        target_h=args.height,
        strip_black_bg=not args.no_bg_remove,
    )
    pct = 100.0 * (1.0 - out_sz / max(1, in_sz))
    print(
        f"{os.path.basename(args.input_gif)} ({in_sz // 1024}KB) -> "
        f"{os.path.basename(args.output_avif)} ({out_sz // 1024}KB, -{pct:.1f}%), "
        f"frames={frames}, fps={fps}"
    )


if __name__ == "__main__":
    main()
