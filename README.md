---
title: Stem Studio
emoji: 🎸
colorFrom: indigo
colorTo: cyan
sdk: docker
app_port: 7860
pinned: false
---

# Stem Studio — AI 6 軌音樂分軌教學工具

專為音樂教學與學生練習打造的跨平台網頁分軌工具（Mac / Windows 瀏覽器免安裝即開即用）。

## 功能特色

- **AI 6 軌分離（預設）**：人聲（Vocals）、鼓組（Drums）、貝斯（Bass）、吉他（Guitar）、鋼琴（Piano）、其他樂器（Other），亦可切換 4 軌或 2 軌（人聲／伴奏）。
- **快速下載**：支援一鍵打包下載全部音軌（`.zip`）或單獨下載任一音軌（MP3 192kbps / WAV 無損）。
- **多軌互動教學播放器**：
  - 各軌獨立調整音量、**靜音（M）**、**獨奏（S）**
  - **變速不變調**（0.5x – 1.5x，方便抓歌與慢練）
  - **Logic Pro 風格波形操作（Mac 支援 `⌘` / Windows 支援 `Ctrl`）**：
    - `⌘ / Ctrl + 滾輪`：以滑鼠位置為中心放大／縮小波形（`Shift + 滾輪` 或觸控板橫向捲動可左右平移）
    - `⌘ / Ctrl + 滑鼠點擊`：設定定點重播標記並立即播放（按 `Space` 暫停再播都會回到該點重複播放）
    - `⌘ / Ctrl + 滑鼠拖曳`：拖曳選取區間並自動開啟 A-B 循環播放
  - **快速練習預設**（去人聲練唱、去吉他伴奏、只聽吉他抓歌、去鼓練習等）
  - 鍵盤快捷鍵支援（`Space` 播放/暫停、`Esc` 清除定點/循環、`←`/`→` ±5 秒、`[`/`]` 設 A/B 點、`L` 切換循環、`1`–`6` 靜音切換）

---

## 如何免費部署到 Hugging Face Spaces 分享給學生

只要 3 個步驟，就能產生一個專屬網址（例如 `https://huggingface.co/spaces/你的帳號/stem-studio`），無論 Mac 或 Windows 學生點網址就能直接使用：

1. **建立 Space**：
   - 前往 [Hugging Face Spaces](https://huggingface.co/new-space) 登入（可免費註冊）。
   - **Space name**：填入例如 `stem-studio`。
   - **Select the Space SDK**：選擇 **Docker**（Blank）。
   - **Space hardware**：先選免費的 **CPU basic (2 vCPU · 16 GB RAM)**（之後若想秒速分軌，也可隨時升級 GPU）。
   - **Visibility**：選 **Public**（讓學生免登入就能開啟）。
   - 按下 **Create Space**。
2. **上傳專案檔案**：
   - 在新建的 Space 頁面點選 **Files** → **Add file** → **Upload files**（或用 `git push`）。
   - 將本資料夾內的 `Dockerfile`、`requirements.txt`、`README.md`、`app/`、`static/` 上傳並 Commit。
3. **等待建置完成並分享網址**：
   - Hugging Face 會自動建置 Docker（首次約需 3–5 分鐘），狀態變成 **Running** 後即可打開網址並分享給學生！

> **運算速度參考**：
> - 免費 CPU Space：一首 3 分鐘的歌約需 1.5–3 分鐘完成 6 軌分離（排隊機制已內建，多位學生同時用不會當機）。
> - 若在課堂上需要極速處理，也可將 Space 硬體暫時切換為 **T4 small GPU**（一首歌約 10–15 秒），下課後再切回免費 CPU。

---

## 本機啟動方式（Mac / Windows 皆適用）

```bash
# 1. 建立虛擬環境並安裝套件
python3 -m venv .venv
source .venv/bin/activate   # Windows 請用：.venv\Scripts\activate
pip install -r requirements.txt

# 2. 啟動伺服器
uvicorn app.main:app --host 0.0.0.0 --port 7860
```

Mac 也可直接執行：

```bash
chmod +x start.sh
./start.sh
```

啟動後在瀏覽器開啟 `http://localhost:7860`。若與學生在同一個教室 Wi-Fi，學生也可直接連 `http://你的區網IP:7860` 使用你這台 Apple Silicon Mac 的 GPU 加速分軌！
