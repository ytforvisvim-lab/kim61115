import asyncio
import json
import os
import shutil
import sys
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.config import (
    BASE_DIR,
    IS_FROZEN,
    JOB_TTL_SECONDS,
    JOBS_DIR,
    MAX_CONCURRENT_JOBS,
    MAX_DURATION_SECONDS,
)


@dataclass
class JobRecord:
    job_id: str
    title: str
    mode: str
    download_format: str
    quality: str
    cache_key: str
    input_path: Path
    output_dir: Path
    status: str = "queued"  # queued | processing | done | error
    progress: int = 0
    stage: str = "已排入佇列，準備處理..."
    created_at: float = field(default_factory=time.time)
    started_at: Optional[float] = None
    finished_at: Optional[float] = None
    error: Optional[str] = None
    result: Optional[Dict[str, Any]] = None


class JobManager:
    def __init__(self) -> None:
        self.jobs: Dict[str, JobRecord] = {}
        self.cache_index: Dict[str, str] = {}  # cache_key -> job_id
        self.queue: Optional[asyncio.Queue] = None
        self.pending_order: List[str] = []
        self._workers: List[asyncio.Task] = []
        self._cleanup_task: Optional[asyncio.Task] = None

    async def start(self) -> None:
        # Always bind asyncio.Queue to the active running event loop (required for Python 3.9)
        self.queue = asyncio.Queue()
        for _ in range(max(1, MAX_CONCURRENT_JOBS)):
            self._workers.append(asyncio.create_task(self._worker_loop()))
        self._cleanup_task = asyncio.create_task(self._cleanup_loop())

    async def stop(self) -> None:
        for task in self._workers:
            task.cancel()
        self._workers.clear()
        if self._cleanup_task:
            self._cleanup_task.cancel()
            self._cleanup_task = None

    def find_cached_job(self, cache_key: str) -> Optional[JobRecord]:
        existing_id = self.cache_index.get(cache_key)
        if not existing_id:
            return None
        job = self.jobs.get(existing_id)
        if (
            job
            and job.status == "done"
            and job.result
            and (job.output_dir / "stems").exists()
        ):
            # Refresh TTL timestamp on cache hit
            job.finished_at = time.time()
            return job
        self.cache_index.pop(cache_key, None)
        return None

    def create_job(
        self,
        title: str,
        mode: str,
        download_format: str,
        quality: str,
        cache_key: str,
        input_path: Path,
        output_dir: Path,
    ) -> JobRecord:
        if self.queue is None:
            self.queue = asyncio.Queue()
        job_id = uuid.uuid4().hex[:12]
        job = JobRecord(
            job_id=job_id,
            title=title,
            mode=mode,
            download_format=download_format,
            quality=quality,
            cache_key=cache_key,
            input_path=input_path,
            output_dir=output_dir,
        )
        self.jobs[job_id] = job
        self.pending_order.append(job_id)
        self.queue.put_nowait(job_id)
        return job

    def get_queue_position(self, job_id: str) -> int:
        if job_id in self.pending_order:
            return self.pending_order.index(job_id) + 1
        return 0

    def get_job_dict(self, job_id: str) -> Optional[Dict[str, Any]]:
        job = self.jobs.get(job_id)
        if not job:
            return None
        elapsed = None
        if job.started_at is not None:
            end_t = job.finished_at if job.finished_at is not None else time.time()
            elapsed = round(end_t - job.started_at, 1)
        return {
            "job_id": job.job_id,
            "title": job.title,
            "mode": job.mode,
            "download_format": job.download_format,
            "status": job.status,
            "progress": job.progress,
            "stage": job.stage,
            "queue_position": self.get_queue_position(job_id) if job.status == "queued" else 0,
            "elapsed_seconds": elapsed,
            "error": job.error,
            "result": job.result,
        }

    def delete_job(self, job_id: str) -> bool:
        job = self.jobs.pop(job_id, None)
        if job_id in self.pending_order:
            self.pending_order.remove(job_id)
        if not job:
            return False
        if job.cache_key and self.cache_index.get(job.cache_key) == job_id:
            self.cache_index.pop(job.cache_key, None)
        shutil.rmtree(job.output_dir, ignore_errors=True)
        return True

    async def _worker_loop(self) -> None:
        while True:
            job_id = await self.queue.get()
            try:
                job = self.jobs.get(job_id)
                if not job:
                    continue
                if job_id in self.pending_order:
                    self.pending_order.remove(job_id)
                await self._run_job(job)
            except asyncio.CancelledError:
                break
            except Exception as exc:
                job = self.jobs.get(job_id)
                if job:
                    job.status = "error"
                    job.error = f"內部處理錯誤：{exc}"
                    job.finished_at = time.time()
            finally:
                self.queue.task_done()

    async def _run_job(self, job: JobRecord) -> None:
        job.status = "processing"
        job.started_at = time.time()
        job.progress = 2
        job.stage = "正在啟動分軌引擎..."

        env = os.environ.copy()
        env["PYTHONUNBUFFERED"] = "1"
        env["PYTHONIOENCODING"] = "utf-8"
        env["PYTHONUTF8"] = "1"

        if IS_FROZEN:
            cmd = [
                sys.executable,
                "--run-worker",
                "--input", str(job.input_path),
                "--output-dir", str(job.output_dir),
                "--mode", job.mode,
                "--format", job.download_format,
                "--quality", job.quality,
                "--title", job.title,
                "--max-duration", str(MAX_DURATION_SECONDS),
            ]
            run_cwd = str(job.output_dir)
        else:
            env["PYTHONPATH"] = str(BASE_DIR) + (
                os.pathsep + env["PYTHONPATH"] if env.get("PYTHONPATH") else ""
            )
            cmd = [
                sys.executable,
                "-m",
                "app.worker",
                "--input", str(job.input_path),
                "--output-dir", str(job.output_dir),
                "--mode", job.mode,
                "--format", job.download_format,
                "--quality", job.quality,
                "--title", job.title,
                "--max-duration", str(MAX_DURATION_SECONDS),
            ]
            run_cwd = str(BASE_DIR)

        extra_kwargs = {}
        if sys.platform == "win32":
            import subprocess as _sp
            extra_kwargs["creationflags"] = getattr(_sp, "CREATE_NO_WINDOW", 0)

        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            cwd=run_cwd,
            env=env,
            limit=1024 * 1024,
            **extra_kwargs,
        )

        stderr_lines: List[str] = []

        async def read_stderr() -> None:
            assert proc.stderr is not None
            while True:
                line = await proc.stderr.readline()
                if not line:
                    break
                text = line.decode("utf-8", errors="replace").strip()
                if text:
                    stderr_lines.append(text)
                    if len(stderr_lines) > 40:
                        stderr_lines.pop(0)

        stderr_task = asyncio.create_task(read_stderr())

        assert proc.stdout is not None
        while True:
            raw_line = await proc.stdout.readline()
            if not raw_line:
                break
            line = raw_line.decode("utf-8", errors="replace").strip()
            if not line.startswith("@@EVENT@@"):
                continue
            try:
                event = json.loads(line[len("@@EVENT@@"):])
            except json.JSONDecodeError:
                continue

            ev_type = event.get("type")
            if ev_type == "progress":
                job.progress = int(event.get("progress", job.progress))
                job.stage = str(event.get("stage", job.stage))
            elif ev_type == "done":
                result_file = job.output_dir / "result.json"
                if result_file.exists():
                    job.result = json.loads(result_file.read_text(encoding="utf-8"))
                else:
                    job.result = event.get("result")
                job.progress = 100
                job.stage = "分軌完成！"
                job.status = "done"
                job.finished_at = time.time()
                if job.cache_key:
                    self.cache_index[job.cache_key] = job.job_id
                if job.result:
                    from app.pitch import prewarm_neighbor_keys
                    prewarm_neighbor_keys(job.output_dir, job.result, 0)
            elif ev_type == "error":
                job.error = str(event.get("message", "分軌處理失敗"))
                job.status = "error"
                job.finished_at = time.time()

        await stderr_task
        returncode = await proc.wait()

        # Remove uploaded source file after processing to save disk space
        try:
            job.input_path.unlink()
        except OSError:
            pass

        if job.status not in {"done", "error"}:
            if returncode == 0 and (job.output_dir / "result.json").exists():
                job.result = json.loads(
                    (job.output_dir / "result.json").read_text(encoding="utf-8")
                )
                job.progress = 100
                job.stage = "分軌完成！"
                job.status = "done"
            else:
                tail = "\n".join(stderr_lines[-5:]) if stderr_lines else "未知錯誤"
                job.error = f"分軌引擎中斷（代碼 {returncode}）：{tail}"
                job.status = "error"
            job.finished_at = time.time()

    async def _cleanup_loop(self) -> None:
        while True:
            try:
                await asyncio.sleep(300)
                now = time.time()
                expired = [
                    jid
                    for jid, job in list(self.jobs.items())
                    if job.status in {"done", "error"}
                    and job.finished_at is not None
                    and (now - job.finished_at) > JOB_TTL_SECONDS
                ]
                for jid in expired:
                    self.delete_job(jid)
            except asyncio.CancelledError:
                break
            except Exception:
                pass
