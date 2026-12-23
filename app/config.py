import os
import shutil
import sys
from pathlib import Path

IS_FROZEN = bool(getattr(sys, "frozen", False))
BASE_DIR = Path(__file__).resolve().parent.parent
RESOURCE_DIR = Path(getattr(sys, "_MEIPASS", str(BASE_DIR)))
STATIC_DIR = RESOURCE_DIR / "static"
BUNDLED_MODELS_DIR = RESOURCE_DIR / "models"


def get_user_app_data_dir() -> Path:
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "Stem Studio"
    if sys.platform == "win32":
        local_app_data = os.environ.get("LOCALAPPDATA") or str(Path.home())
        return Path(local_app_data) / "Stem Studio"
    return Path.home() / ".local" / "share" / "stem-studio"


if os.environ.get("STEM_STUDIO_DATA_DIR"):
    DATA_DIR = Path(os.environ["STEM_STUDIO_DATA_DIR"])
elif IS_FROZEN:
    DATA_DIR = get_user_app_data_dir() / "data"
else:
    DATA_DIR = BASE_DIR / "data"

JOBS_DIR = DATA_DIR / "jobs"
JOBS_DIR.mkdir(parents=True, exist_ok=True)

if os.environ.get("TORCH_HOME"):
    MODELS_DIR = Path(os.environ["TORCH_HOME"])
elif IS_FROZEN:
    MODELS_DIR = get_user_app_data_dir() / "models"
else:
    MODELS_DIR = BASE_DIR / "models"


def ensure_bundled_models() -> Path:
    """Ensure pre-bundled Demucs checkpoints are available inside writable MODELS_DIR."""
    target_ckpts = MODELS_DIR / "hub" / "checkpoints"
    target_ckpts.mkdir(parents=True, exist_ok=True)

    bundled_ckpts = BUNDLED_MODELS_DIR / "hub" / "checkpoints"
    if bundled_ckpts.exists() and bundled_ckpts.resolve() != target_ckpts.resolve():
        for src in bundled_ckpts.glob("*.th"):
            dst = target_ckpts / src.name
            if dst.exists() or dst.is_symlink():
                continue
            try:
                dst.symlink_to(src)
            except OSError:
                shutil.copy2(src, dst)
    return MODELS_DIR


# Limits (configurable via environment variables for cloud hosting)
MAX_FILE_SIZE_MB = int(os.environ.get("MAX_FILE_SIZE_MB", "120" if IS_FROZEN else "60"))
MAX_DURATION_SECONDS = int(os.environ.get("MAX_DURATION_SECONDS", "900" if IS_FROZEN else "600"))
JOB_TTL_SECONDS = int(os.environ.get("JOB_TTL_SECONDS", "7200"))  # 2 hours
MAX_CONCURRENT_JOBS = int(os.environ.get("MAX_CONCURRENT_JOBS", "1"))
WAVEFORM_PEAKS_COUNT = 2400

ALLOWED_EXTENSIONS = {
    ".mp3", ".wav", ".flac", ".m4a", ".aac", ".ogg", ".opus", ".wma", ".webm", ".mp4"
}

MODES = {
    "6s": {
        "id": "6s",
        "label": "6 軌分離（完整樂團）",
        "description": "人聲、鼓組、貝斯、吉他、鋼琴、其他樂器",
        "model": "htdemucs_6s",
        "stems": ["vocals", "drums", "bass", "guitar", "piano", "other"],
    },
    "4s": {
        "id": "4s",
        "label": "4 軌分離（標準）",
        "description": "人聲、鼓組、貝斯、其他樂器",
        "model": "htdemucs",
        "stems": ["vocals", "drums", "bass", "other"],
    },
    "2s": {
        "id": "2s",
        "label": "2 軌分離（人聲 / 伴奏）",
        "description": "人聲、伴奏（適合練唱或卡拉 OK）",
        "model": "htdemucs",
        "stems": ["vocals", "accompaniment"],
    },
}

STEM_META = {
    "vocals": {
        "name": "vocals",
        "label": "人聲",
        "en": "Vocals",
        "color": "#f43f5e",
        "icon": "mic",
    },
    "drums": {
        "name": "drums",
        "label": "鼓組",
        "en": "Drums",
        "color": "#f59e0b",
        "icon": "drum",
    },
    "bass": {
        "name": "bass",
        "label": "貝斯",
        "en": "Bass",
        "color": "#6366f1",
        "icon": "bass",
    },
    "guitar": {
        "name": "guitar",
        "label": "吉他",
        "en": "Guitar",
        "color": "#10b981",
        "icon": "guitar",
    },
    "piano": {
        "name": "piano",
        "label": "鋼琴",
        "en": "Piano",
        "color": "#06b6d4",
        "icon": "piano",
    },
    "other": {
        "name": "other",
        "label": "其他樂器",
        "en": "Other",
        "color": "#a855f7",
        "icon": "other",
    },
    "accompaniment": {
        "name": "accompaniment",
        "label": "伴奏",
        "en": "Accompaniment",
        "color": "#14b8a6",
        "icon": "accompaniment",
    },
}
