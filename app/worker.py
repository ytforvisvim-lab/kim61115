"""
Standalone Demucs separation worker executed as a subprocess per job.

Running separation in a dedicated subprocess ensures:
1. GPU / RAM is 100% released back to the OS after each song (crucial on free cloud tiers).
2. Real-time progress events are streamed cleanly via stdout JSON lines.
3. Audio I/O uses FFmpeg + soundfile directly, avoiding torchaudio/torchcodec breakage.
"""

import argparse
import json
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path
from typing import Dict, List

import numpy as np
import soundfile as sf
import torch

from app.config import (
    MODES,
    STEM_META,
    WAVEFORM_PEAKS_COUNT,
    ensure_bundled_models,
)

# Ensure pre-bundled offline models are linked into writable TORCH_HOME
_models_dir = ensure_bundled_models()
os.environ.setdefault("TORCH_HOME", str(_models_dir))


def emit(event_type: str, **payload) -> None:
    msg = {"type": event_type, **payload}
    # Use ensure_ascii=True so Windows non-UTF8 stdout codepages (cp1252/cp950) never crash
    print(f"@@EVENT@@{json.dumps(msg, ensure_ascii=True)}", flush=True)


def get_ffmpeg_bin() -> str:
    system_ffmpeg = shutil.which("ffmpeg")
    if system_ffmpeg:
        return system_ffmpeg
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception as exc:
        raise RuntimeError(
            "找不到 FFmpeg。請安裝系統 ffmpeg 或執行 pip install imageio-ffmpeg。"
        ) from exc


def pick_device() -> str:
    forced = os.environ.get("DEMUCS_DEVICE", "").strip().lower()
    if forced in {"cuda", "mps", "cpu"}:
        return forced
    if torch.cuda.is_available():
        return "cuda"
    if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
        return "mps"
    return "cpu"


def run_ffmpeg(cmd: List[str]) -> None:
    kwargs = {}
    if sys.platform == "win32":
        kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    proc = subprocess.run(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        **kwargs,
    )
    if proc.returncode != 0:
        err_tail = (proc.stderr or "").strip().splitlines()[-8:]
        raise RuntimeError("FFmpeg 轉檔失敗：\n" + "\n".join(err_tail))


def compute_peaks(audio_mono: np.ndarray, num_bars: int = WAVEFORM_PEAKS_COUNT) -> List[float]:
    n = len(audio_mono)
    if n == 0:
        return [0.0] * num_bars
    abs_audio = np.abs(audio_mono)
    if n < num_bars:
        peaks = np.interp(
            np.linspace(0, n - 1, num_bars),
            np.arange(n),
            abs_audio,
        )
    else:
        chunk_size = n / num_bars
        peaks = np.empty(num_bars, dtype=np.float32)
        for i in range(num_bars):
            start = int(i * chunk_size)
            end = max(start + 1, int((i + 1) * chunk_size))
            peaks[i] = float(np.max(abs_audio[start:end]))

    max_val = float(np.max(peaks)) if len(peaks) else 0.0
    if max_val > 1e-6:
        peaks = peaks / max_val
    return [round(float(x), 3) for x in peaks]


def sanitize_filename(name: str) -> str:
    invalid = '<>:"/\\|?*'
    cleaned = "".join("_" if ch in invalid else ch for ch in name).strip()
    return cleaned or "audio"


