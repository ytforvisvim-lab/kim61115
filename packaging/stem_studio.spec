# -*- mode: python ; coding: utf-8 -*-
"""Cross-platform PyInstaller spec for Stem Studio (macOS .app & Windows .exe)."""

import sys
from pathlib import Path
from PyInstaller.utils.hooks import collect_all, collect_data_files, collect_submodules

PROJECT_ROOT = Path(SPECPATH).resolve().parent
PACKAGING_DIR = Path(SPECPATH).resolve()

datas = [
    (str(PROJECT_ROOT / "static"), "static"),
]

# Bundle pre-downloaded offline AI models if present so students need zero internet!
models_dir = PROJECT_ROOT / "models" / "hub" / "checkpoints"
if models_dir.exists():
    for ckpt in models_dir.glob("*.th"):
        datas.append((str(ckpt), "models/hub/checkpoints"))

# Collect Demucs remote manifests (files.txt / *.yaml), imageio_ffmpeg static binary, and soundfile libs
datas += collect_data_files("demucs")
datas += collect_data_files("imageio_ffmpeg")

binaries = []
hiddenimports_extra = []
try:
    datas += collect_data_files("_soundfile_data")
except Exception:
    pass
try:
    sf_datas, sf_binaries, sf_hidden = collect_all("soundfile")
    datas += sf_datas
    binaries += list(sf_binaries)
    hiddenimports_extra += list(sf_hidden)
except Exception:
    pass

hiddenimports = (
    hiddenimports_extra
    + collect_submodules("uvicorn")
    + collect_submodules("demucs")
    + [
        "app",
        "app.config",
        "app.main",
        "app.pitch",
        "app.separator",
        "app.worker",
        "multipart",
        "python_multipart",
        "imageio_ffmpeg",
        "julius",
        "einops",
        "openunmix",
        "dora",
        "omegaconf",
        "yaml",
        "tqdm",
    ]
)

excludes = [
    "tkinter",
    "matplotlib",
    "scipy.spatial.cKDTree",
    "IPython",
    "jupyter",
    "notebook",
    "pytest",
]

a = Analysis(
    [str(PROJECT_ROOT / "desktop_launcher.py")],
    pathex=[str(PROJECT_ROOT)],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=excludes,
    noarchive=False,
)

pyz = PYZ(a.pure)

icon_path = None
if sys.platform == "darwin" and (PACKAGING_DIR / "icon.icns").exists():
    icon_path = str(PACKAGING_DIR / "icon.icns")
elif sys.platform == "win32" and (PACKAGING_DIR / "icon.ico").exists():
    icon_path = str(PACKAGING_DIR / "icon.ico")

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="Stem Studio",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=icon_path,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    upx_exclude=[],
    name="Stem Studio",
)

if sys.platform == "darwin":
    app = BUNDLE(
        coll,
        name="Stem Studio.app",
        icon=icon_path,
        bundle_identifier="com.stemstudio.app",
        info_plist={
            "CFBundleName": "Stem Studio",
            "CFBundleDisplayName": "Stem Studio",
            "CFBundleShortVersionString": "1.0.0",
            "CFBundleVersion": "1.0.0",
            "NSHighResolutionCapable": True,
            "LSUIElement": False,
        },
    )
