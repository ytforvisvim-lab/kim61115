"""Fast, parallel FFmpeg pitch-shifting (transpose) for separated stems with disk caching."""

import shutil
import subprocess
import sys
import threading
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Dict, Tuple

from app.worker import get_ffmpeg_bin, sanitize_filename

_locks_guard = threading.Lock()
_transpose_locks: Dict[Tuple[str, int], threading.Lock] = {}


def _get_lock(job_dir: Path, semitones: int) -> threading.Lock:
    key = (str(job_dir.resolve()), semitones)
    with _locks_guard:
        if key not in _transpose_locks:
            _transpose_locks[key] = threading.Lock()
        return _transpose_locks[key]


def format_key_tag(semitones: int) -> str:
    if semitones == 0:
        return ""
    sign = "+" if semitones > 0 else ""
    return f"{sign}{semitones} Key"


def _run_ffmpeg_quiet(cmd) -> None:
    kwargs: Dict[str, Any] = {
        "stdout": subprocess.PIPE,
        "stderr": subprocess.PIPE,
        "text": True,
    }
    if sys.platform == "win32":
        kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    proc = subprocess.run(cmd, **kwargs)
    if proc.returncode != 0:
        tail = (proc.stderr or "").strip().splitlines()[-6:]
        raise RuntimeError("移調轉檔失敗：\n" + "\n".join(tail))


def _transpose_single_stem(
    ffmpeg_bin: str,
    src_stems_dir: Path,
    dst_dir: Path,
    stem: Dict[str, Any],
    semitones: int,
    sample_rate: int,
    download_format: str,
    safe_title: str,
) -> Tuple[Path, str]:
    stem_name = stem["name"]
    play_src = src_stems_dir / stem["play_file"]
    dl_src = src_stems_dir / stem["download_file"]
    play_dst = dst_dir / stem["play_file"]
    dl_dst = dst_dir / stem["download_file"]

    key_tag = format_key_tag(semitones)
    dl_ext = stem["download_format"]
    friendly_name = f"{safe_title} ({key_tag}) - {stem['label']}({stem_name}).{dl_ext}"

    # Keep drums at natural unpitched tone so cymbals/kick/snare stay crisp & musical
    if stem_name == "drums":
        if not play_dst.exists():
            shutil.copy2(play_src, play_dst)
        if dl_dst != play_dst and not dl_dst.exists():
            shutil.copy2(dl_src, dl_dst)
        return dl_dst, friendly_name

    # Pitch ratio r = 2^(semitones/12); atempo = 1/r restores exact original duration
    ratio = 2.0 ** (semitones / 12.0)
    inv_ratio = 1.0 / ratio
    sr = sample_rate or 44100
    af = f"asetrate={sr * ratio:.6f},aresample={sr},atempo={inv_ratio:.8f}"

    # Use highest-quality source file available (WAV if user chose WAV, else MP3)
    best_src = dl_src if dl_src.exists() else play_src

    if download_format == "wav":
        _run_ffmpeg_quiet([
            ffmpeg_bin,
            "-y",
            "-i", str(best_src),
            "-af", af,
            "-c:a", "pcm_s16le",
            "-ar", str(sr),
            str(dl_dst),
        ])
        _run_ffmpeg_quiet([
            ffmpeg_bin,
            "-y",
            "-i", str(dl_dst),
            "-codec:a", "libmp3lame",
            "-b:a", "192k",
            "-ar", str(sr),
            str(play_dst),
        ])
    else:
        _run_ffmpeg_quiet([
            ffmpeg_bin,
            "-y",
            "-i", str(best_src),
            "-af", af,
            "-codec:a", "libmp3lame",
            "-b:a", "192k",
            "-ar", str(sr),
            str(play_dst),
        ])

    return dl_dst, friendly_name


def ensure_transposed_stems(
    job_dir: Path,
    result: Dict[str, Any],
    semitones: int,
) -> Dict[str, Any]:
    """Generate (or return cached) transposed stems & ZIP for a finished separation job."""
    if not isinstance(semitones, int) or semitones < -12 or semitones > 12:
        raise ValueError("升降 Key 範圍僅支援 -12 到 +12 半音。")

    if semitones == 0:
        return {
            "semitones": 0,
            "key_tag": "",
            "zip_filename": result["zip_filename"],
            "zip_size_bytes": result["zip_size_bytes"],
        }

    key_tag = format_key_tag(semitones)
    safe_title = sanitize_filename(result.get("title", "audio"))
    mode_label = result.get("mode_label", "分軌")
    zip_filename = f"{safe_title} ({key_tag}) - {mode_label}.zip"

    pitch_dir = job_dir / f"pitch_{semitones:+d}"
    ready_flag = pitch_dir / "ready.flag"
    zip_path = pitch_dir / "all_stems.zip"

    lock = _get_lock(job_dir, semitones)
    with lock:
        if ready_flag.exists() and zip_path.exists():
            return {
                "semitones": semitones,
                "key_tag": key_tag,
                "zip_filename": zip_filename,
                "zip_size_bytes": zip_path.stat().st_size,
            }

        pitch_dir.mkdir(parents=True, exist_ok=True)
        src_stems_dir = job_dir / "stems"
        ffmpeg_bin = get_ffmpeg_bin()
        sample_rate = int(result.get("sample_rate", 44100))
        download_format = result.get("download_format", "mp3")
        stems = result.get("stems", [])

        # Process all stems in parallel (completes in ~1-2 seconds!)
        download_entries = []
        with ThreadPoolExecutor(max_workers=min(6, max(1, len(stems)))) as pool:
            futures = [
                pool.submit(
                    _transpose_single_stem,
                    ffmpeg_bin,
                    src_stems_dir,
                    pitch_dir,
                    stem,
                    semitones,
                    sample_rate,
                    download_format,
                    safe_title,
                )
                for stem in stems
            ]
            for fut in futures:
                download_entries.append(fut.result())

        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_STORED) as zf:
            for file_path, arcname in download_entries:
                zf.write(file_path, arcname=arcname)

        ready_flag.write_text("ok", encoding="utf-8")
        return {
            "semitones": semitones,
            "key_tag": key_tag,
            "zip_filename": zip_filename,
            "zip_size_bytes": zip_path.stat().st_size,
        }