def separate_job(
    input_path: Path,
    output_dir: Path,
    mode: str,
    download_format: str,
    original_title: str,
    max_duration: int,
) -> None:
    ffmpeg_bin = get_ffmpeg_bin()
    mode_cfg = MODES[mode]
    model_name = mode_cfg["model"]

    output_dir.mkdir(parents=True, exist_ok=True)
    stems_dir = output_dir / "stems"
    stems_dir.mkdir(parents=True, exist_ok=True)

    # 1. Convert input audio to 44.1kHz stereo 32-bit float WAV
    emit("progress", progress=5, stage="正在解析並轉換音檔格式...")
    prepared_wav = output_dir / "input_44k.wav"
    run_ffmpeg([
        ffmpeg_bin,
        "-y",
        "-i", str(input_path),
        "-vn",
        "-ac", "2",
        "-ar", "44100",
        "-c:a", "pcm_f32le",
        str(prepared_wav),
    ])

    audio_np, sample_rate = sf.read(str(prepared_wav), dtype="float32", always_2d=True)
    duration = float(audio_np.shape[0]) / float(sample_rate)
    if duration <= 0.2:
        raise RuntimeError("音檔長度過短或沒有有效的音訊內容。")
    if duration > max_duration:
        raise RuntimeError(
            f"音檔長度為 {int(duration)} 秒，超過上限 {max_duration} 秒（{max_duration // 60} 分鐘）。"
        )

    # Master mix waveform peaks for timeline overview
    mix_mono = np.mean(audio_np, axis=1)
    master_peaks = compute_peaks(mix_mono)

    # 2. Load Demucs model
    device = pick_device()
    emit(
        "progress",
        progress=12,
        stage=f"正在載入 AI 模型（{model_name}，運算裝置：{device.upper()}）...",
        device=device,
        duration=round(duration, 3),
    )

    from demucs.apply import apply_model
    from demucs.pretrained import get_model

    model = get_model(model_name)
    model.eval()

    # Fallback to CPU if MPS encounters unsupported ops
    try:
        model.to(device)
    except Exception:
        device = "cpu"
        model.to(device)

    # Prepare tensor: shape (batch=1, channels=2, samples)
    wav_tensor = torch.from_numpy(audio_np.T.copy())  # (2, T)
    ref = wav_tensor.mean(0)
    ref_mean = ref.mean()
    ref_std = ref.std()
    if float(ref_std) > 1e-6:
        wav_norm = (wav_tensor - ref_mean) / ref_std
    else:
        wav_norm = wav_tensor

    # Hook tqdm inside demucs.apply to stream live progress from 15% -> 82%
    import demucs.apply as demucs_apply_mod

    tqdm_container = getattr(demucs_apply_mod, "tqdm", None)
    orig_tqdm = getattr(tqdm_container, "tqdm", None) if tqdm_container is not None else None

    if orig_tqdm is not None:
        class ProgressTqdm(orig_tqdm):
            def update(self, n=1):
                res = super().update(n)
                if self.total and self.total > 0:
                    frac = min(1.0, max(0.0, self.n / self.total))
                    pct = 15 + int(frac * 67)
                    emit(
                        "progress",
                        progress=pct,
                        stage=f"AI 正在分離音軌中（{int(frac * 100)}%）...",
                    )
                return res

        tqdm_container.tqdm = ProgressTqdm

    emit("progress", progress=15, stage="AI 正在分離音軌中（0%）...")
    try:
        with torch.no_grad():
            try:
                sources = apply_model(
                    model,
                    wav_norm[None],
                    device=device,
                    shifts=1,
                    split=True,
                    overlap=0.25,
                    progress=True,
                )[0]
            except RuntimeError as exc:
                if device == "mps":
                    emit("progress", progress=16, stage="MPS 運算不支援部分算子，自動改用 CPU 繼續分離...")
                    device = "cpu"
                    model.to("cpu")
                    sources = apply_model(
                        model,
                        wav_norm[None],
                        device="cpu",
                        shifts=1,
                        split=True,
                        overlap=0.25,
                        progress=True,
                    )[0]
                else:
                    raise exc
    finally:
        if orig_tqdm is not None and tqdm_container is not None:
            tqdm_container.tqdm = orig_tqdm

    # Denormalize back to original loudness scale
    if float(ref_std) > 1e-6:
        sources = sources * ref_std + ref_mean
    sources_np = sources.cpu().numpy()  # (num_stems, 2, T)

    raw_map: Dict[str, np.ndarray] = {}
    for idx, name in enumerate(model.sources):
        raw_map[name] = sources_np[idx]

    if mode == "2s":
        vocals = raw_map["vocals"]
        accompaniment = sum(
            arr for k, arr in raw_map.items() if k != "vocals"
        )
        final_stems_data = {
            "vocals": vocals,
            "accompaniment": accompaniment,
        }
    else:
        final_stems_data = {
            name: raw_map[name]
            for name in mode_cfg["stems"]
            if name in raw_map
        }

    # 3. Export stems (always MP3 for smooth synced web playback; plus WAV if requested)
    emit("progress", progress=84, stage="正在輸出各音軌與產生波形圖...")
    stem_results = []
    safe_title = sanitize_filename(original_title)
    download_files = []

    total_stems = len(final_stems_data)
    for idx, (stem_name, stem_tensor_np) in enumerate(final_stems_data.items()):
        # Clamp softly to [-1, 1] to prevent clipping
        clipped = np.clip(stem_tensor_np.T, -1.0, 1.0).astype(np.float32)  # (T, 2)
        peaks = compute_peaks(np.mean(clipped, axis=1))

        wav_path = stems_dir / f"{stem_name}.wav"
        mp3_path = stems_dir / f"{stem_name}.mp3"

        sf.write(str(wav_path), clipped, sample_rate, subtype="PCM_16")

        # Always produce a crisp 192kbps MP3 for fast browser multi-track playback
        run_ffmpeg([
            ffmpeg_bin,
            "-y",
            "-i", str(wav_path),
            "-codec:a", "libmp3lame",
            "-b:a", "192k",
            "-ar", "44100",
            str(mp3_path),
        ])

        meta = STEM_META[stem_name]
        if download_format == "wav":
            dl_path = wav_path
            dl_ext = "wav"
        else:
            dl_path = mp3_path
            dl_ext = "mp3"
            # Save disk space when user chose MP3
            try:
                wav_path.unlink()
            except OSError:
                pass

        friendly_name = f"{safe_title} - {meta['label']}({stem_name}).{dl_ext}"
        download_files.append((dl_path, friendly_name))

        stem_results.append({
            "name": stem_name,
            "label": meta["label"],
            "en": meta["en"],
            "color": meta["color"],
            "icon": meta["icon"],
            "play_file": mp3_path.name,
            "download_file": dl_path.name,
            "download_filename": friendly_name,
            "download_format": dl_ext,
            "size_bytes": dl_path.stat().st_size,
            "peaks": peaks,
        })

        pct = 84 + int(((idx + 1) / max(1, total_stems)) * 11)
        emit("progress", progress=pct, stage=f"已完成輸出：{meta['label']}（{idx + 1}/{total_stems}）")

    # 4. Build ZIP bundle for one-click download all
    emit("progress", progress=96, stage="正在打包全部音軌（ZIP）...")
    zip_path = output_dir / "all_stems.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_STORED) as zf:
        for file_path, arcname in download_files:
            zf.write(file_path, arcname=arcname)

    # Remove intermediate WAV input to conserve disk
    try:
        prepared_wav.unlink()
    except OSError:
        pass

    result = {
        "title": original_title,
        "mode": mode,
        "mode_label": mode_cfg["label"],
        "download_format": download_format,
        "device": device,
        "duration": round(duration, 3),
        "sample_rate": sample_rate,
        "master_peaks": master_peaks,
        "stems": stem_results,
        "zip_filename": f"{safe_title} - {mode_cfg['label']}.zip",
        "zip_size_bytes": zip_path.stat().st_size,
    }
    (output_dir / "result.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    emit("done")


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    if hasattr(sys.stderr, "reconfigure"):
        try:
            sys.stderr.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass

    parser = argparse.ArgumentParser(description="Stem Studio separation worker")
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--mode", required=True, choices=list(MODES.keys()))
    parser.add_argument("--format", required=True, choices=["mp3", "wav"])
    parser.add_argument("--title", required=True)
    parser.add_argument("--max-duration", required=True, type=int)
    args = parser.parse_args()

    try:
        separate_job(
            input_path=args.input,
            output_dir=args.output_dir,
            mode=args.mode,
            download_format=args.format,
            original_title=args.title,
            max_duration=args.max_duration,
        )
    except Exception as exc:
        emit("error", message=str(exc))
        sys.exit(1)


if __name__ == "__main__":
    main()
