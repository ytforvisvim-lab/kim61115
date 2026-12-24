"""Ultra-fast parallel FFmpeg pitch-shifting (transpose) with lazy ZIP/WAV & neighbor pre-warming."""

import os
import shutil
import subprocess
import sys
import threading
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Dict, List, Tuple

from app.worker import get_ffmpeg_bin, sanitize_filename

_locks_guard = threading.Lock()
_transpose_locks: Dict[Tuple[str, int, str], threading.Lock] = {}
_prewarm_executor = ThreadPoolExecutor(max_workers=1)


def _get_lock(job_dir: Path, semitones: int, kind: str = "play") -> threading.Lock:
    key = (str(job_dir.resolve()), semitones, kind)
    with _locks_guard:
        if key not in _transpose_locks:
            _transpose_locks[key] = threading.Lock()
        return _transpose_locks[key]


def format_key_tag(semitones: int) -> str:
    if semitones == 0:
        return ""
    sign = "+" if semitones > 0 else ""
    return f"{sign}{semitones} Key"


def _run_ffmpeg_quiet(cmd: List[str]) -> None:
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


def _build_af(semitones: int, sample_rate: int) -> str:
    ratio = 2.0 ** (semitones / 12.0)
    inv_ratio = 1.0 / ratio
    sr = sample_rate or 44100
    return f"asetrate={sr * ratio:.6f},aresample={sr},atempo={inv_ratio:.8f}"


def _transpose_playback_stem(
    ffmpeg_bin: str,
    src_stems_dir: Path,
    dst_dir: Path,
    stem: Dict[str, Any],
    semitones: int,
    sample_rate: int,
) -> Path:
    stem_name = stem["name"]
    play_src = src_stems_dir / stem["play_file"]
    play_dst = dst_dir / stem["play_file"]

    if play_dst.exists():
        return play_dst

    # Keep drums at crisp unpitched original sound
    if stem_name == "drums":
        try:
            os.link(play_src, play_dst)
        except OSError:
            shutil.copy2(play_src, play_dst)
        return play_dst

    af = _build_af(semitones, sample_rate)
    # Fast LAME compression_level=7 encodes 3min stereo in ~0.39s with transparent 160-192k sound
    _run_ffmpeg_quiet([
        ffmpeg_bin,
        "-y",
        "-i", str(play_src),
        "-af", af,
        "-codec:a", "libmp3lame",
        "-b:a", "192k",
        "-compression_level", "7",
        "-ar", str(sample_rate or 44100),
        str(play_dst),
    ])
    return play_dst


def ensure_transposed_playback(
    job_dir: Path,
    result: Dict[str, Any],
    semitones: int,
) -> Dict[str, Any]:
    """
    Fast-path transpose for playback ONLY (skips WAV & ZIP creation until actually downloaded!).
    Completes in ~0.4-0.8s for a full 3-minute song on Apple Silicon / modern CPUs.
    """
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
    play_ready = pitch_dir / "play_ready.flag"

    lock = _get_lock(job_dir, semitones, "play")
    with lock:
        if not play_ready.exists():
            pitch_dir.mkdir(parents=True, exist_ok=True)
            src_stems_dir = job_dir / "stems"
            ffmpeg_bin = get_ffmpeg_bin()
            sample_rate = int(result.get("sample_rate", 44100))
            stems = result.get("stems", [])

            with ThreadPoolExecutor(max_workers=min(6, max(1, len(stems)))) as pool:
                futures = [
                    pool.submit(
                        _transpose_playback_stem,
                        ffmpeg_bin,
                        src_stems_dir,
                        pitch_dir,
                        stem,
                        semitones,
                        sample_rate,
                    )
                    for stem in stems
                ]
                for fut in futures:
                    fut.result()

            play_ready.write_text("ok", encoding="utf-8")

    return {
        "semitones": semitones,
        "key_tag": key_tag,
        "zip_filename": zip_filename,
        "zip_size_bytes": result.get("zip_size_bytes", 0),
    }


def _ensure_download_stem(
    ffmpeg_bin: str,
    src_stems_dir: Path,
    pitch_dir: Path,
    stem: Dict[str, Any],
    semitones: int,
    sample_rate: int,
    download_format: str,
    safe_title: str,
) -> Tuple[Path, str]:
    stem_name = stem["name"]
    key_tag = format_key_tag(semitones)
    dl_ext = stem["download_format"]
    friendly_name = f"{safe_title} ({key_tag}) - {stem['label']}({stem_name}).{dl_ext}"

    dl_dst = pitch_dir / stem["download_file"]
    if dl_dst.exists():
        return dl_dst, friendly_name

    dl_src = src_stems_dir / stem["download_file"]
    if stem_name == "drums":
        try:
            os.link(dl_src, dl_dst)
        except OSError:
            shutil.copy2(dl_src, dl_dst)
        return dl_dst, friendly_name

    if download_format == "wav":
        af = _build_af(semitones, sample_rate)
        _run_ffmpeg_quiet([
            ffmpeg_bin,
            "-y",
            "-i", str(dl_src),
            "-af", af,
            "-c:a", "pcm_s16le",
            "-ar", str(sample_rate or 44100),
            str(dl_dst),
        ])
    else:
        _transpose_playback_stem(ffmpeg_bin, src_stems_dir, pitch_dir, stem, semitones, sample_rate)

    return dl_dst, friendly_name


def ensure_transposed_stems(
    job_dir: Path,
    result: Dict[str, Any],
    semitones: int,
) -> Dict[str, Any]:
    """Ensure transposed download files & ZIP archive exist (called lazily on download)."""
    info = ensure_transposed_playback(job_dir, result, semitones)
    if semitones == 0:
        return info

    pitch_dir = job_dir / f"pitch_{semitones:+d}"
    zip_path = pitch_dir / "all_stems.zip"
    dl_ready = pitch_dir / "dl_ready.flag"

    lock = _get_lock(job_dir, semitones, "dl")
    with lock:
        if dl_ready.exists() and zip_path.exists():
            info["zip_size_bytes"] = zip_path.stat().st_size
            return info

        src_stems_dir = job_dir / "stems"
        ffmpeg_bin = get_ffmpeg_bin()
        sample_rate = int(result.get("sample_rate", 44100))
        download_format = result.get("download_format", "mp3")
        safe_title = sanitize_filename(result.get("title", "audio"))
        stems = result.get("stems", [])

        entries = []
        with ThreadPoolExecutor(max_workers=min(6, max(1, len(stems)))) as pool:
            futures = [
                pool.submit(
                    _ensure_download_stem,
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
                entries.append(fut.result())

        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_STORED) as zf:
            for file_path, arcname in entries:
                zf.write(file_path, arcname=arcname)

        dl_ready.write_text("ok", encoding="utf-8")
        info["zip_size_bytes"] = zip_path.stat().st_size
        return info


def prewarm_neighbor_keys(job_dir: Path, result: Dict[str, Any], center_semitone: int) -> None:
    """Silently pre-render +1 and -1 semitone playback stems in the background on multi-core machines."""
    if (os.cpu_count() or 2) < 4:
        return

    neighbors = [
        s for s in (center_semitone + 1, center_semitone - 1)
        if -12 <= s <= 12 and s != 0
    ]

    def _task():
        for semi in neighbors:
            try:
                if not job_dir.exists():
                    return
                pitch_dir = job_dir / f"pitch_{semi:+d}"
                if (pitch_dir / "play_ready.flag").exists():
                    continue
                ensure_transposed_playback(job_dir, result, semi)
            except Exception:
                pass

    try:
        _prewarm_executor.submit(_task)
    except Exception:
        pass
