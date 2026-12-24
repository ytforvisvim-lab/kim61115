import asyncio
import hashlib
import os
import shutil
import threading
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional
from urllib.parse import quote

import torch
from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles

from app.config import (
    ALLOWED_EXTENSIONS,
    IS_FROZEN,
    JOBS_DIR,
    MAX_DURATION_SECONDS,
    MAX_FILE_SIZE_MB,
    MODES,
    STATIC_DIR,
    ensure_bundled_models,
)
from app.pitch import (
    ensure_transposed_playback,
    ensure_transposed_stems,
    format_key_tag,
    prewarm_neighbor_keys,
)
from app.separator import JobManager

job_manager = JobManager()


def detect_hardware() -> str:
    if torch.cuda.is_available():
        return "CUDA GPU"
    if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
        return "Apple Silicon GPU (MPS)"
    return "CPU"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_bundled_models()
    await job_manager.start()
    yield
    await job_manager.stop()


app = FastAPI(
    title="Stem Studio — AI 音樂分軌教學工具",
    version="1.0.0",
    lifespan=lifespan,
)


@app.middleware("http")
async def disable_static_cache(request, call_next):
    response = await call_next(request)
    if request.url.path == "/" or request.url.path.startswith("/static/"):
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    return response


STATIC_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/", response_class=HTMLResponse)
async def index():
    index_file = STATIC_DIR / "index.html"
    if not index_file.exists():
        raise HTTPException(status_code=404, detail="找不到前端頁面")
    return FileResponse(str(index_file))


@app.get("/api/info")
async def get_info():
    return {
        "hardware": detect_hardware(),
        "is_desktop": IS_FROZEN,
        "max_file_size_mb": MAX_FILE_SIZE_MB,
        "max_duration_seconds": MAX_DURATION_SECONDS,
        "modes": list(MODES.values()),
        "queued_count": len(job_manager.pending_order),
    }


@app.post("/api/shutdown")
async def shutdown_desktop_app():
    if not IS_FROZEN:
        raise HTTPException(status_code=403, detail="僅限桌面版使用。")

    def _exit_soon():
        time.sleep(0.4)
        os._exit(0)

    threading.Thread(target=_exit_soon, daemon=True).start()
    return {"status": "shutting_down"}


@app.post("/api/separate")
async def create_separation_job(
    file: UploadFile = File(...),
    mode: str = Form("6s"),
    download_format: str = Form("mp3"),
    quality: str = Form("fast"),
):
    if mode not in MODES:
        raise HTTPException(status_code=400, detail="不支援的分軌模式。")
    if download_format not in {"mp3", "wav"}:
        raise HTTPException(status_code=400, detail="不支援的輸出格式。")
    if quality not in {"fast", "high"}:
        quality = "fast"

    orig_name = file.filename or "audio.mp3"
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"不支援的檔案格式（{ext or '未知'}）。請上傳 MP3、WAV、M4A、FLAC、OGG 或 AAC 音檔。",
        )

    title = Path(orig_name).stem or "未命名歌曲"
    folder_id = uuid.uuid4().hex[:12]
    job_dir = JOBS_DIR / folder_id
    job_dir.mkdir(parents=True, exist_ok=True)
    input_path = job_dir / f"source{ext}"

    max_bytes = MAX_FILE_SIZE_MB * 1024 * 1024
    total_written = 0
    hasher = hashlib.sha256()
    try:
        with input_path.open("wb") as out_f:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                total_written += len(chunk)
                if total_written > max_bytes:
                    raise HTTPException(
                        status_code=413,
                        detail=f"檔案大小超過上限 {MAX_FILE_SIZE_MB} MB。",
                    )
                hasher.update(chunk)
                out_f.write(chunk)
    except HTTPException:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise
    finally:
        await file.close()

    if total_written == 0:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail="上傳的檔案是空的。")

    cache_key = f"{hasher.hexdigest()}:{mode}:{download_format}:{quality}"
    cached_job = job_manager.find_cached_job(cache_key)
    if cached_job:
        shutil.rmtree(job_dir, ignore_errors=True)
        return job_manager.get_job_dict(cached_job.job_id)

    job = job_manager.create_job(
        title=title,
        mode=mode,
        download_format=download_format,
        quality=quality,
        cache_key=cache_key,
        input_path=input_path,
        output_dir=job_dir,
    )
    return job_manager.get_job_dict(job.job_id)


