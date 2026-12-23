#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

PYTHON="${ROOT_DIR}/.venv/bin/python"
PYINSTALLER="${ROOT_DIR}/.venv/bin/pyinstaller"

ARCH="$(uname -m)"
if [ "$ARCH" = "arm64" ]; then
  ARCH_TAG="AppleSilicon"
else
  ARCH_TAG="Intel"
fi

echo "==> 1/4 產生 App 圖示..."
"$PYTHON" packaging/make_icons.py

echo "==> 2/4 使用 PyInstaller 封裝 Stem Studio.app..."
rm -rf build dist
export PYINSTALLER_CONFIG_DIR="${ROOT_DIR}/build/pyinstaller_cache"
mkdir -p "$PYINSTALLER_CONFIG_DIR"
"$PYINSTALLER" --noconfirm --clean packaging/stem_studio.spec

APP_PATH="${ROOT_DIR}/dist/Stem Studio.app"
if [ ! -d "$APP_PATH" ]; then
  echo "ERROR: 找不到 ${APP_PATH}"
  exit 1
fi

echo "==> 3/4 進行本機 Ad-hoc 簽章（確保 Apple Silicon 可正常執行）..."
codesign --force --deep --sign - "$APP_PATH"

echo "==> 4/4 建立拖曳安裝 DMG 映像檔..."
DMG_STAGE="${ROOT_DIR}/build/dmg_stage"
rm -rf "$DMG_STAGE"
mkdir -p "$DMG_STAGE"

cp -R "$APP_PATH" "${DMG_STAGE}/Stem Studio.app"
ln -s /Applications "${DMG_STAGE}/Applications"

cat > "${DMG_STAGE}/第一次打開說明.txt" << 'EOF'
Stem Studio — AI 6 軌音樂分軌教學工具（Mac 安裝與首次開啟說明）
================================================================

【安裝方式】
1. 將「Stem Studio.app」拖曳到旁邊的「Applications（應用程式）」資料夾中。

【首次打開若跳出「無法驗證開發者 / 無法打開」】
因為這是老師自製免費教學工具，沒有向 Apple 購買付費企業憑證，第一次打開 Mac 會先保護性擋住，只要做一次以下步驟即可永久正常開啟：

方法 A（最簡單）：
1. 打開「應用程式」資料夾，找到「Stem Studio」。
2. 在圖示上按「右鍵」（或按住 Control 點一下）→ 選「打開」→ 再按一次「打開」。

方法 B（macOS Sequoia / 新版系統）：
1. 雙擊後若跳出警告，先按「完成」。
2. 打開「系統設定」→「隱私權與安全性」→ 滑到最下方會看到「已阻擋 Stem Studio」→ 點「強制打開」並輸入開機密碼。

【使用方式】
- 雙擊「Stem Studio」後會自動在瀏覽器開啟分軌介面（完全離線、免網路、免費）。
- 支援 Logic Pro 風格快捷鍵：
  • ⌘ + 滾輪：放大／縮小波形
  • ⌘ + 點擊：設定定點重複播放（按 Space 暫停再播都會回到該點）
  • ⌘ + 拖曳：選取區間循環播放（按 Esc 取消）
  • 1–6 鍵：快速靜音各軌
EOF

DMG_OUT="${ROOT_DIR}/dist/Stem-Studio-Mac-${ARCH_TAG}.dmg"
rm -f "$DMG_OUT"
hdiutil create \
  -volname "Stem Studio" \
  -srcfolder "$DMG_STAGE" \
  -ov \
  -format UDZO \
  "$DMG_OUT"

echo "✅ 打包完成！安裝檔位置："
ls -lh "$DMG_OUT"
