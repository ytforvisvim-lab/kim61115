(() => {
  "use strict";

  // DOM Elements
  const appTopbar = document.getElementById("appTopbar");
  const appFooter = document.getElementById("appFooter");
  const hardwareBadge = document.getElementById("hardwareBadge");
  const quitAppTopBtn = document.getElementById("quitAppTopBtn");
  const quitAppDawBtn = document.getElementById("quitAppDawBtn");
  const errorBanner = document.getElementById("errorBanner");
  const errorText = document.getElementById("errorText");
  const dismissErrorBtn = document.getElementById("dismissErrorBtn");

  // Upload View
  const uploadView = document.getElementById("uploadView");
  const dropZone = document.getElementById("dropZone");
  const fileInput = document.getElementById("fileInput");
  const dropPrompt = document.getElementById("dropPrompt");
  const selectedFileInfo = document.getElementById("selectedFileInfo");
  const selectedFileName = document.getElementById("selectedFileName");
  const selectedFileSize = document.getElementById("selectedFileSize");
  const changeFileBtn = document.getElementById("changeFileBtn");
  const maxSizeLabel = document.getElementById("maxSizeLabel");
  const maxDurationLabel = document.getElementById("maxDurationLabel");
  const startBtn = document.getElementById("startBtn");

  // Processing View
  const processingView = document.getElementById("processingView");
  const procTitle = document.getElementById("procTitle");
  const procStage = document.getElementById("procStage");
  const procQueue = document.getElementById("procQueue");
  const progressFill = document.getElementById("progressFill");
  const progressPercent = document.getElementById("progressPercent");
  const progressElapsed = document.getElementById("progressElapsed");

  // Studio View
  const studioView = document.getElementById("studioView");
  const studioModeBadge = document.getElementById("studioModeBadge");
  const studioDurationBadge = document.getElementById("studioDurationBadge");
  const studioFormatBadge = document.getElementById("studioFormatBadge");
  const studioSongTitle = document.getElementById("studioSongTitle");
  const downloadZipBtn = document.getElementById("downloadZipBtn");
  const downloadZipLabel = document.getElementById("downloadZipLabel");
  const newSongBtn = document.getElementById("newSongBtn");

  // Player Elements
  const audioLoadBanner = document.getElementById("audioLoadBanner");
  const audioLoadText = document.getElementById("audioLoadText");
  const masterTimelineBox = document.getElementById("masterTimelineBox");
  const masterCanvas = document.getElementById("masterCanvas");
  const loopRegionOverlay = document.getElementById("loopRegionOverlay");
  const overviewViewportBox = document.getElementById("overviewViewportBox");
  const overviewAnchorLine = document.getElementById("overviewAnchorLine");
  const masterPlayhead = document.getElementById("masterPlayhead");
  const currentTimeLabel = document.getElementById("currentTimeLabel");
  const totalTimeLabel = document.getElementById("totalTimeLabel");

  // Zoom & Marquee Anchor Elements
  const zoomOutBtn = document.getElementById("zoomOutBtn");
  const zoomInBtn = document.getElementById("zoomInBtn");
  const zoomValueLabel = document.getElementById("zoomValueLabel");
  const zoomResetBtn = document.getElementById("zoomResetBtn");
  const marqueeAnchorBadge = document.getElementById("marqueeAnchorBadge");
  const marqueeAnchorText = document.getElementById("marqueeAnchorText");
  const clearAnchorBtn = document.getElementById("clearAnchorBtn");
  const loopBadge = document.getElementById("loopBadge");
  const loopBadgeText = document.getElementById("loopBadgeText");
  const clearLoopBadgeBtn = document.getElementById("clearLoopBadgeBtn");
  const zoomRulerBox = document.getElementById("zoomRulerBox");
  const zoomRulerCanvas = document.getElementById("zoomRulerCanvas");
  const marqueeModeIndicator = document.getElementById("marqueeModeIndicator");
  const mixerCard = document.querySelector(".mixer-card");
  const waveHeightButtons = Array.from(document.querySelectorAll("[data-wave-height]"));

  const restartBtn = document.getElementById("restartBtn");
  const back5Btn = document.getElementById("back5Btn");
  const playPauseBtn = document.getElementById("playPauseBtn");
  const fwd5Btn = document.getElementById("fwd5Btn");
  const iconPlay = document.getElementById("iconPlay");
  const iconPause = document.getElementById("iconPause");

  const speedValueLabel = document.getElementById("speedValueLabel");
  const speedSlider = document.getElementById("speedSlider");
  const preservePitchCheck = document.getElementById("preservePitchCheck");
  const speedPresetButtons = Array.from(document.querySelectorAll("[data-speed]"));

  // Key Transpose (Semitone) Elements
  const keyDownBtn = document.getElementById("keyDownBtn");
  const keyResetBtn = document.getElementById("keyResetBtn");
  const keyUpBtn = document.getElementById("keyUpBtn");

  // Master Volume & Logic Memo Elements
  const masterMuteBtn = document.getElementById("masterMuteBtn");
  const iconVolOn = document.getElementById("iconVolOn");
  const iconVolOff = document.getElementById("iconVolOff");
  const masterVolumeSlider = document.getElementById("masterVolumeSlider");
  const masterVolumePct = document.getElementById("masterVolumePct");

  const memoToggleBtn = document.getElementById("memoToggleBtn");
  const memoDrawer = document.getElementById("memoDrawer");
  const memoTabProject = document.getElementById("memoTabProject");
  const memoTabTrack = document.getElementById("memoTabTrack");
  const memoInsertTimeBtn = document.getElementById("memoInsertTimeBtn");
  const memoExportBtn = document.getElementById("memoExportBtn");
  const memoTrackPicker = document.getElementById("memoTrackPicker");
  const memoTextarea = document.getElementById("memoTextarea");
  const memoSaveStatus = document.getElementById("memoSaveStatus");

  const stemLanes = document.getElementById("stemLanes");

  // App State
  let selectedFile = null;
  let currentJobId = null;
  let pollTimer = null;
  let elapsedTimer = null;
  let processStartTime = 0;

  // Player State
  const player = {
    ready: false,
    isPlaying: false,
    duration: 0,
    currentTime: 0,
    playbackRate: 1.0,
    preservesPitch: true,
    semitones: 0,
    pendingSemitones: 0,
    pitchCache: {},      // { [semitone]: { [stemName]: blobUrl } }
    zipMetaCache: {},    // { [semitone]: { zip_size_bytes } }
    transposeTimer: null,
    transposeSeq: 0,
    masterVolume: 1.0,
    masterMuted: false,
    songTitle: "",
    loopA: null,
    loopB: null,
    loopEnabled: false,
    // Logic Pro-style Zoom & Marquee State
    zoom: 1.0,
    viewStart: 0.0,
    marqueeAnchor: null, // Single point for repeated play (Cmd/Ctrl + Click)
    marqueeDrag: null,   // Active drag state: { startX, startTime, currentTime, moved, isOverview, el }
    panDrag: null,       // Dragging overview viewport box
    scrubDrag: null,     // Normal scrubbing drag
    masterPeaks: [],
    stems: [],
    rafId: null,
  };

  // Utilities
  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function showError(msg) {
    errorText.textContent = msg;
    errorBanner.classList.remove("hidden");
  }

  function hideError() {
    errorBanner.classList.add("hidden");
  }

  function formatBytes(bytes) {
    if (!bytes && bytes !== 0) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatTime(sec, withTenth = true) {
    if (!Number.isFinite(sec) || sec < 0) sec = 0;
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    const secs = Math.floor(rem);
    const base = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    if (!withTenth) return base;
    const tenth = Math.floor((rem - secs) * 10);
    return `${base}.${tenth}`;
  }

  function switchView(viewName) {
    uploadView.classList.toggle("hidden", viewName !== "upload");
    processingView.classList.toggle("hidden", viewName !== "processing");
    studioView.classList.toggle("hidden", viewName !== "studio");
    // Full-bleed Logic Pro DAW shell in studio view
    const isStudio = viewName === "studio";
    if (appTopbar) appTopbar.classList.toggle("hidden", isStudio);
    if (appFooter) appFooter.classList.toggle("hidden", isStudio);
  }

  function getStemIconSvg(icon) {
    switch (icon) {
      case "mic":
        return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>';
      case "drum":
        return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="8" rx="8" ry="4"/><path d="M4 8v8c0 2.2 3.6 4 8 4s8-1.8 8-4V8"/></svg>';
      case "bass":
        return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="16" r="4"/><path d="M11 13l8-8"/><path d="M16 4l4 4"/></svg>';
      case "guitar":
        return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11.9 12.1a5 5 0 1 0 0 7.1 5 5 0 0 0 0-7.1z"/><path d="M14.5 9.5L20 4"/><path d="M17 3l4 4"/></svg>';
      case "piano":
        return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><line x1="9" y1="5" x2="9" y2="19"/><line x1="15" y1="5" x2="15" y2="19"/><rect x="7" y="5" width="4" height="8" fill="currentColor"/><rect x="13" y="5" width="4" height="8" fill="currentColor"/></svg>';
      default:
        return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="4" y1="10" x2="4" y2="14"/><line x1="8" y1="6" x2="8" y2="18"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="16" y1="7" x2="16" y2="17"/><line x1="20" y1="10" x2="20" y2="14"/></svg>';
    }
  }

  // Zoom Helpers
  function getMaxZoom() {
    if (player.duration <= 0) return 16;
    return clamp(Math.ceil(player.duration / 3), 12, 40);
  }

  function getViewDuration() {
    if (player.duration <= 0) return 0;
    return player.duration / Math.max(1, player.zoom);
  }

  function clampViewStart(start) {
    const maxStart = Math.max(0, player.duration - getViewDuration());
    return clamp(start, 0, maxStart);
  }

  function updateZoomUI() {
    zoomValueLabel.textContent = `${player.zoom.toFixed(1)}x`;
    zoomResetBtn.classList.toggle("hidden", player.zoom <= 1.01);

    if (player.zoom > 1.01 && player.duration > 0) {
      const leftPct = (player.viewStart / player.duration) * 100;
      const widthPct = (getViewDuration() / player.duration) * 100;
      overviewViewportBox.style.left = `${leftPct}%`;
      overviewViewportBox.style.width = `${Math.max(1.5, widthPct)}%`;
      overviewViewportBox.classList.remove("hidden");
    } else {
      overviewViewportBox.classList.add("hidden");
    }
  }

  function setZoomAt(newZoom, anchorRatio = 0.5, explicitAnchorTime = null) {
    if (player.duration <= 0) return;
    const clampedZoom = clamp(newZoom, 1.0, getMaxZoom());
    const oldViewDur = getViewDuration();
    const anchorTime =
      explicitAnchorTime !== null
        ? clamp(explicitAnchorTime, 0, player.duration)
        : player.viewStart + clamp(anchorRatio, 0, 1) * oldViewDur;

    player.zoom = clampedZoom < 1.02 ? 1.0 : clampedZoom;
    const newViewDur = getViewDuration();

    if (player.zoom <= 1.0) {
      player.viewStart = 0;
    } else {
      player.viewStart = clampViewStart(anchorTime - clamp(anchorRatio, 0, 1) * newViewDur);
    }

    updateZoomUI();
    drawAllWaveforms();
  }

  function ensureTimeVisible(timeSec, edgeMarginRatio = 0.12) {
    if (player.zoom <= 1.01 || player.duration <= 0) return;
    const viewDur = getViewDuration();
    const viewEnd = player.viewStart + viewDur;
    if (timeSec < player.viewStart || timeSec > viewEnd) {
      player.viewStart = clampViewStart(timeSec - viewDur * edgeMarginRatio);
      updateZoomUI();
    }
  }

  function updateAnchorDisplay() {
    if (player.marqueeAnchor !== null && player.duration > 0) {
      marqueeAnchorText.textContent = `定點 ${formatTime(player.marqueeAnchor)}`;
      marqueeAnchorBadge.classList.remove("hidden");
      const pct = (player.marqueeAnchor / player.duration) * 100;
      overviewAnchorLine.style.left = `${clamp(pct, 0, 100)}%`;
      overviewAnchorLine.classList.remove("hidden");
    } else {
      marqueeAnchorBadge.classList.add("hidden");
      overviewAnchorLine.classList.add("hidden");
    }
    drawAllWaveforms();
  }

  // Load Server Info
  async function loadServerInfo() {
    try {
      const res = await fetch("/api/info");
      if (!res.ok) return;
      const data = await res.json();
      hardwareBadge.textContent = `運算裝置：${data.hardware}`;
      maxSizeLabel.textContent = String(data.max_file_size_mb);
      maxDurationLabel.textContent = String(Math.round(data.max_duration_seconds / 60));
      if (data.is_desktop) {
        if (quitAppTopBtn) quitAppTopBtn.classList.remove("hidden");
        if (quitAppDawBtn) quitAppDawBtn.classList.remove("hidden");
      }
    } catch {
      hardwareBadge.textContent = "本機 / 雲端就緒";
    }
  }

  // Radio Card Styling
  function bindRadioCards(selector) {
    const cards = Array.from(document.querySelectorAll(selector));
    cards.forEach((card) => {
      const input = card.querySelector("input[type='radio']");
      input.addEventListener("change", () => {
        cards.forEach((c) => c.classList.toggle("active", c.querySelector("input").checked));
      });
    });
  }

  // File Selection
  function setFile(file) {
    if (!file) return;
    hideError();
    selectedFile = file;
    selectedFileName.textContent = file.name;
    selectedFileSize.textContent = formatBytes(file.size);
    dropPrompt.classList.add("hidden");
    selectedFileInfo.classList.remove("hidden");
    dropZone.classList.add("has-file");
    startBtn.disabled = false;
  }

  dropZone.addEventListener("click", (e) => {
    if (e.target === changeFileBtn) return;
    fileInput.click();
  });

  dropZone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });

  changeFileBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    fileInput.click();
  });

  fileInput.addEventListener("change", () => {
    if (fileInput.files && fileInput.files[0]) {
      setFile(fileInput.files[0]);
    }
  });

  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("drag-over");
  });

  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("drag-over");
  });

  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("drag-over");
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setFile(e.dataTransfer.files[0]);
    }
  });

  dismissErrorBtn.addEventListener("click", hideError);

  async function quitDesktopApp() {
    if (!confirm("確定要關閉 Stem Studio 嗎？")) return;
    resetPlayer();
    try {
      await fetch("/api/shutdown", { method: "POST" });
    } catch {}
    document.body.innerHTML =
      '<div style="min-height:100vh;display:grid;place-items:center;background:#1e1e20;color:#ececef;font-family:-apple-system,BlinkMacSystemFont,PingFang TC,sans-serif;text-align:center;padding:24px;"><div><h2 style="margin-bottom:8px;">Stem Studio 已安全關閉</h2><p style="color:#a6a6ad;font-size:0.92rem;">你現在可以關閉這個瀏覽器分頁。</p></div></div>';
  }
  if (quitAppTopBtn) quitAppTopBtn.addEventListener("click", quitDesktopApp);
  if (quitAppDawBtn) quitAppDawBtn.addEventListener("click", quitDesktopApp);

  // Start Separation Job
  startBtn.addEventListener("click", async () => {
    if (!selectedFile) return;
    hideError();

    const mode = document.querySelector("input[name='mode']:checked")?.value || "6s";
    const downloadFormat =
      document.querySelector("input[name='downloadFormat']:checked")?.value || "mp3";
    const quality = document.querySelector("input[name='quality']:checked")?.value || "fast";

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("mode", mode);
    formData.append("download_format", downloadFormat);
    formData.append("quality", quality);

    switchView("processing");
    procTitle.textContent = selectedFile.name;
    procStage.textContent = "正在上傳音檔到伺服器...";
    procQueue.classList.add("hidden");
    progressFill.style.width = "3%";
    progressPercent.textContent = "3%";
    processStartTime = Date.now();
    progressElapsed.textContent = "已耗時 0 秒";

    clearInterval(elapsedTimer);
    elapsedTimer = setInterval(() => {
      const secs = Math.floor((Date.now() - processStartTime) / 1000);
      progressElapsed.textContent = `已耗時 ${secs} 秒`;
    }, 500);

    try {
      const res = await fetch("/api/separate", {
        method: "POST",
        body: formData,
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.detail || "上傳失敗，請確認檔案格式與大小。");
      }
      currentJobId = payload.job_id;
      // Instant cache hit -> jump straight to Studio!
      if (payload.status === "done" && payload.result) {
        clearInterval(elapsedTimer);
        await openStudio(currentJobId, payload.result);
        return;
      }
      startPolling(currentJobId);
    } catch (err) {
      clearInterval(elapsedTimer);
      switchView("upload");
      showError(err.message || "上傳音檔時發生錯誤。");
    }
  });

  function startPolling(jobId) {
    clearInterval(pollTimer);
    const pollOnce = async () => {
      try {
        const res = await fetch(`/api/jobs/${jobId}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.detail || "無法取得處理狀態。");
        }

        const pct = clamp(data.progress || 0, 3, 100);
        progressFill.style.width = `${pct}%`;
        progressPercent.textContent = `${pct}%`;
        procStage.textContent = data.stage || "處理中...";

        if (data.status === "queued" && data.queue_position > 0) {
          procQueue.textContent = `目前有其他同學正在分軌，排隊順位：第 ${data.queue_position} 位`;
          procQueue.classList.remove("hidden");
        } else {
          procQueue.classList.add("hidden");
        }

        if (data.status === "done" && data.result) {
          clearInterval(pollTimer);
          clearInterval(elapsedTimer);
          await openStudio(jobId, data.result);
        } else if (data.status === "error") {
          clearInterval(pollTimer);
          clearInterval(elapsedTimer);
          switchView("upload");
          showError(data.error || "分軌處理失敗，請嘗試其他音檔。");
        }
      } catch (err) {
        clearInterval(pollTimer);
        clearInterval(elapsedTimer);
        switchView("upload");
        showError(err.message || "連線中斷，請重新嘗試。");
      }
    };

    pollOnce();
    pollTimer = setInterval(pollOnce, 450);
  }

  // Cleanup Audio Player Resources
  function resetPlayer() {
    if (player.rafId) {
      cancelAnimationFrame(player.rafId);
      player.rafId = null;
    }
    if (player.transposeTimer) {
      clearTimeout(player.transposeTimer);
      player.transposeTimer = null;
    }
    player.transposeSeq += 1;

    const revoked = new Set();
    Object.values(player.pitchCache || {}).forEach((stemMap) => {
      Object.values(stemMap || {}).forEach((url) => {
        if (url && !revoked.has(url)) {
          revoked.add(url);
          URL.revokeObjectURL(url);
        }
      });
    });
    player.stems.forEach((s) => {
      try {
        s.audio.pause();
        s.audio.src = "";
      } catch {}
      if (s.blobUrl && !revoked.has(s.blobUrl)) {
        revoked.add(s.blobUrl);
        URL.revokeObjectURL(s.blobUrl);
      }
    });
    player.stems = [];
    player.pitchCache = {};
    player.zipMetaCache = {};
    player.semitones = 0;
    player.pendingSemitones = 0;
    player.ready = false;
    player.isPlaying = false;
    player.duration = 0;
    player.currentTime = 0;
    player.playbackRate = 1.0;
    player.preservesPitch = true;
    player.loopA = null;
    player.loopB = null;
    player.loopEnabled = false;
    player.zoom = 1.0;
    player.viewStart = 0.0;
    player.marqueeAnchor = null;
    player.marqueeDrag = null;
    player.panDrag = null;
    player.scrubDrag = null;
    player.masterPeaks = [];

    playPauseBtn.disabled = true;
    updatePlayIcon();
    setSpeed(1.0);
    updateKeyUI(0);
    preservePitchCheck.checked = true;
    updateZoomUI();
    updateAnchorDisplay();
    updateABDisplay();
  }

  // Shared Interactive Surface Binding (Wheel Zoom/Pan + Cmd/Ctrl Click/Drag + Normal Scrub)
  function getTimeFromClientX(el, clientX, isOverview) {
    const rect = el.getBoundingClientRect();
    const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    if (isOverview) {
      return { ratio, time: ratio * player.duration };
    }
    return { ratio, time: player.viewStart + ratio * getViewDuration() };
  }

  let modKeyHeld = false;

  function setModKeyHeld(active) {
    modKeyHeld = Boolean(active);
    document.body.classList.toggle("marquee-mod-active", modKeyHeld);
    if (marqueeModeIndicator) {
      marqueeModeIndicator.textContent = modKeyHeld
        ? "⌘ Marquee 啟用中"
        : "按住 ⌘ / Ctrl 啟用 Marquee";
    }
  }

  function normalizeWheelDelta(e) {
    let dy = e.deltaY;
    if (Math.abs(dy) < 0.01 && Math.abs(e.deltaX) > 0) {
      dy = e.deltaX;
    }
    if (e.deltaMode === 1) dy *= 28; // DOM_DELTA_LINE
    else if (e.deltaMode === 2) dy *= 120; // DOM_DELTA_PAGE
    return clamp(dy, -150, 150);
  }

  function handleZoomWheel(e, el, isOverview) {
    if (player.duration <= 0) return;

    const isZoomMod = e.metaKey || e.ctrlKey || e.altKey || modKeyHeld;
    if (isZoomMod) {
      e.preventDefault();
      e.stopPropagation();
      const { ratio, time } = getTimeFromClientX(el, e.clientX, isOverview);
      const dy = normalizeWheelDelta(e);
      if (Math.abs(dy) < 0.01) return;
      const factor = Math.exp(-dy * 0.011);
      if (isOverview) {
        setZoomAt(player.zoom * factor, 0.5, time);
      } else {
        setZoomAt(player.zoom * factor, ratio, null);
      }
      return;
    }

    if (player.zoom > 1.01) {
      const isHorizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (isHorizontal || e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        let delta = e.shiftKey && Math.abs(e.deltaX) < 1 ? e.deltaY : e.deltaX;
        if (e.deltaMode === 1) delta *= 28;
        const rect = el.getBoundingClientRect();
        const panSec = (delta / Math.max(1, rect.width)) * getViewDuration() * 1.1;
        player.viewStart = clampViewStart(player.viewStart + panSec);
        updateZoomUI();
        drawAllWaveforms();
      }
    }
  }

  function bindInteractiveWaveform(el, isOverview) {
    // 1. Wheel: Cmd/Ctrl/Option + Wheel = Zoom around cursor; Shift+Wheel or Trackpad deltaX = Pan
    el.addEventListener("wheel", (e) => handleZoomWheel(e, el, isOverview), { passive: false });

    // Prevent macOS Ctrl+Click context menu from hijacking Marquee click/drag
    el.addEventListener("contextmenu", (e) => {
      if (e.metaKey || e.ctrlKey || modKeyHeld) {
        e.preventDefault();
      }
    });

    // 2. Pointer Down: Cmd/Ctrl => Logic Pro Marquee (Click = Repeat Point, Drag = Cycle Loop); Normal => Scrub
    el.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || !player.ready || player.duration <= 0) return;

      const isMarquee = Boolean(e.metaKey || e.ctrlKey || modKeyHeld);

      // If user clicked the draggable overview viewport box without Cmd/Ctrl, let viewport pan handler take it
      if (isOverview && e.target === overviewViewportBox && !isMarquee) {
        return;
      }

      const { time } = getTimeFromClientX(el, e.clientX, isOverview);

      // Logic Pro: clicking the Cycle bar in the top lane of the Time Ruler toggles between Yellow (ON) & Grey (OFF)
      if (
        !isMarquee &&
        el === zoomRulerBox &&
        player.loopA !== null &&
        player.loopB !== null &&
        player.loopB > player.loopA + 0.08
      ) {
        const rect = el.getBoundingClientRect();
        const localY = e.clientY - rect.top;
        if (localY <= rect.height * 0.48 && time >= player.loopA && time <= player.loopB) {
          e.preventDefault();
          toggleABLoop();
          return;
        }
      }

      if (isMarquee) {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        player.marqueeDrag = {
          el,
          isOverview,
          startX: e.clientX,
          startTime: time,
          currentTime: time,
          moved: false,
        };
        drawAllWaveforms();
        return;
      }

      // Normal click/scrub clears single-point marquee anchor (matches Logic Pro behavior)
      if (player.marqueeAnchor !== null) {
        player.marqueeAnchor = null;
        updateAnchorDisplay();
      }

      el.setPointerCapture(e.pointerId);
      player.scrubDrag = { el, isOverview };
      seekAll(time);
      if (isOverview) {
        ensureTimeVisible(time, 0.5);
      }
    });

    el.addEventListener("pointermove", (e) => {
      if (player.marqueeDrag && player.marqueeDrag.el === el) {
        const { time } = getTimeFromClientX(el, e.clientX, isOverview);
        player.marqueeDrag.currentTime = time;
        if (Math.abs(e.clientX - player.marqueeDrag.startX) > 5) {
          player.marqueeDrag.moved = true;
        }
        if (player.marqueeDrag.moved) {
          const tA = Math.min(player.marqueeDrag.startTime, time);
          const tB = Math.max(player.marqueeDrag.startTime, time);
          loopBadgeText.textContent = `選取中 ${formatTime(tA)} – ${formatTime(tB)}`;
          loopBadge.classList.remove("hidden");
        }
        drawAllWaveforms();
        return;
      }

      if (player.scrubDrag && player.scrubDrag.el === el) {
        const { time } = getTimeFromClientX(el, e.clientX, isOverview);
        seekAll(time);
        if (isOverview) {
          ensureTimeVisible(time, 0.5);
        }
      }
    });

    const finishPointer = (e) => {
      if (player.marqueeDrag && player.marqueeDrag.el === el) {
        const drag = player.marqueeDrag;
        player.marqueeDrag = null;
        try {
          el.releasePointerCapture(e.pointerId);
        } catch {}

        const tA = Math.min(drag.startTime, drag.currentTime);
        const tB = Math.max(drag.startTime, drag.currentTime);

        if (drag.moved && tB - tA >= 0.08) {
          // Logic Pro Cmd/Ctrl + Drag -> Set Cycle Loop & immediately loop-play!
          player.marqueeAnchor = null;
          player.loopA = tA;
          player.loopB = tB;
          player.loopEnabled = true;
          updateAnchorDisplay();
          updateABDisplay();
          seekAll(tA);
          playAll();
        } else {
          // Logic Pro Cmd/Ctrl + Click -> Place Marquee Repeat Point WITHOUT auto-playing (press Space to play)
          if (player.isPlaying) {
            pauseAll();
          }
          player.marqueeAnchor = drag.startTime;
          player.loopEnabled = false;
          updateAnchorDisplay();
          updateABDisplay();
          seekAll(player.marqueeAnchor);
        }
        return;
      }

      if (player.scrubDrag && player.scrubDrag.el === el) {
        player.scrubDrag = null;
        try {
          el.releasePointerCapture(e.pointerId);
        } catch {}
      }
    };

    el.addEventListener("pointerup", finishPointer);
    el.addEventListener("pointercancel", finishPointer);
  }

  // Draggable Overview Viewport Box (Pan while zoomed)
  overviewViewportBox.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || player.zoom <= 1.01) return;
    e.stopPropagation();
    e.preventDefault();
    overviewViewportBox.setPointerCapture(e.pointerId);
    player.panDrag = {
      startX: e.clientX,
      origViewStart: player.viewStart,
    };
  });

  overviewViewportBox.addEventListener("pointermove", (e) => {
    if (!player.panDrag) return;
    const rect = masterTimelineBox.getBoundingClientRect();
    const dx = e.clientX - player.panDrag.startX;
    const dt = (dx / Math.max(1, rect.width)) * player.duration;
    player.viewStart = clampViewStart(player.panDrag.origViewStart + dt);
    updateZoomUI();
    drawAllWaveforms();
  });

  const endPanDrag = (e) => {
    if (!player.panDrag) return;
    player.panDrag = null;
    try {
      overviewViewportBox.releasePointerCapture(e.pointerId);
    } catch {}
  };
  overviewViewportBox.addEventListener("pointerup", endPanDrag);
  overviewViewportBox.addEventListener("pointercancel", endPanDrag);

  // Open Studio View with Job Result
  async function openStudio(jobId, result) {
    resetPlayer();
    switchView("studio");

    player.duration = result.duration || 0;
    player.masterPeaks = result.master_peaks || [];
    player.songTitle = result.title || "未命名歌曲";

    studioSongTitle.textContent = player.songTitle;
    studioModeBadge.textContent = result.mode_label || "分軌結果";
    studioDurationBadge.textContent = formatTime(player.duration, false);
    studioFormatBadge.textContent = (result.download_format || "mp3").toUpperCase();

    initMemoForSong(player.songTitle, result.stems || []);

    player.zipMetaCache[0] = { zip_size_bytes: result.zip_size_bytes };
    updateDownloadLinksForKey(jobId, 0);

    currentTimeLabel.textContent = formatTime(0);
    totalTimeLabel.textContent = formatTime(player.duration);

    // Build Stem Lanes UI
    stemLanes.innerHTML = "";
    result.stems.forEach((stem, idx) => {
      const lane = document.createElement("div");
      lane.className = "stem-lane";
      lane.style.setProperty("--stem-color", stem.color);

      const dlUrl = `/api/jobs/${jobId}/stems/${stem.name}?download=1`;

      lane.innerHTML = `
        <div class="stem-info-col">
          <div class="stem-gutter" title="按鍵盤 ${idx + 1} 切換靜音">${idx + 1}</div>
          <div class="stem-header-body">
            <div class="stem-top-row">
              <div class="stem-name-group">
                <span class="stem-icon-box">${getStemIconSvg(stem.icon)}</span>
                <div class="stem-title-stack">
                  <span class="stem-label">${stem.label}</span>
                  <span class="stem-en">${stem.en}</span>
                </div>
              </div>
              <a class="stem-dl-btn" href="${dlUrl}" download="${stem.download_filename}" title="下載 ${stem.label} (${stem.download_format.toUpperCase()})">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
              </a>
            </div>
            <div class="stem-controls-row">
              <div class="ms-group">
                <button type="button" class="ms-btn mute-btn" title="靜音 (Mute)">M</button>
                <button type="button" class="ms-btn solo-btn" title="獨奏 (Solo)">S</button>
              </div>
              <div class="volume-row">
                <input type="range" class="volume-slider" min="0" max="1" step="0.01" value="1" aria-label="${stem.label}音量" />
                <span class="volume-pct">100%</span>
              </div>
            </div>
          </div>
        </div>
        <div class="stem-wave-wrap" title="點擊跳轉・⌘+滾輪縮放・⌘+點擊定點重播・⌘+拖曳循環播放">
          <canvas></canvas>
        </div>
      `;

      stemLanes.appendChild(lane);

      const audio = new Audio();
      audio.preload = "auto";
      applyPitchSettings(audio);

      const muteBtn = lane.querySelector(".mute-btn");
      const soloBtn = lane.querySelector(".solo-btn");
      const volSlider = lane.querySelector(".volume-slider");
      const volPct = lane.querySelector(".volume-pct");
      const waveWrap = lane.querySelector(".stem-wave-wrap");
      const canvas = waveWrap.querySelector("canvas");
      const dlBtn = lane.querySelector(".stem-dl-btn");

      const stemObj = {
        meta: stem,
        audio,
        blobUrl: null,
        volume: 1.0,
        muted: false,
        solo: false,
        laneEl: lane,
        muteBtn,
        soloBtn,
        volSlider,
        volPct,
        waveWrap,
        canvas,
        dlBtn,
      };

      muteBtn.addEventListener("click", () => {
        stemObj.muted = !stemObj.muted;
        if (stemObj.muted) stemObj.solo = false;
        applyMixState();
      });

      soloBtn.addEventListener("click", () => {
        stemObj.solo = !stemObj.solo;
        if (stemObj.solo) stemObj.muted = false;
        applyMixState();
      });

      volSlider.addEventListener("input", () => {
        stemObj.volume = parseFloat(volSlider.value);
        volPct.textContent = `${Math.round(stemObj.volume * 100)}%`;
        applyMixState();
      });

      // Bind Logic Pro zoom + Marquee click/drag + scrub on every stem lane!
      bindInteractiveWaveform(waveWrap, false);

      player.stems.push(stemObj);
    });

    updateZoomUI();
    requestAnimationFrame(() => drawAllWaveforms());

    // Preload all MP3 stems into Blob URLs for sample-tight synced seeking & looping
    audioLoadBanner.classList.remove("hidden");
    let loadedCount = 0;
    const totalCount = player.stems.length;
    audioLoadText.textContent = `正在載入多軌音訊至播放器（0 / ${totalCount}）...`;

    try {
      player.pitchCache[0] = {};
      await Promise.all(
        player.stems.map(async (s) => {
          const playUrl = `/api/jobs/${jobId}/stems/${s.meta.name}`;
          const resp = await fetch(playUrl);
          if (!resp.ok) throw new Error(`無法載入音軌：${s.meta.label}`);
          const blob = await resp.blob();
          s.blobUrl = URL.createObjectURL(blob);
          player.pitchCache[0][s.meta.name] = s.blobUrl;

          await loadAudioBlobIntoElement(s.audio, s.blobUrl, s.meta.label);

          loadedCount += 1;
          audioLoadText.textContent = `正在載入多軌音訊至播放器（${loadedCount} / ${totalCount}）...`;
        })
      );

      const masterDur = player.stems[0]?.audio.duration;
      if (Number.isFinite(masterDur) && masterDur > 0) {
        player.duration = masterDur;
        totalTimeLabel.textContent = formatTime(player.duration);
        studioDurationBadge.textContent = formatTime(player.duration, false);
      }

      player.stems[0].audio.addEventListener("ended", () => {
        if (player.loopEnabled && player.loopA !== null && player.loopB !== null) {
          seekAll(player.loopA);
          playAll();
        } else if (player.marqueeAnchor !== null) {
          pauseAll();
          seekAll(player.marqueeAnchor);
        } else {
          pauseAll();
          seekAll(0);
        }
      });

      player.ready = true;
      playPauseBtn.disabled = false;
      audioLoadBanner.classList.add("hidden");
      applyMixState();
      updateZoomUI();
      drawAllWaveforms();
    } catch (err) {
      audioLoadBanner.classList.add("hidden");
      showError(`${err.message}（你仍可直接使用上方按鈕下載分軌檔案。）`);
    }
  }

  function loadAudioBlobIntoElement(audio, blobUrl, label) {
    return new Promise((resolve, reject) => {
      const onReady = () => {
        audio.removeEventListener("loadeddata", onReady);
        audio.removeEventListener("error", onErr);
        resolve();
      };
      const onErr = () => {
        audio.removeEventListener("loadeddata", onReady);
        audio.removeEventListener("error", onErr);
        reject(new Error(`瀏覽器無法解碼音軌：${label}`));
      };
      audio.addEventListener("loadeddata", onReady, { once: true });
      audio.addEventListener("error", onErr, { once: true });
      audio.src = blobUrl;
      audio.load();
    });
  }

  function formatSemitoneLabel(n) {
    if (n === 0) return "0";
    return n > 0 ? `+${n}` : `${n}`;
  }

  function updateKeyUI(semitones) {
    if (keyResetBtn) {
      keyResetBtn.textContent = formatSemitoneLabel(semitones);
      keyResetBtn.classList.toggle("shifted", semitones !== 0);
    }
    if (keyDownBtn) keyDownBtn.disabled = semitones <= -12;
    if (keyUpBtn) keyUpBtn.disabled = semitones >= 12;
  }

  function updateDownloadLinksForKey(jobId, semitones) {
    if (!jobId) return;
    const keySuffix = semitones === 0 ? "" : `${formatSemitoneLabel(semitones)} Key・`;
    const zipMeta = player.zipMetaCache[semitones] || player.zipMetaCache[0];
    const sizeText = zipMeta ? formatBytes(zipMeta.zip_size_bytes) : "";
    downloadZipBtn.href = `/api/jobs/${jobId}/download-all?semitones=${semitones}`;
    downloadZipLabel.textContent = `打包下載全部 (${keySuffix}ZIP${sizeText ? "・" + sizeText : ""})`;

    player.stems.forEach((s) => {
      if (s.dlBtn) {
        s.dlBtn.href = `/api/jobs/${jobId}/stems/${s.meta.name}?download=1&semitones=${semitones}`;
      }
    });
  }

  async function applyTranspose(targetSemitones) {
    if (!player.ready || !currentJobId || targetSemitones === player.semitones) return;

    const seq = ++player.transposeSeq;
    const wasPlaying = player.isPlaying;
    const savedTime = player.currentTime;
    const labelStr = targetSemitones === 0 ? "原調 (0)" : `${formatSemitoneLabel(targetSemitones)} 半音`;

    try {
      if (!player.pitchCache[targetSemitones]) {
        audioLoadBanner.classList.remove("hidden");
        audioLoadText.textContent = `正在移調至 ${labelStr}（鼓組保持原音色）...`;

        const resp = await fetch(`/api/jobs/${currentJobId}/transpose?semitones=${targetSemitones}`, {
          method: "POST",
        });
        const info = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(info.detail || "升降 Key 處理失敗。");
        }
        if (seq !== player.transposeSeq) return;

        player.zipMetaCache[targetSemitones] = info;
        const cacheMap = {};
        await Promise.all(
          player.stems.map(async (s) => {
            // Reuse original drums blob directly (unpitched drums!)
            if (s.meta.name === "drums" && player.pitchCache[0]?.drums) {
              cacheMap.drums = player.pitchCache[0].drums;
              return;
            }
            const stemResp = await fetch(
              `/api/jobs/${currentJobId}/stems/${s.meta.name}?semitones=${targetSemitones}`
            );
            if (!stemResp.ok) throw new Error(`無法載入移調音軌：${s.meta.label}`);
            const blob = await stemResp.blob();
            cacheMap[s.meta.name] = URL.createObjectURL(blob);
          })
        );
        if (seq !== player.transposeSeq) {
          Object.entries(cacheMap).forEach(([k, url]) => {
            if (!(k === "drums" && url === player.pitchCache[0]?.drums)) {
              URL.revokeObjectURL(url);
            }
          });
          return;
        }
        player.pitchCache[targetSemitones] = cacheMap;
      }

      if (seq !== player.transposeSeq) return;
      const targetMap = player.pitchCache[targetSemitones];

      if (wasPlaying) {
        pauseAll();
      }

      await Promise.all(
        player.stems.map(async (s) => {
          const blobUrl = targetMap[s.meta.name];
          // Skip reloading untouched stems (e.g. drums) for instant hot-swap!
          if (s.blobUrl === blobUrl && s.audio.readyState >= 2) {
            applyPitchSettings(s.audio);
            return;
          }
          s.blobUrl = blobUrl;
          await loadAudioBlobIntoElement(s.audio, blobUrl, s.meta.label);
          applyPitchSettings(s.audio);
        })
      );

      if (seq !== player.transposeSeq) return;
      player.semitones = targetSemitones;
      audioLoadBanner.classList.add("hidden");
      updateKeyUI(targetSemitones);
      updateDownloadLinksForKey(currentJobId, targetSemitones);
      applyMixState();
      seekAll(savedTime);
      if (wasPlaying) {
        await playAll();
      }
    } catch (err) {
      if (seq !== player.transposeSeq) return;
      audioLoadBanner.classList.add("hidden");
      player.pendingSemitones = player.semitones;
      updateKeyUI(player.semitones);
      showError(err.message || "升降 Key 時發生錯誤。");
    }
  }

  function requestSemitoneChange(nextSemitone) {
    if (!player.ready) return;
    const clamped = clamp(Math.round(nextSemitone), -12, 12);
    player.pendingSemitones = clamped;
    updateKeyUI(clamped);

    if (player.transposeTimer) {
      clearTimeout(player.transposeTimer);
      player.transposeTimer = null;
    }

    // Instant switch if already cached in browser memory; snappy 120ms debounce for rapid +/- clicks
    if (player.pitchCache[clamped]) {
      applyTranspose(clamped);
    } else {
      player.transposeTimer = setTimeout(() => {
        player.transposeTimer = null;
        applyTranspose(player.pendingSemitones);
      }, 120);
    }
  }

  // Mix State Application (includes Master Volume & Master Mute)
  function applyMixState() {
    const anySolo = player.stems.some((s) => s.solo);
    player.stems.forEach((s) => {
      const audible = anySolo ? s.solo && !s.muted : !s.muted;
      s.audio.muted = player.masterMuted || !audible;
      s.audio.volume = clamp(s.volume * player.masterVolume, 0, 1);
      s.muteBtn.classList.toggle("mute-active", s.muted);
      s.soloBtn.classList.toggle("solo-active", s.solo);
      s.laneEl.classList.toggle("is-dimmed", !audible);
    });
    if (masterMuteBtn) {
      masterMuteBtn.classList.toggle("muted", player.masterMuted || player.masterVolume === 0);
    }
    if (iconVolOn && iconVolOff) {
      const isOff = player.masterMuted || player.masterVolume === 0;
      iconVolOn.classList.toggle("hidden", isOff);
      iconVolOff.classList.toggle("hidden", !isOff);
    }
    drawAllWaveforms();
  }

  function applyPitchSettings(audio) {
    audio.playbackRate = player.playbackRate;
    if ("preservesPitch" in audio) audio.preservesPitch = player.preservesPitch;
    if ("mozPreservesPitch" in audio) audio.mozPreservesPitch = player.preservesPitch;
    if ("webkitPreservesPitch" in audio) audio.webkitPreservesPitch = player.preservesPitch;
  }

  function setSpeed(rate) {
    const clamped = clamp(Number(rate) || 1.0, 0.5, 1.5);
    player.playbackRate = clamped;
    speedSlider.value = String(clamped);
    speedValueLabel.textContent = `${clamped.toFixed(2)}x`;

    speedPresetButtons.forEach((btn) => {
      const val = parseFloat(btn.dataset.speed);
      btn.classList.toggle("active", Math.abs(val - clamped) < 0.005);
    });

    player.stems.forEach((s) => applyPitchSettings(s.audio));
  }

  // Synced Playback Engine
  function seekAll(targetSec) {
    if (!player.stems.length) return;
    const clamped = clamp(targetSec, 0, Math.max(0, player.duration - 0.02));
    player.currentTime = clamped;
    player.stems.forEach((s) => {
      try {
        s.audio.currentTime = clamped;
      } catch {}
    });
    updateTimeUI();
    drawAllWaveforms();
  }

  async function playAll() {
    if (!player.ready || !player.stems.length) return;

    // Logic Pro Marquee Point: always start from marqueeAnchor when set (unless A-B loop is active)
    if (player.marqueeAnchor !== null && !player.loopEnabled) {
      seekAll(player.marqueeAnchor);
      ensureTimeVisible(player.marqueeAnchor, 0.15);
    } else if (
      player.loopEnabled &&
      player.loopA !== null &&
      player.loopB !== null &&
      (player.currentTime < player.loopA || player.currentTime >= player.loopB - 0.05)
    ) {
      seekAll(player.loopA);
      ensureTimeVisible(player.loopA, 0.12);
    }

    const startTarget = player.currentTime;
    player.stems.forEach((s) => {
      applyPitchSettings(s.audio);
      if (Math.abs(s.audio.currentTime - startTarget) > 0.03) {
        s.audio.currentTime = startTarget;
      }
    });

    try {
      await Promise.all(player.stems.map((s) => s.audio.play()));
      player.isPlaying = true;
      updatePlayIcon();
      startRafLoop();
    } catch {
      showError("瀏覽器阻擋了自動播放，請再點擊一次播放鍵。");
    }
  }

  function pauseAll() {
    player.stems.forEach((s) => s.audio.pause());
    player.isPlaying = false;
    updatePlayIcon();
    if (player.rafId) {
      cancelAnimationFrame(player.rafId);
      player.rafId = null;
    }
  }

  function togglePlayPause() {
    if (!player.ready) return;
    if (player.isPlaying) {
      pauseAll();
      // If a Logic-style Marquee repeat point is set, snap visual playhead back to anchor ready for next Space
      if (player.marqueeAnchor !== null && !player.loopEnabled) {
        seekAll(player.marqueeAnchor);
      }
    } else {
      playAll();
    }
  }

  function updatePlayIcon() {
    iconPlay.classList.toggle("hidden", player.isPlaying);
    iconPause.classList.toggle("hidden", !player.isPlaying);
  }

  function startRafLoop() {
    if (player.rafId) cancelAnimationFrame(player.rafId);

    const tick = () => {
      if (!player.isPlaying || !player.stems.length) return;

      const master = player.stems[0].audio;
      const t = master.currentTime;
      player.currentTime = t;

      // Enforce A-B Loop
      if (
        player.loopEnabled &&
        player.loopA !== null &&
        player.loopB !== null &&
        player.loopB > player.loopA + 0.1 &&
        t >= player.loopB
      ) {
        seekAll(player.loopA);
        ensureTimeVisible(player.loopA, 0.12);
      } else {
        // Drift correction across slave tracks (45ms threshold)
        for (let i = 1; i < player.stems.length; i++) {
          const slave = player.stems[i].audio;
          if (Math.abs(slave.currentTime - t) > 0.045) {
            slave.currentTime = t;
          }
        }
        // Catch playhead when zoomed in
        if (player.zoom > 1.01 && !player.panDrag && !player.marqueeDrag) {
          ensureTimeVisible(t, 0.12);
        }
        updateTimeUI();
        drawAllWaveforms();
      }

      player.rafId = requestAnimationFrame(tick);
    };

    player.rafId = requestAnimationFrame(tick);
  }

  function updateTimeUI() {
    currentTimeLabel.textContent = formatTime(player.currentTime);
    const pct = player.duration > 0 ? (player.currentTime / player.duration) * 100 : 0;
    masterPlayhead.style.left = `${clamp(pct, 0, 100)}%`;
  }

  // A-B Loop Display (inline badge + master overview highlight)
  function updateABDisplay() {
    const hasA = player.loopA !== null;
    const hasB = player.loopB !== null;
    const validRange = hasA && hasB && player.loopB > player.loopA + 0.08;

    if (!validRange) {
      player.loopEnabled = false;
    }

    if (player.loopEnabled && validRange && player.duration > 0) {
      loopBadgeText.textContent = `循環 ${formatTime(player.loopA)}–${formatTime(player.loopB)}`;
      loopBadge.classList.remove("hidden");

      const leftPct = (player.loopA / player.duration) * 100;
      const widthPct = ((player.loopB - player.loopA) / player.duration) * 100;
      loopRegionOverlay.style.left = `${leftPct}%`;
      loopRegionOverlay.style.width = `${widthPct}%`;
      loopRegionOverlay.classList.remove("hidden");
      loopRegionOverlay.classList.remove("inactive");
    } else {
      loopBadge.classList.add("hidden");
      loopRegionOverlay.classList.add("hidden");
    }

    drawAllWaveforms();
  }

  function setPointA() {
    if (!player.ready) return;
    player.loopA = player.currentTime;
    if (player.loopB !== null && player.loopB <= player.loopA + 0.08) {
      player.loopB = null;
      player.loopEnabled = false;
    }
    updateABDisplay();
  }

  function setPointB() {
    if (!player.ready) return;
    const t = player.currentTime;
    if (player.loopA === null) {
      player.loopA = 0;
    }
    if (t < player.loopA) {
      player.loopB = player.loopA;
      player.loopA = t;
    } else if (t > player.loopA + 0.08) {
      player.loopB = t;
    } else {
      player.loopB = Math.min(player.duration, player.loopA + 1.0);
    }
    player.marqueeAnchor = null;
    player.loopEnabled = true;
    updateAnchorDisplay();
    updateABDisplay();
  }

  function toggleABLoop() {
    if (player.loopA === null || player.loopB === null || player.loopB <= player.loopA + 0.08) {
      return;
    }
    player.loopEnabled = !player.loopEnabled;
    if (player.loopEnabled) {
      player.marqueeAnchor = null;
      updateAnchorDisplay();
      if (player.currentTime < player.loopA || player.currentTime >= player.loopB) {
        seekAll(player.loopA);
      }
    }
    updateABDisplay();
  }

  function clearABLoop() {
    player.loopA = null;
    player.loopB = null;
    player.loopEnabled = false;
    updateABDisplay();
  }

  // Zoomed Time Ruler Drawing (Logic Pro style Cycle Bar + Adaptive Ticks + Marquee Anchor)
  function drawZoomRuler() {
    if (!zoomRulerCanvas || player.duration <= 0) return;
    const rect = zoomRulerCanvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(rect.width * dpr);
    const h = Math.floor(rect.height * dpr);
    if (zoomRulerCanvas.width !== w || zoomRulerCanvas.height !== h) {
      zoomRulerCanvas.width = w;
      zoomRulerCanvas.height = h;
    }

    const ctx = zoomRulerCanvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    const viewStart = player.viewStart;
    const viewDur = getViewDuration();
    if (viewDur <= 0) return;
    const viewEnd = viewStart + viewDur;
    const timeToX = (t) => ((t - viewStart) / viewDur) * w;

    const cycleLaneH = Math.round(h * 0.44);

    // 1. Authentic Logic Pro upper Cycle lane & lower Ruler lane
    ctx.fillStyle = "#313135";
    ctx.fillRect(0, 0, w, cycleLaneH);
    ctx.fillStyle = "#242427";
    ctx.fillRect(0, cycleLaneH, w, h - cycleLaneH);
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.fillRect(0, cycleLaneH, w, 1 * dpr);

    // 2. Logic Pro Cycle Strip in top half of ruler (Yellow when ON, Grey when paused/bypassed)
    if (player.loopA !== null && player.loopB !== null && player.loopB > player.loopA + 0.08) {
      const xA = timeToX(player.loopA);
      const xB = timeToX(player.loopB);
      if (xB >= 0 && xA <= w) {
        const rx = Math.max(0, xA);
        const rw = Math.min(w, xB) - rx;
        if (player.loopEnabled) {
          ctx.fillStyle = "#eab308";
          ctx.fillRect(rx, 1 * dpr, rw, cycleLaneH - 2 * dpr);
          ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
          ctx.fillRect(rx, 1 * dpr, rw, 1.5 * dpr);
        } else {
          // Authentic Logic Pro bypassed/inactive grey Cycle bar (click again to re-enable!)
          ctx.fillStyle = "#5a5a61";
          ctx.fillRect(rx, 1 * dpr, rw, cycleLaneH - 2 * dpr);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
          ctx.lineWidth = 1 * dpr;
          ctx.strokeRect(rx + 0.5 * dpr, 1.5 * dpr, Math.max(1, rw - 1 * dpr), cycleLaneH - 3 * dpr);
        }
      }
    }

    // 3. Live Marquee Drag Highlight on Ruler
    if (player.marqueeDrag && player.marqueeDrag.moved) {
      const tA = Math.min(player.marqueeDrag.startTime, player.marqueeDrag.currentTime);
      const tB = Math.max(player.marqueeDrag.startTime, player.marqueeDrag.currentTime);
      const xA = timeToX(tA);
      const xB = timeToX(tB);
      ctx.fillStyle = "rgba(34, 211, 238, 0.35)";
      ctx.fillRect(xA, 0, xB - xA, h);
    }

    // 4. Adaptive Major & Subdivision Ticks (aligned with track grid)
    const step = getRulerStep(viewDur, rect.width);
    const subStep = step / 4;
    const firstMajor = Math.floor(viewStart / step) * step;

    ctx.font = `600 ${10 * dpr}px -apple-system, BlinkMacSystemFont, ui-monospace, Menlo, monospace`;
    ctx.textBaseline = "middle";

    for (let t = firstMajor; t <= viewEnd + step; t += step) {
      const x = timeToX(t);
      if (x >= -1 && x <= w + 1) {
        // Major tick
        ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
        ctx.fillRect(x, 0, 1 * dpr, h);

        // Label in top lane (just like Logic Pro bar numbers)
        const label = step < 1 ? formatTime(t, true) : formatTime(t, false);
        if (x + 42 * dpr <= w) {
          ctx.fillStyle = "#d4d4d8";
          ctx.fillText(label, x + 4 * dpr, cycleLaneH * 0.54);
        }
      }

      // 3 minor sub-ticks in lower lane (like Logic beats)
      for (let m = 1; m < 4; m++) {
        const sx = timeToX(t + m * subStep);
        if (sx >= 0 && sx <= w) {
          const tickH = m === 2 ? 7 * dpr : 4.5 * dpr;
          ctx.fillStyle = "rgba(255, 255, 255, 0.2)";
          ctx.fillRect(sx, h - tickH, 1 * dpr, tickH);
        }
      }
    }

    // 5. Marquee Repeat Anchor Pin
    if (player.marqueeAnchor !== null) {
      const ax = timeToX(player.marqueeAnchor);
      if (ax >= -8 && ax <= w + 8) {
        ctx.fillStyle = "#22d3ee";
        ctx.fillRect(ax - 1 * dpr, 0, 2 * dpr, h);
        ctx.beginPath();
        ctx.moveTo(ax, cycleLaneH + 6 * dpr);
        ctx.lineTo(ax - 5 * dpr, cycleLaneH - 1 * dpr);
        ctx.lineTo(ax + 5 * dpr, cycleLaneH - 1 * dpr);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 6. Iconic Logic Pro White Inverted-Pentagon Playhead Cap
    const px = timeToX(player.currentTime);
    if (px >= -10 && px <= w + 10) {
      const capTop = cycleLaneH - 1 * dpr;
      const capW = 6.5 * dpr;
      const capMid = h - 5 * dpr;
      ctx.fillStyle = "#e4e4e7";
      ctx.beginPath();
      ctx.moveTo(px - capW, capTop);
      ctx.lineTo(px + capW, capTop);
      ctx.lineTo(px + capW, capMid);
      ctx.lineTo(px, h);
      ctx.lineTo(px - capW, capMid);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
      ctx.lineWidth = 1 * dpr;
      ctx.stroke();
    }
  }

  function getRulerStep(viewDur, widthPx) {
    const approxLabels = Math.max(3, Math.floor(widthPx / 92));
    const rawStep = viewDur / approxLabels;
    const niceSteps = [0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120];
    return niceSteps.find((s) => s >= rawStep) || 120;
  }

  // Waveform Canvas Drawing (Overview Minimap + Authentic Logic Pro Audio Region)
  function drawWaveformCanvas(canvas, peaks, color, dim, isOverview, stemMeta = null) {
    if (!canvas || !peaks || !peaks.length) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(rect.width * dpr);
    const h = Math.floor(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    const viewStart = isOverview ? 0 : player.viewStart;
    const viewDur = isOverview ? player.duration : getViewDuration();
    if (viewDur <= 0 || player.duration <= 0) return;
    const viewEnd = viewStart + viewDur;
    const timeToX = (t) => ((t - viewStart) / viewDur) * w;

    // Logic Pro Region Geometry
    const padY = isOverview ? 0 : 2 * dpr;
    const headerH = isOverview ? 0 : Math.min(18 * dpr, Math.max(15 * dpr, h * 0.2));
    const bodyTop = padY + headerH;
    const bodyH = Math.max(10, h - bodyTop - padY);

    if (!isOverview) {
      // 1. Subtle Logic Pro Audio Region Container
      ctx.fillStyle = dim ? "rgba(95, 95, 102, 0.14)" : `${color}1f`;
      ctx.fillRect(0, padY, w, h - padY * 2);

      // Region Top Header Bar (Logic Pro colored region title strip)
      ctx.fillStyle = dim ? "rgba(110, 110, 118, 0.35)" : `${color}cc`;
      ctx.fillRect(0, padY, w, headerH);

      if (stemMeta) {
        ctx.font = `650 ${10 * dpr}px -apple-system, BlinkMacSystemFont, "PingFang TC", sans-serif`;
        ctx.textBaseline = "middle";
        ctx.fillStyle = dim ? "rgba(230, 230, 235, 0.65)" : "rgba(255, 255, 255, 0.96)";
        ctx.fillText(
          `${stemMeta.label} (${stemMeta.en})`,
          7 * dpr,
          padY + headerH * 0.52
        );
      }

      // 2. Vertical Timeline Grid Lines (aligned exactly with Ruler ticks!)
      const gridStep = getRulerStep(viewDur, rect.width);
      const firstGrid = Math.floor(viewStart / gridStep) * gridStep;
      for (let t = firstGrid; t <= viewEnd + gridStep; t += gridStep) {
        const gx = timeToX(t);
        if (gx >= 0 && gx <= w) {
          ctx.fillStyle = "rgba(255, 255, 255, 0.075)";
          ctx.fillRect(gx, bodyTop, 1 * dpr, bodyH);
        }
        const halfX = timeToX(t + gridStep * 0.5);
        if (halfX >= 0 && halfX <= w) {
          ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
          ctx.fillRect(halfX, bodyTop, 1 * dpr, bodyH);
        }
      }

      // Center zero line inside region body
      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      ctx.fillRect(0, bodyTop + bodyH / 2, w, 1 * dpr);
    }

    // 3. A-B Cycle Highlight inside zoomed stem lane (only when active)
    if (
      !isOverview &&
      player.loopEnabled &&
      player.loopA !== null &&
      player.loopB !== null &&
      player.loopB > player.loopA
    ) {
      const xA = timeToX(player.loopA);
      const xB = timeToX(player.loopB);
      if (xB >= 0 && xA <= w) {
        ctx.fillStyle = "rgba(234, 179, 8, 0.14)";
        ctx.fillRect(xA, 0, xB - xA, h);

        ctx.fillStyle = "rgba(234, 179, 8, 0.75)";
        ctx.fillRect(xA, 0, 1.5 * dpr, h);
        ctx.fillRect(xB - 1.5 * dpr, 0, 1.5 * dpr, h);
      }
    }

    // 4. Live Marquee Drag Highlight across all waveforms
    if (player.marqueeDrag && player.marqueeDrag.moved) {
      const tA = Math.min(player.marqueeDrag.startTime, player.marqueeDrag.currentTime);
      const tB = Math.max(player.marqueeDrag.startTime, player.marqueeDrag.currentTime);
      const xA = timeToX(tA);
      const xB = timeToX(tB);
      if (xB >= 0 && xA <= w) {
        ctx.fillStyle = "rgba(34, 211, 238, 0.24)";
        ctx.fillRect(xA, 0, xB - xA, h);
        ctx.fillStyle = "#22d3ee";
        ctx.fillRect(xA, 0, 1.5 * dpr, h);
        ctx.fillRect(xB - 1.5 * dpr, 0, 1.5 * dpr, h);
      }
    }

    // 5. High-res Waveform Bars
    const totalPeaks = peaks.length;
    const startIdxFloat = (viewStart / player.duration) * totalPeaks;
    const endIdxFloat = (viewEnd / player.duration) * totalPeaks;
    const desiredBars = Math.min(Math.floor(rect.width / 2), Math.ceil(endIdxFloat - startIdxFloat));
    const barCount = Math.max(1, desiredBars);
    const step = w / barCount;
    const barWidth = Math.max(1.1 * dpr, step * 0.72);
    const midY = bodyTop + bodyH / 2;
    const maxAmp = bodyH * 0.44;
    const playX = timeToX(player.currentTime);

    for (let i = 0; i < barCount; i++) {
      const idx0 = Math.floor(startIdxFloat + (i / barCount) * (endIdxFloat - startIdxFloat));
      const idx1 = Math.max(
        idx0 + 1,
        Math.floor(startIdxFloat + ((i + 1) / barCount) * (endIdxFloat - startIdxFloat))
      );
      let amp = 0;
      const clampedEnd = Math.min(totalPeaks, idx1);
      for (let k = Math.max(0, idx0); k < clampedEnd; k++) {
        if (peaks[k] > amp) amp = peaks[k];
      }

      const x = i * step;
      const barH = Math.max(1.5 * dpr, amp * maxAmp * 2);
      if (isOverview) {
        ctx.fillStyle = "rgba(148, 163, 184, 0.7)";
      } else if (dim) {
        ctx.fillStyle = "rgba(148, 148, 158, 0.34)";
      } else {
        ctx.fillStyle = `${color}e0`;
      }
      ctx.fillRect(x, midY - barH / 2, barWidth, barH);
    }

    // 6. Logic Pro Marquee Single-Point Anchor Line
    if (!isOverview && player.marqueeAnchor !== null) {
      const ax = timeToX(player.marqueeAnchor);
      if (ax >= -2 && ax <= w + 2) {
        ctx.save();
        ctx.strokeStyle = "#22d3ee";
        ctx.lineWidth = 2 * dpr;
        ctx.setLineDash([4 * dpr, 3 * dpr]);
        ctx.beginPath();
        ctx.moveTo(ax, 0);
        ctx.lineTo(ax, h);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 7. Continuous Razor-Sharp White Playhead Line
    if (!isOverview && playX >= -2 && playX <= w + 2) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(playX - 0.75 * dpr, 0, 1.5 * dpr, h);
    }
  }

  function drawAllWaveforms() {
    drawWaveformCanvas(masterCanvas, player.masterPeaks, "#60a5fa", false, true, null);
    drawZoomRuler();
    const anySolo = player.stems.some((s) => s.solo);
    player.stems.forEach((s) => {
      const audible = anySolo ? s.solo && !s.muted : !s.muted;
      drawWaveformCanvas(s.canvas, s.meta.peaks, s.meta.color, !audible, false, s.meta);
    });
  }

  // Bind Master Overview, Zoomed Time Ruler, and whole Mixer Card wheel zoom
  bindInteractiveWaveform(masterTimelineBox, true);
  bindInteractiveWaveform(zoomRulerBox, false);
  if (mixerCard) {
    mixerCard.addEventListener(
      "wheel",
      (e) => {
        if (player.duration <= 0) return;
        if (e.metaKey || e.ctrlKey || e.altKey || modKeyHeld) {
          handleZoomWheel(e, zoomRulerBox, false);
        }
      },
      { passive: false }
    );
  }

  // Zoom Toolbar Buttons
  zoomInBtn.addEventListener("click", () => {
    const anchorTime = player.marqueeAnchor !== null ? player.marqueeAnchor : player.currentTime;
    const viewDur = getViewDuration();
    const inView = anchorTime >= player.viewStart && anchorTime <= player.viewStart + viewDur;
    setZoomAt(player.zoom * 1.5, 0.5, inView ? anchorTime : null);
  });

  zoomOutBtn.addEventListener("click", () => {
    setZoomAt(player.zoom / 1.5, 0.5, null);
  });

  zoomResetBtn.addEventListener("click", () => {
    setZoomAt(1.0, 0, 0);
  });

  // Track Waveform Height Switcher (標準 / 舒適 / 加高)
  waveHeightButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const px = btn.dataset.waveHeight || "92";
      document.documentElement.style.setProperty("--stem-wave-height", `${px}px`);
      waveHeightButtons.forEach((b) => b.classList.toggle("active", b === btn));
      // Redraw immediately and after CSS height transition finishes
      requestAnimationFrame(() => drawAllWaveforms());
      setTimeout(() => drawAllWaveforms(), 190);
    });
  });

  clearAnchorBtn.addEventListener("click", () => {
    player.marqueeAnchor = null;
    updateAnchorDisplay();
  });

  // Wire Control Buttons
  playPauseBtn.addEventListener("click", togglePlayPause);
  restartBtn.addEventListener("click", () => {
    player.marqueeAnchor = null;
    updateAnchorDisplay();
    seekAll(0);
  });
  back5Btn.addEventListener("click", () => seekAll(player.currentTime - 5));
  fwd5Btn.addEventListener("click", () => seekAll(player.currentTime + 5));

  speedPresetButtons.forEach((btn) => {
    btn.addEventListener("click", () => setSpeed(parseFloat(btn.dataset.speed)));
  });

  speedSlider.addEventListener("input", () => setSpeed(parseFloat(speedSlider.value)));

  preservePitchCheck.addEventListener("change", () => {
    player.preservesPitch = preservePitchCheck.checked;
    player.stems.forEach((s) => applyPitchSettings(s.audio));
  });

  // Key Transpose (+/- Semitone) Buttons inside Logic Pro LCD
  if (keyDownBtn) {
    keyDownBtn.addEventListener("click", () => requestSemitoneChange(player.pendingSemitones - 1));
  }
  if (keyUpBtn) {
    keyUpBtn.addEventListener("click", () => requestSemitoneChange(player.pendingSemitones + 1));
  }
  if (keyResetBtn) {
    keyResetBtn.addEventListener("click", () => requestSemitoneChange(0));
  }

  // Master Volume Controls (Top Bar)
  if (masterVolumeSlider) {
    masterVolumeSlider.addEventListener("input", () => {
      player.masterVolume = clamp(parseFloat(masterVolumeSlider.value) || 0, 0, 1);
      if (player.masterVolume > 0 && player.masterMuted) {
        player.masterMuted = false;
      }
      if (masterVolumePct) {
        masterVolumePct.textContent = `${Math.round(player.masterVolume * 100)}%`;
      }
      applyMixState();
    });
  }

  if (masterMuteBtn) {
    masterMuteBtn.addEventListener("click", () => {
      player.masterMuted = !player.masterMuted;
      applyMixState();
    });
  }

  // Logic Pro Style Right-Side Memo / Notes Panel
  const memoState = {
    open: false,
    tab: "project", // "project" | "track"
    activeTrack: "",
    songKey: "",
    stems: [],
    data: { project: "", tracks: {} },
  };

  function getMemoStorageKey(title) {
    return `stem_studio_memo::${(title || "untitled").trim()}`;
  }

  function loadMemoData(title) {
    try {
      const raw = localStorage.getItem(getMemoStorageKey(title));
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          project: typeof parsed.project === "string" ? parsed.project : "",
          tracks: parsed.tracks && typeof parsed.tracks === "object" ? parsed.tracks : {},
        };
      }
    } catch {}
    return { project: "", tracks: {} };
  }

  function saveMemoData() {
    if (!memoState.songKey) return;
    try {
      localStorage.setItem(getMemoStorageKey(memoState.songKey), JSON.stringify(memoState.data));
      if (memoSaveStatus) {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, "0");
        const mm = String(now.getMinutes()).padStart(2, "0");
        memoSaveStatus.textContent = `已自動儲存 (${hh}:${mm})`;
      }
    } catch {}
  }

  function renderMemoContent() {
    if (!memoTextarea) return;
    const isTrack = memoState.tab === "track";
    memoTabProject.classList.toggle("active", !isTrack);
    memoTabTrack.classList.toggle("active", isTrack);
    memoTrackPicker.classList.toggle("hidden", !isTrack);

    if (isTrack) {
      const activeMeta = memoState.stems.find((s) => s.name === memoState.activeTrack);
      memoTextarea.placeholder = activeMeta
        ? `記錄「${activeMeta.label} (${activeMeta.en})」的演奏技巧、指法、段落重點...`
        : "選擇音軌後寫下筆記...";
      memoTextarea.value = memoState.data.tracks[memoState.activeTrack] || "";
    } else {
      memoTextarea.placeholder = "在這裡寫下這首歌的 Memo（例如：調性、Capo、和弦進行、練團重點...）";
      memoTextarea.value = memoState.data.project || "";
    }
  }

  function initMemoForSong(title, stems) {
    memoState.songKey = title || "未命名歌曲";
    memoState.stems = stems || [];
    memoState.data = loadMemoData(memoState.songKey);
    memoState.activeTrack = stems && stems.length ? stems[0].name : "";

    if (memoTrackPicker) {
      memoTrackPicker.innerHTML = "";
      memoState.stems.forEach((s) => {
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = "memo-track-pill";
        if (s.name === memoState.activeTrack) pill.classList.add("active");
        pill.innerHTML = `<span class="memo-track-dot" style="background:${s.color}"></span>${s.label}`;
        pill.addEventListener("click", () => {
          memoState.activeTrack = s.name;
          Array.from(memoTrackPicker.children).forEach((el) =>
            el.classList.toggle("active", el === pill)
          );
          renderMemoContent();
        });
        memoTrackPicker.appendChild(pill);
      });
    }

    if (memoSaveStatus) memoSaveStatus.textContent = "自動儲存於本機";
    renderMemoContent();
  }

  if (memoToggleBtn && memoDrawer) {
    memoToggleBtn.addEventListener("click", () => {
      memoState.open = !memoState.open;
      memoDrawer.classList.toggle("hidden", !memoState.open);
      memoToggleBtn.classList.toggle("active", memoState.open);
      requestAnimationFrame(() => drawAllWaveforms());
    });
  }

  if (memoTabProject && memoTabTrack) {
    memoTabProject.addEventListener("click", () => {
      memoState.tab = "project";
      renderMemoContent();
    });
    memoTabTrack.addEventListener("click", () => {
      memoState.tab = "track";
      renderMemoContent();
    });
  }

  if (memoTextarea) {
    memoTextarea.addEventListener("input", () => {
      if (memoState.tab === "track" && memoState.activeTrack) {
        memoState.data.tracks[memoState.activeTrack] = memoTextarea.value;
      } else {
        memoState.data.project = memoTextarea.value;
      }
      saveMemoData();
    });
  }

  if (memoInsertTimeBtn && memoTextarea) {
    memoInsertTimeBtn.addEventListener("click", () => {
      const stamp = `[${formatTime(player.currentTime)}] `;
      const start = memoTextarea.selectionStart ?? memoTextarea.value.length;
      const end = memoTextarea.selectionEnd ?? start;
      const before = memoTextarea.value.slice(0, start);
      const after = memoTextarea.value.slice(end);
      memoTextarea.value = `${before}${stamp}${after}`;
      const pos = start + stamp.length;
      memoTextarea.focus();
      memoTextarea.setSelectionRange(pos, pos);
      memoTextarea.dispatchEvent(new Event("input"));
    });
  }

  if (memoExportBtn) {
    memoExportBtn.addEventListener("click", () => {
      const lines = [`=== ${memoState.songKey || "Stem Studio"} 練習筆記 ===`, ""];
      if (memoState.data.project.trim()) {
        lines.push("【整首筆記 (Project)】", memoState.data.project.trim(), "");
      }
      memoState.stems.forEach((s) => {
        const txt = (memoState.data.tracks[s.name] || "").trim();
        if (txt) {
          lines.push(`【${s.label} (${s.en})】`, txt, "");
        }
      });
      if (lines.length <= 2) {
        lines.push("（尚無筆記內容）");
      }
      const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${memoState.songKey || "stem-studio"} - 練習筆記.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  clearLoopBadgeBtn.addEventListener("click", clearABLoop);

  newSongBtn.addEventListener("click", () => {
    resetPlayer();
    selectedFile = null;
    fileInput.value = "";
    dropPrompt.classList.remove("hidden");
    selectedFileInfo.classList.add("hidden");
    dropZone.classList.remove("has-file");
    startBtn.disabled = true;
    hideError();
    switchView("upload");
  });

  // Logic Pro Marquee Crosshair Cursor Indicator (Cmd on Mac / Ctrl on Windows)
  function syncModifierClass(e) {
    const active = Boolean(
      e.metaKey ||
      e.ctrlKey ||
      (e.type === "keydown" && (e.key === "Meta" || e.key === "Control" || e.code === "MetaLeft" || e.code === "MetaRight"))
    );
    setModKeyHeld(active);
  }

  window.addEventListener("keydown", (e) => {
    syncModifierClass(e);

    if (studioView.classList.contains("hidden") || !player.ready) return;
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "TEXTAREA" || tag === "SELECT") return;
    if (tag === "INPUT" && e.target.type !== "range" && e.target.type !== "checkbox") return;

    if (e.code === "Space") {
      e.preventDefault();
      togglePlayPause();
    } else if (e.key === "Escape") {
      // Clear Marquee point & A-B loop
      if (player.marqueeAnchor !== null || player.loopA !== null || player.loopB !== null) {
        e.preventDefault();
        player.marqueeAnchor = null;
        updateAnchorDisplay();
        clearABLoop();
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      seekAll(player.currentTime - 5);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      seekAll(player.currentTime + 5);
    } else if (e.key === "[") {
      e.preventDefault();
      setPointA();
    } else if (e.key === "]") {
      e.preventDefault();
      setPointB();
    } else if (e.key.toLowerCase() === "l" && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      toggleABLoop();
    } else if (/^[1-6]$/.test(e.key) && !e.metaKey && !e.ctrlKey) {
      const idx = parseInt(e.key, 10) - 1;
      if (player.stems[idx]) {
        e.preventDefault();
        player.stems[idx].muted = !player.stems[idx].muted;
        if (player.stems[idx].muted) player.stems[idx].solo = false;
        applyMixState();
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "Meta" || e.key === "Control" || e.code === "MetaLeft" || e.code === "MetaRight") {
      setModKeyHeld(Boolean(e.metaKey || e.ctrlKey));
    } else {
      syncModifierClass(e);
    }
  });
  window.addEventListener("pointermove", (e) => {
    const active = Boolean(e.metaKey || e.ctrlKey);
    if (active !== modKeyHeld) {
      setModKeyHeld(active);
    }
  });
  window.addEventListener("blur", () => {
    setModKeyHeld(false);
  });

  window.addEventListener("resize", () => {
    if (!studioView.classList.contains("hidden")) {
      drawAllWaveforms();
    }
  });

  // Init
  bindRadioCards(".mode-card");
  bindRadioCards(".format-card");
  bindRadioCards(".quality-pill");
  loadServerInfo();
})();