@app.get("/api/jobs/{job_id}")
async def get_job_status(job_id: str):
    data = job_manager.get_job_dict(job_id)
    if not data:
        raise HTTPException(status_code=404, detail="找不到這個分軌任務（可能已過期清除）。")
    return data


@app.post("/api/jobs/{job_id}/transpose")
async def transpose_job(
    job_id: str,
    semitones: int = Query(..., ge=-12, le=12),
):
    job = job_manager.jobs.get(job_id)
    if not job or job.status != "done" or not job.result:
        raise HTTPException(status_code=404, detail="分軌結果不存在或尚未完成。")

    try:
        # Fast-path playback only (no slow WAV/ZIP blocking!)
        info = await asyncio.to_thread(
            ensure_transposed_playback, job.output_dir, job.result, semitones
        )
        # Pre-warm adjacent +1 / -1 keys silently in background for instant next click
        prewarm_neighbor_keys(job.output_dir, job.result, semitones)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"升降 Key 失敗：{exc}")
    return info


@app.get("/api/jobs/{job_id}/stems/{stem_name}")
async def get_stem_audio(
    job_id: str,
    stem_name: str,
    download: Optional[int] = Query(default=0),
    semitones: int = Query(default=0, ge=-12, le=12),
):
    job = job_manager.jobs.get(job_id)
    if not job or job.status != "done" or not job.result:
        raise HTTPException(status_code=404, detail="分軌結果不存在或尚未完成。")

    stem_info = next(
        (s for s in job.result["stems"] if s["name"] == stem_name),
        None,
    )
    if not stem_info:
        raise HTTPException(status_code=404, detail="找不到指定的音軌。")

    if semitones != 0:
        if download and stem_info["download_format"] == "wav":
            await asyncio.to_thread(
                ensure_transposed_stems, job.output_dir, job.result, semitones
            )
        else:
            await asyncio.to_thread(
                ensure_transposed_playback, job.output_dir, job.result, semitones
            )
        base_dir = job.output_dir / f"pitch_{semitones:+d}"
    else:
        base_dir = job.output_dir / "stems"

    if download:
        file_path = base_dir / stem_info["download_file"]
        filename = stem_info["download_filename"]
        if semitones != 0:
            key_tag = format_key_tag(semitones)
            stem_p = Path(filename)
            filename = f"{stem_p.stem} ({key_tag}){stem_p.suffix}"
        media_type = "audio/wav" if stem_info["download_format"] == "wav" else "audio/mpeg"
    else:
        file_path = base_dir / stem_info["play_file"]
        filename = f"{stem_name}.mp3"
        media_type = "audio/mpeg"

    if not file_path.exists():
        raise HTTPException(status_code=404, detail="音軌檔案遺失。")

    headers = {}
    if download:
        encoded = quote(filename)
        headers["Content-Disposition"] = f"attachment; filename*=UTF-8''{encoded}"

    return FileResponse(
        path=str(file_path),
        media_type=media_type,
        headers=headers,
    )


@app.get("/api/jobs/{job_id}/download-all")
async def download_all_stems(
    job_id: str,
    semitones: int = Query(default=0, ge=-12, le=12),
):
    job = job_manager.jobs.get(job_id)
    if not job or job.status != "done" or not job.result:
        raise HTTPException(status_code=404, detail="分軌結果不存在或尚未完成。")

    if semitones != 0:
        info = await asyncio.to_thread(
            ensure_transposed_stems, job.output_dir, job.result, semitones
        )
        zip_path = job.output_dir / f"pitch_{semitones:+d}" / "all_stems.zip"
        zip_filename = info["zip_filename"]
    else:
        zip_path = job.output_dir / "all_stems.zip"
        zip_filename = job.result["zip_filename"]

    if not zip_path.exists():
        raise HTTPException(status_code=404, detail="ZIP 壓縮檔不存在。")

    encoded = quote(zip_filename)
    return FileResponse(
        path=str(zip_path),
        media_type="application/zip",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{encoded}"},
    )


@app.delete("/api/jobs/{job_id}")
async def delete_job(job_id: str):
    deleted = job_manager.delete_job(job_id)
    return {"deleted": deleted}
