(() => {
  "use strict";

  const loginView = document.getElementById("login-view");
  const dashboardView = document.getElementById("dashboard-view");
  const loginForm = document.getElementById("login-form");
  const loginError = document.getElementById("login-error");
  const envStatusNote = document.getElementById("env-status-note");
  const dbStatusBadge = document.getElementById("db-status-badge");
  const logoutBtn = document.getElementById("logout-btn");

  let allRsvps = [];
  let blobConnected = false;
  let blobMode = "none";

  async function checkSession() {
    try {
      const res = await fetch("/api/auth");
      const data = await res.json();
      blobConnected = Boolean(data.blobConnected);
      blobMode = data.blobMode || (blobConnected ? "token" : "none");
      if (dbStatusBadge) {
        if (data.dbConnected && blobConnected) {
          dbStatusBadge.textContent = "Neon DB + Vercel Blob";
        } else if (data.dbConnected) {
          dbStatusBadge.textContent = "Neon DB (Connect Vercel Blob for fast media)";
        } else {
          dbStatusBadge.textContent = "No DB (Set DATABASE_URL)";
        }
      }
      if (!data.passwordConfigured && envStatusNote) {
        envStatusNote.textContent = "Set ADMIN_PASSWORD & DATABASE_URL in Vercel Environment Variables.";
      }
      if (data.authenticated) {
        showDashboard();
      } else {
        showLogin();
      }
    } catch {
      if (envStatusNote) envStatusNote.textContent = "API offline — deploy to Vercel or run `vercel dev` to enable Admin Session.";
      showLogin();
    }
  }

  function showLogin() {
    loginView.hidden = false;
    dashboardView.hidden = true;
  }

  function showDashboard() {
    loginView.hidden = true;
    dashboardView.hidden = false;
    loadContent();
    loadRsvps();
    loadGuests();
    loadMcpTokens();
  }

  const passwordInput = document.getElementById("admin-password");
  const togglePasswordBtn = document.getElementById("toggle-password-btn");
  const rememberCheckbox = document.getElementById("remember-device");

  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener("click", () => {
      const isHidden = passwordInput.type === "password";
      passwordInput.type = isHidden ? "text" : "password";
      togglePasswordBtn.textContent = isHidden ? "Hide" : "Show";
      togglePasswordBtn.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
    });
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.textContent = "";
    const password = passwordInput.value;
    const remember = rememberCheckbox ? rememberCheckbox.checked : true;
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, remember }),
      });
      const data = await res.json();
      if (!res.ok) {
        loginError.textContent = data.error || "Login failed.";
        return;
      }
      passwordInput.value = "";
      showDashboard();
    } catch {
      loginError.textContent = "Cannot reach /api/auth. Deploy on Vercel or run `vercel dev`.";
    }
  });

  logoutBtn.addEventListener("click", async () => {
    await fetch("/api/auth", { method: "DELETE" });
    if (passwordInput) passwordInput.value = "";
    showLogin();
  });

  // Tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      const tab = btn.dataset.tab;
      document.getElementById("tab-content").hidden = tab !== "content";
      document.getElementById("tab-rsvp").hidden = tab !== "rsvp";
      document.getElementById("tab-links").hidden = tab !== "links";
      document.getElementById("tab-mcp").hidden = tab !== "mcp";
    });
  });

  // Content Manager
  const cmsFields = {
    date: "cms-date",
    heroVenue: "cms-hero-venue",
    matTime: "cms-mat-time",
    matVenue: "cms-mat-venue",
    matAddr: "cms-mat-addr",
    matMaps: "cms-mat-maps",
    recTime: "cms-rec-time",
    recVenue: "cms-rec-venue",
    recAddr: "cms-rec-addr",
    recMaps: "cms-rec-maps",
    dressCode: "cms-dresscode",
    story1: "cms-story-1",
    story2: "cms-story-2",
    story3: "cms-story-3",
    story4: "cms-story-4",
  };

  let storyPhotos = {};
  let galleryPhotos = [];
  let bgMusicUrl = "";
  let bgMusicName = "";
  let bgMusicStart = 0;
  let bgMusicEnd = 0;
  let bgMusicDuration = 0;
  const PRESET_PALETTE = [
    { name: "Dusty Rose", hex: "#B85C7B", note: "Soft mauve & muted rose accents" },
    { name: "Champagne Gold", hex: "#B99A49", note: "Warm metallic & sand neutrals" },
    { name: "Warm Ivory", hex: "#ECE5D6", note: "Cream, ecru & soft linen" },
    { name: "Deep Espresso", hex: "#3B312A", note: "Dark taupe, espresso & charcoal" },
    { name: "Sage Olive", hex: "#8A9A7B", note: "Soft botanical sage & olive" },
    { name: "Dusty Blue", hex: "#7B90A8", note: "Muted slate & powder blue" },
    { name: "Terracotta", hex: "#C46D5E", note: "Warm clay & burnt sienna" },
    { name: "Classic Black", hex: "#22201E", note: "Timeless formal black tie" },
  ];
  let selectedPalette = PRESET_PALETTE.slice(0, 4).map((p) => ({ ...p }));
  let customPalettePool = [];

  function renderAdminPalette() {
    const grid = document.getElementById("admin-palette-grid");
    if (!grid) return;
    const allOptions = [...PRESET_PALETTE];
    [...selectedPalette, ...customPalettePool].forEach((c) => {
      if (!allOptions.some((x) => x.hex.toLowerCase() === c.hex.toLowerCase() && x.name === c.name)) {
        allOptions.push(c);
      }
    });

    grid.innerHTML = allOptions
      .map((c, idx) => {
        const isSel = selectedPalette.some((s) => s.hex.toLowerCase() === c.hex.toLowerCase() && s.name === c.name);
        return `
        <button type="button" class="palette-select-card ${isSel ? "is-selected" : ""}" data-palette-idx="${idx}">
          <span class="palette-swatch-circle" style="background:${escapeHtml(c.hex)}"></span>
          <span style="min-width:0; flex:1;">
            <strong style="display:block; font-size:12px; color:var(--ink);">${escapeHtml(c.name)}</strong>
            <span style="display:block; font-size:10px; color:var(--ink-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(c.note || c.hex)}</span>
          </span>
          <span style="font-size:11px; color:${isSel ? "var(--rose)" : "var(--ink-muted)"};">${isSel ? "✓" : "+"}</span>
        </button>`;
      })
      .join("");

    grid.querySelectorAll("[data-palette-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = allOptions[Number(btn.dataset.paletteIdx)];
        const existingIdx = selectedPalette.findIndex(
          (s) => s.hex.toLowerCase() === item.hex.toLowerCase() && s.name === item.name
        );
        if (existingIdx > -1) {
          selectedPalette.splice(existingIdx, 1);
        } else {
          selectedPalette.push({ ...item });
        }
        renderAdminPalette();
      });
    });
  }

  const addCustomColorBtn = document.getElementById("add-custom-color-btn");
  if (addCustomColorBtn) {
    addCustomColorBtn.addEventListener("click", () => {
      const hex = document.getElementById("custom-color-hex").value;
      const name = document.getElementById("custom-color-name").value.trim();
      const note = document.getElementById("custom-color-note").value.trim();
      if (!name) return;
      const newColor = { name, hex, note: note || hex };
      customPalettePool.push(newColor);
      selectedPalette.push(newColor);
      document.getElementById("custom-color-name").value = "";
      document.getElementById("custom-color-note").value = "";
      renderAdminPalette();
    });
  }

  function compressImage(file, maxDim = 1200, quality = 0.78) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Invalid image"));
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);

          let dataUrl = canvas.toDataURL("image/webp", quality);
          if (!dataUrl.startsWith("data:image/webp")) {
            dataUrl = canvas.toDataURL("image/jpeg", quality);
          }
          const originalKB = Math.round(file.size / 1024);
          const compressedKB = Math.round((dataUrl.length * 3) / 4 / 1024);
          resolve({ dataUrl, originalKB, compressedKB });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function renderStoryPhotoPreview(key, metaText = "") {
    const wrap = document.getElementById(`preview-${key}`);
    if (!wrap) return;
    const url = storyPhotos[key];
    if (!url) {
      wrap.hidden = true;
      wrap.style.display = "none";
      return;
    }
    wrap.hidden = false;
    wrap.style.display = "flex";
    wrap.style.alignItems = "center";
    wrap.style.gap = "10px";
    wrap.style.marginTop = "8px";
    wrap.querySelector("img").src = url;
    wrap.querySelector(".photo-meta").textContent = metaText || "Saved photo";
  }

  function renderAdminGallery() {
    const container = document.getElementById("admin-gallery-list");
    if (!container) return;
    if (!galleryPhotos.length) {
      container.innerHTML = `<p style="color:var(--ink-muted); font-size:12px;">No gallery photos uploaded yet.</p>`;
      return;
    }
    container.innerHTML = galleryPhotos
      .map(
        (item, idx) => `
      <div class="glass-paper" style="padding:10px;">
        <img src="${item.url}" alt="Gallery ${idx + 1}" style="width:100%; aspect-ratio:3/4; object-fit:cover; border-radius:3px; margin-bottom:8px;" />
        <input type="text" data-gallery-caption="${idx}" value="${escapeHtml(item.caption || "")}" placeholder="Caption (optional)" style="width:100%; padding:6px 8px; font-size:12px; margin-bottom:6px; border:1px solid rgba(185,154,73,0.35); border-radius:3px;" />
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-size:10px; color:var(--ink-muted);">${escapeHtml(item.meta || "Ready")}</span>
          <button type="button" class="mini-btn danger" data-remove-gallery="${idx}">Remove</button>
        </div>
      </div>`
      )
      .join("");

    container.querySelectorAll("[data-gallery-caption]").forEach((inp) => {
      inp.addEventListener("input", () => {
        galleryPhotos[Number(inp.dataset.galleryCaption)].caption = inp.value;
      });
    });

    container.querySelectorAll("[data-remove-gallery]").forEach((btn) => {
      btn.addEventListener("click", () => {
        galleryPhotos.splice(Number(btn.dataset.removeGallery), 1);
        renderAdminGallery();
      });
    });
  }

  document.querySelectorAll(".story-photo-input").forEach((input) => {
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      const key = input.dataset.photoKey;
      const statusEl = document.getElementById("cms-status");
      try {
        const { dataUrl, originalKB, compressedKB } = await compressImage(file, 1100, 0.78);
        storyPhotos[key] = dataUrl;
        renderStoryPhotoPreview(key, `${originalKB} KB → ${compressedKB} KB`);
        if (statusEl) statusEl.textContent = "";
      } catch (err) {
        if (statusEl) statusEl.textContent = `Failed to process image: ${err.message}`;
      }
    });
  });

  document.querySelectorAll(".remove-photo-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.photoKey;
      delete storyPhotos[key];
      const input = document.querySelector(`.story-photo-input[data-photo-key="${key}"]`);
      if (input) input.value = "";
      renderStoryPhotoPreview(key);
    });
  });

  const galleryUploadInput = document.getElementById("gallery-upload-input");
  if (galleryUploadInput) {
    galleryUploadInput.addEventListener("change", async () => {
      const files = Array.from(galleryUploadInput.files || []);
      const statusEl = document.getElementById("cms-status");
      for (const file of files) {
        try {
          const { dataUrl, originalKB, compressedKB } = await compressImage(file, 1200, 0.78);
          galleryPhotos.push({
            url: dataUrl,
            caption: "",
            meta: `${originalKB} KB → ${compressedKB} KB`,
          });
        } catch (err) {
          if (statusEl) statusEl.textContent = `Skipped "${file.name}": ${err.message}`;
        }
      }
      galleryUploadInput.value = "";
      renderAdminGallery();
    });
  }

  const bgMusicFileInput = document.getElementById("bg-music-file");
  const bgMusicUrlInput = document.getElementById("cms-music-url");
  const bgMusicPreview = document.getElementById("bg-music-preview");
  const bgMusicPlayer = document.getElementById("bg-music-player");
  const bgMusicMeta = document.getElementById("bg-music-meta");
  const removeBgMusicBtn = document.getElementById("remove-bg-music-btn");
  const previewClipBtn = document.getElementById("preview-clip-btn");
  const trimStartRange = document.getElementById("trim-start-range");
  const trimEndRange = document.getElementById("trim-end-range");
  const trimStartLabel = document.getElementById("trim-start-label");
  const trimEndLabel = document.getElementById("trim-end-label");
  const trimSummary = document.getElementById("trim-summary");
  const trimSelection = document.getElementById("trim-selection");

  function fmtSec(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, "0")}`;
  }

  function updateTrimUI() {
    const maxDur = Math.max(1, Math.floor(bgMusicDuration || Number(trimEndRange?.max) || 180));
    if (trimStartRange) trimStartRange.max = maxDur;
    if (trimEndRange) trimEndRange.max = maxDur;

    if (bgMusicEnd > maxDur || bgMusicEnd <= 0) {
      bgMusicEnd = bgMusicDuration ? Math.floor(bgMusicDuration) : 0;
    }
    if (bgMusicStart >= (bgMusicEnd || maxDur)) {
      bgMusicStart = Math.max(0, (bgMusicEnd || maxDur) - 1);
    }

    if (trimStartRange) trimStartRange.value = bgMusicStart;
    if (trimEndRange) trimEndRange.value = bgMusicEnd || maxDur;
    if (trimStartLabel) trimStartLabel.textContent = `${fmtSec(bgMusicStart)} (${bgMusicStart}s)`;
    const endDisplay = bgMusicEnd > 0 ? `${fmtSec(bgMusicEnd)} (${bgMusicEnd}s)` : "End";
    if (trimEndLabel) trimEndLabel.textContent = endDisplay;

    const effectiveEnd = bgMusicEnd > 0 ? bgMusicEnd : maxDur;
    const clipLen = Math.max(0, effectiveEnd - bgMusicStart);
    if (trimSummary) {
      trimSummary.textContent = `${fmtSec(bgMusicStart)} – ${bgMusicEnd > 0 ? fmtSec(bgMusicEnd) : "End"} (${clipLen}s)`;
    }
    if (trimSelection) {
      const leftPct = (bgMusicStart / maxDur) * 100;
      const widthPct = Math.max(2, ((effectiveEnd - bgMusicStart) / maxDur) * 100);
      trimSelection.style.left = `${leftPct}%`;
      trimSelection.style.width = `${Math.min(100 - leftPct, widthPct)}%`;
    }
  }

  let bgMusicBlobUrl = "";

  async function resolveInstantAudioSrc(url) {
    if (!url) return "";
    if (url.startsWith("data:") || url.startsWith("blob:")) return url;
    try {
      const res = await fetch(url);
      if (!res.ok) return url;
      const blob = await res.blob();
      if (bgMusicBlobUrl) URL.revokeObjectURL(bgMusicBlobUrl);
      bgMusicBlobUrl = URL.createObjectURL(blob);
      return bgMusicBlobUrl;
    } catch {
      return url;
    }
  }

  async function renderBgMusicPreview() {
    if (!bgMusicPreview || !bgMusicPlayer) return;
    if (!bgMusicUrl) {
      bgMusicPreview.hidden = true;
      bgMusicPlayer.removeAttribute("src");
      return;
    }
    bgMusicPreview.hidden = false;
    if (bgMusicMeta) bgMusicMeta.textContent = bgMusicName || "Custom Audio";
    const instantSrc = await resolveInstantAudioSrc(bgMusicUrl);
    if (bgMusicPlayer.src !== instantSrc) {
      bgMusicPlayer.src = instantSrc;
    }
    updateTrimUI();
  }

  function playPlayerFromStart() {
    if (!bgMusicPlayer || !bgMusicPlayer.src) return;
    const seekAndPlay = () => {
      try {
        bgMusicPlayer.currentTime = bgMusicStart || 0;
      } catch {
        // ignore
      }
      bgMusicPlayer.play().catch(() => {});
    };
    if (bgMusicPlayer.readyState >= 1) {
      seekAndPlay();
    } else {
      bgMusicPlayer.addEventListener("loadedmetadata", seekAndPlay, { once: true });
      bgMusicPlayer.load();
    }
  }

  if (bgMusicPlayer) {
    bgMusicPlayer.addEventListener("loadedmetadata", () => {
      if (Number.isFinite(bgMusicPlayer.duration) && bgMusicPlayer.duration > 0) {
        bgMusicDuration = Math.floor(bgMusicPlayer.duration);
        if (!bgMusicEnd || bgMusicEnd > bgMusicDuration) {
          bgMusicEnd = bgMusicDuration;
        }
        updateTrimUI();
        if (bgMusicStart > 0 && bgMusicPlayer.currentTime < bgMusicStart) {
          bgMusicPlayer.currentTime = bgMusicStart;
        }
      }
    });
    bgMusicPlayer.addEventListener("timeupdate", () => {
      if (bgMusicStart > 0 && bgMusicPlayer.currentTime < bgMusicStart - 0.5) {
        bgMusicPlayer.currentTime = bgMusicStart;
      }
      if (bgMusicEnd > bgMusicStart && bgMusicPlayer.currentTime >= bgMusicEnd) {
        bgMusicPlayer.currentTime = bgMusicStart;
      }
    });
  }

  if (trimStartRange) {
    trimStartRange.addEventListener("input", () => {
      bgMusicStart = Number(trimStartRange.value) || 0;
      const maxDur = Math.floor(bgMusicDuration || Number(trimEndRange?.max) || 180);
      const effectiveEnd = bgMusicEnd > 0 ? bgMusicEnd : maxDur;
      if (bgMusicStart >= effectiveEnd) {
        bgMusicStart = Math.max(0, effectiveEnd - 1);
      }
      updateTrimUI();
      if (bgMusicPlayer && bgMusicPlayer.readyState >= 1) {
        bgMusicPlayer.currentTime = bgMusicStart;
      }
    });
    trimStartRange.addEventListener("change", () => {
      playPlayerFromStart();
    });
  }

  if (trimEndRange) {
    trimEndRange.addEventListener("input", () => {
      bgMusicEnd = Number(trimEndRange.value) || 0;
      if (bgMusicEnd <= bgMusicStart) {
        bgMusicEnd = Math.min(Number(trimEndRange.max) || 180, bgMusicStart + 1);
      }
      updateTrimUI();
    });
  }

  if (previewClipBtn && bgMusicPlayer) {
    previewClipBtn.addEventListener("click", () => {
      playPlayerFromStart();
    });
  }

  const bgMusicHint = document.getElementById("bg-music-hint");

  async function uploadToVercelBlob(file, folder, onProgress) {
    const mod = await import("https://esm.sh/@vercel/blob@3.0.1/client");
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const uploader = blobMode === "oidc" ? mod.uploadPresigned : mod.upload;
    const blob = await uploader(`${folder}/${safeName}`, file, {
      access: "public",
      handleUploadUrl: "/api/blob-upload",
      onUploadProgress: ({ percentage }) => {
        if (onProgress) onProgress(Math.round(percentage));
      },
    });
    return blob.url;
  }

  if (bgMusicFileInput) {
    bgMusicFileInput.addEventListener("change", async () => {
      const file = bgMusicFileInput.files?.[0];
      if (!file) return;
      const statusEl = document.getElementById("cms-status");
      const maxSize = blobConnected ? 25 * 1024 * 1024 : 10 * 1024 * 1024;
      if (file.size > maxSize) {
        const msg = `File terlalu besar (maks. ${blobConnected ? "25 MB" : "10 MB"}).`;
        if (bgMusicHint) {
          bgMusicHint.textContent = msg;
          bgMusicHint.style.color = "var(--rose-dark)";
        }
        if (statusEl) statusEl.textContent = msg;
        bgMusicFileInput.value = "";
        return;
      }

      if (bgMusicHint) {
        bgMusicHint.style.color = "var(--gold-dark)";
        bgMusicHint.textContent = blobConnected ? "Uploading to Vercel Blob CDN... 0%" : "Reading audio...";
      }

      try {
        let uploadedUrl = "";

        if (blobConnected) {
          uploadedUrl = await uploadToVercelBlob(file, "music", (pct) => {
            if (bgMusicHint) bgMusicHint.textContent = `Uploading to Vercel Blob CDN... ${pct}%`;
          });
        } else {
          const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error("Failed to read audio file"));
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(file);
          });

          const base64 = String(dataUrl).split(",")[1] || "";
          const chunkSize = 1400000;
          const totalChunks = Math.max(1, Math.ceil(base64.length / chunkSize));

          for (let i = 0; i < totalChunks; i++) {
            if (bgMusicHint) {
              bgMusicHint.textContent = `Uploading to DB... ${Math.round(((i + 1) / totalChunks) * 100)}%`;
            }
            const chunk = base64.slice(i * chunkSize, (i + 1) * chunkSize);
            const res = await fetch("/api/media", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                id: "bg_music",
                mimeType: file.type || "audio/mpeg",
                fileName: file.name,
                chunkIndex: i,
                totalChunks,
                chunk,
              }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              throw new Error(data.error || `Upload failed (HTTP ${res.status})`);
            }
            if (data.url) uploadedUrl = data.url;
          }
        }

        const instantSrc = URL.createObjectURL(file);
        if (bgMusicBlobUrl) URL.revokeObjectURL(bgMusicBlobUrl);
        bgMusicBlobUrl = instantSrc;
        bgMusicUrl = uploadedUrl || `/api/media?id=bg_music&v=${Date.now()}`;
        bgMusicName = `${file.name} (${Math.round(file.size / 1024)} KB)`;
        bgMusicStart = 0;
        bgMusicEnd = 0;
        bgMusicDuration = 0;
        if (bgMusicUrlInput) bgMusicUrlInput.value = blobConnected ? bgMusicUrl : "";
        if (bgMusicHint) {
          bgMusicHint.style.color = "var(--gold-dark)";
          bgMusicHint.textContent = `Uploaded${blobConnected ? " to Vercel Blob" : ""}: ${file.name} — klik Save & Publish Changes!`;
        }
        if (bgMusicPreview && bgMusicPlayer) {
          bgMusicPreview.hidden = false;
          bgMusicPlayer.src = instantSrc;
          if (bgMusicMeta) bgMusicMeta.textContent = bgMusicName;
          updateTrimUI();
        }
        if (statusEl) statusEl.textContent = "";
      } catch (err) {
        if (bgMusicHint) {
          bgMusicHint.style.color = "var(--rose-dark)";
          bgMusicHint.textContent = `Upload gagal: ${err.message}`;
        }
      }
    });
  }

  if (bgMusicUrlInput) {
    bgMusicUrlInput.addEventListener("input", () => {
      const val = bgMusicUrlInput.value.trim();
      if (val) {
        bgMusicUrl = val;
        bgMusicName = "External Audio URL";
      } else if (!bgMusicFileInput?.files?.length) {
        bgMusicUrl = "";
        bgMusicName = "";
      }
      renderBgMusicPreview();
    });
  }

  if (removeBgMusicBtn) {
    removeBgMusicBtn.addEventListener("click", async () => {
      if (bgMusicUrl && bgMusicUrl.includes("blob.vercel-storage.com")) {
        fetch(`/api/blob-upload?url=${encodeURIComponent(bgMusicUrl)}`, { method: "DELETE" }).catch(() => {});
      }
      bgMusicUrl = "";
      bgMusicName = "";
      bgMusicStart = 0;
      bgMusicEnd = 0;
      bgMusicDuration = 0;
      if (bgMusicFileInput) bgMusicFileInput.value = "";
      if (bgMusicUrlInput) bgMusicUrlInput.value = "";
      if (bgMusicHint) {
        bgMusicHint.style.color = "var(--ink-muted)";
        bgMusicHint.textContent = "No background music uploaded yet";
      }
      renderBgMusicPreview();
    });
  }

  async function loadContent() {
    storyPhotos = {};
    galleryPhotos = [];
    bgMusicUrl = "";
    bgMusicName = "";
    bgMusicStart = 0;
    bgMusicEnd = 0;
    bgMusicDuration = 0;
    try {
      const res = await fetch("/api/content");
      const { content } = await res.json();
      if (!content) {
        ["story1Photo", "story2Photo", "story3Photo", "story4Photo"].forEach((k) => renderStoryPhotoPreview(k));
        renderAdminGallery();
        renderBgMusicPreview();
        renderAdminPalette();
        return;
      }
      Object.entries(cmsFields).forEach(([key, id]) => {
        const el = document.getElementById(id);
        if (el && content[key] !== undefined) el.value = content[key];
      });
      ["story1Photo", "story2Photo", "story3Photo", "story4Photo"].forEach((k) => {
        if (content[k]) {
          storyPhotos[k] = content[k];
          renderStoryPhotoPreview(k, "Saved in DB");
        } else {
          renderStoryPhotoPreview(k);
        }
      });
      galleryPhotos = Array.isArray(content.galleryPhotos) ? content.galleryPhotos : [];
      renderAdminGallery();
      if (content.bgMusicUrl) {
        bgMusicUrl = content.bgMusicUrl;
        bgMusicName = content.bgMusicName || "Saved Background Music";
        bgMusicStart = Number(content.bgMusicStart) || 0;
        bgMusicEnd = Number(content.bgMusicEnd) || 0;
        if (bgMusicUrlInput && !bgMusicUrl.startsWith("data:")) {
          bgMusicUrlInput.value = bgMusicUrl;
        }
      }
      if (content.chatTemplate && chatTemplateEl) {
        chatTemplateEl.value = content.chatTemplate;
        localStorage.setItem("ma_chat_template_v1", content.chatTemplate);
        renderGuests();
      }
      if (Array.isArray(content.dressPalette)) {
        selectedPalette = content.dressPalette.map((p) => ({ ...p }));
      }
      renderAdminPalette();
      renderBgMusicPreview();
    } catch {
      renderAdminGallery();
      renderAdminPalette();
      renderBgMusicPreview();
    }
  }

  document.getElementById("cms-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const statusEl = document.getElementById("cms-status");
    statusEl.textContent = "Saving...";
    const content = {};
    Object.entries(cmsFields).forEach(([key, id]) => {
      const val = document.getElementById(id).value.trim();
      if (val) content[key] = val;
    });
    ["story1Photo", "story2Photo", "story3Photo", "story4Photo"].forEach((k) => {
      if (storyPhotos[k]) content[k] = storyPhotos[k];
    });
    if (galleryPhotos.length) {
      content.galleryPhotos = galleryPhotos.map(({ url, caption }) => ({ url, caption: caption || "" }));
    }
    if (bgMusicUrl) {
      content.bgMusicUrl = bgMusicUrl;
      content.bgMusicName = bgMusicName || "Custom Background Music";
      content.bgMusicStart = Number(bgMusicStart) || 0;
      content.bgMusicEnd = Number(bgMusicEnd) || 0;
    }
    if (chatTemplateEl && chatTemplateEl.value.trim()) {
      content.chatTemplate = chatTemplateEl.value;
    }
    content.dressPalette = selectedPalette;
    try {
      const res = await fetch("/api/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      statusEl.textContent = res.ok ? "Saved & published to live site!" : (data.error || "Failed to save.");
    } catch {
      statusEl.textContent = "Network error while saving.";
    }
  });

  // RSVP & Wishes Manager
  async function loadRsvps() {
    try {
      const res = await fetch("/api/rsvp?all=1");
      const data = await res.json();
      allRsvps = Array.isArray(data.items) ? data.items : [];
      renderRsvps();
    } catch {
      allRsvps = [];
      renderRsvps();
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  function renderRsvps() {
    const query = (document.getElementById("rsvp-search").value || "").toLowerCase();
    const filtered = allRsvps.filter(
      (r) => r.name.toLowerCase().includes(query) || r.wish.toLowerCase().includes(query)
    );

    const attending = allRsvps.filter((r) => r.status === "Attending");
    const unable = allRsvps.filter((r) => r.status !== "Attending");
    const pax = attending.reduce((acc, r) => acc + (Number(r.guests) || 1), 0);

    document.getElementById("stat-total").textContent = allRsvps.length;
    document.getElementById("stat-attending").textContent = attending.length;
    document.getElementById("stat-unable").textContent = unable.length;
    document.getElementById("stat-pax").textContent = pax;

    const list = document.getElementById("rsvp-admin-list");
    if (!filtered.length) {
      list.innerHTML = `<p style="color: var(--ink-muted); font-size: 13px;">No RSVP responses yet.</p>`;
      return;
    }

    list.innerHTML = filtered
      .map(
        (r) => `
      <div class="rsvp-admin-row ${r.is_hidden ? "is-hidden" : ""}">
        <div style="flex: 1; min-width: 220px;">
          <div style="display:flex; gap:10px; align-items:center; margin-bottom:4px;">
            <strong>${escapeHtml(r.name)}</strong>
            <span class="wish-badge">${escapeHtml(r.status)} · ${r.guests} pax</span>
            ${r.is_hidden ? '<span class="wish-badge" style="color:#888;">(Hidden)</span>' : ""}
          </div>
          <p class="wish-body">${escapeHtml(r.wish)}</p>
        </div>
        <div style="display:flex; gap:8px; align-items:center;">
          <button class="mini-btn" data-toggle-id="${r.id}" data-hidden="${r.is_hidden}">${r.is_hidden ? "Unhide" : "Hide"}</button>
          <button class="mini-btn danger" data-delete-id="${r.id}">Delete</button>
        </div>
      </div>`
      )
      .join("");

    list.querySelectorAll("[data-toggle-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.toggleId;
        const currentlyHidden = btn.dataset.hidden === "true";
        await fetch("/api/rsvp", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, is_hidden: !currentlyHidden }),
        });
        loadRsvps();
      });
    });

    list.querySelectorAll("[data-delete-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Delete this RSVP entry permanently?")) return;
        await fetch(`/api/rsvp?id=${btn.dataset.deleteId}`, { method: "DELETE" });
        loadRsvps();
      });
    });
  }

  document.getElementById("rsvp-search").addEventListener("input", renderRsvps);
  document.getElementById("refresh-rsvp-btn").addEventListener("click", loadRsvps);

  document.getElementById("export-csv-btn").addEventListener("click", () => {
    const header = ["Name", "Status", "Guests", "Wish", "Hidden", "Created At"];
    const rows = allRsvps.map((r) => [
      `"${String(r.name).replace(/"/g, '""')}"`,
      `"${r.status}"`,
      r.guests,
      `"${String(r.wish).replace(/"/g, '""')}"`,
      r.is_hidden,
      `"${r.created_at || ""}"`,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Matias-Avrina-RSVP.csv";
    a.click();
    URL.revokeObjectURL(url);
  });

  // =========================================================
  // TAB 3: INVITED GUESTS BOARD & 1-CLICK SHARE
  // =========================================================
  let invitedGuests = [];
  const DEFAULT_CHAT_TEMPLATE = `Kepada Yth.\n{name}\n\nDengan penuh sukacita, kami mengundang Anda untuk hadir dan memberikan doa restu pada acara pernikahan kami:\n\nMatias Austin & Erisa Avrina Christa\nSabtu, 6 Februari 2027\n\nInformasi lengkap acara, navigasi lokasi, & RSVP dapat diakses melalui tautan undangan personal berikut:\n{url}\n\nMerupakan suatu kehormatan bagi kami apabila Anda berkenan hadir.\nTerima kasih.`;

  const chatTemplateEl = document.getElementById("guest-chat-template");
  const saveTemplateBtn = document.getElementById("save-template-btn");
  const resetTemplateBtn = document.getElementById("reset-template-btn");
  const templateSaveStatus = document.getElementById("template-save-status");

  if (chatTemplateEl) {
    chatTemplateEl.value = localStorage.getItem("ma_chat_template_v1") || DEFAULT_CHAT_TEMPLATE;
    chatTemplateEl.addEventListener("input", () => {
      localStorage.setItem("ma_chat_template_v1", chatTemplateEl.value);
    });
  }

  if (saveTemplateBtn && chatTemplateEl) {
    saveTemplateBtn.addEventListener("click", async () => {
      localStorage.setItem("ma_chat_template_v1", chatTemplateEl.value);
      if (templateSaveStatus) templateSaveStatus.textContent = "Saving...";
      try {
        const currentRes = await fetch("/api/content");
        const currentData = await currentRes.json().catch(() => ({}));
        const merged = { ...(currentData.content || {}), chatTemplate: chatTemplateEl.value };
        const res = await fetch("/api/content", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: merged }),
        });
        if (templateSaveStatus) {
          templateSaveStatus.textContent = res.ok ? "Template saved!" : "Saved locally (DB offline)";
        }
      } catch {
        if (templateSaveStatus) templateSaveStatus.textContent = "Saved locally";
      }
      renderGuests();
    });
  }

  if (resetTemplateBtn && chatTemplateEl) {
    resetTemplateBtn.addEventListener("click", () => {
      chatTemplateEl.value = DEFAULT_CHAT_TEMPLATE;
      localStorage.setItem("ma_chat_template_v1", DEFAULT_CHAT_TEMPLATE);
      if (templateSaveStatus) templateSaveStatus.textContent = "Reset to default";
      renderGuests();
    });
  }

  async function loadGuests() {
    try {
      const res = await fetch("/api/guests");
      const data = await res.json();
      invitedGuests = Array.isArray(data.guests) ? data.guests : [];
      renderGuests();
    } catch {
      invitedGuests = [];
      renderGuests();
    }
  }

  function buildGuestUrl(guest) {
    return `${window.location.origin}/?guest=${encodeURIComponent(guest.slug)}`;
  }

  function buildInviteMessage(guest) {
    const url = buildGuestUrl(guest);
    const tpl = (chatTemplateEl && chatTemplateEl.value) || DEFAULT_CHAT_TEMPLATE;
    return tpl
      .replace(/\{name\}/gi, guest.name)
      .replace(/\{url\}/gi, url);
  }

  function buildWaLink(guest) {
    const msg = buildInviteMessage(guest);
    const cleanPhone = String(guest.phone || "").replace(/[^\d]/g, "");
    return cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }

  function renderGuests() {
    const q = (document.getElementById("guest-search").value || "").toLowerCase();
    const filtered = invitedGuests.filter((g) => g.name.toLowerCase().includes(q));
    const list = document.getElementById("guests-board-list");
    if (!filtered.length) {
      list.innerHTML = `<p style="color: var(--ink-muted); font-size: 13px;">No invited guests on the board yet.</p>`;
      return;
    }

    list.innerHTML = filtered
      .map(
        (g) => `
      <div class="rsvp-admin-row">
        <div style="flex:1; min-width:220px;">
          <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:4px;">
            <strong>${escapeHtml(g.name)}</strong>
            <span class="wish-badge">${g.max_pax} pax</span>
            <span class="wish-badge" style="color:${g.is_sent ? "var(--gold-dark)" : "var(--rose)"};">
              ${g.is_sent ? "Sent" : "Pending"}
            </span>
          </div>
          <p class="wish-body" style="font-size:11.5px; word-break:break-all;">${escapeHtml(buildGuestUrl(g))}</p>
        </div>
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <button class="mini-btn" style="background:var(--rose); color:var(--cream-light); border-color:var(--rose);" data-copy-msg-id="${g.id}">Copy Pesan</button>
          <button class="mini-btn" data-copy-slug="${escapeHtml(g.slug)}">Copy Link</button>
          <a class="mini-btn" style="text-decoration:none;"
             href="${buildWaLink(g)}" target="_blank" rel="noopener noreferrer" data-share-id="${g.id}">
            Share WA
          </a>
          <button class="mini-btn" data-sent-id="${g.id}" data-sent="${g.is_sent}">${g.is_sent ? "Mark Pending" : "Mark Sent"}</button>
          <button class="mini-btn danger" data-del-guest="${g.id}">Delete</button>
        </div>
      </div>`
      )
      .join("");

    list.querySelectorAll("[data-copy-msg-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const g = invitedGuests.find((x) => String(x.id) === String(btn.dataset.copyMsgId));
        if (!g) return;
        const msg = buildInviteMessage(g);
        await navigator.clipboard.writeText(msg);
        btn.textContent = "Pesan Copied!";
        if (!g.is_sent) {
          await fetch("/api/guests", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: g.id, is_sent: true }),
          });
          g.is_sent = true;
          setTimeout(() => renderGuests(), 900);
        } else {
          setTimeout(() => (btn.textContent = "Copy Pesan"), 1600);
        }
      });
    });

    list.querySelectorAll("[data-copy-slug]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const g = invitedGuests.find((x) => x.slug === btn.dataset.copySlug);
        if (!g) return;
        await navigator.clipboard.writeText(buildGuestUrl(g));
        btn.textContent = "Copied!";
        setTimeout(() => (btn.textContent = "Copy Link"), 1600);
      });
    });

    list.querySelectorAll("[data-share-id]").forEach((link) => {
      link.addEventListener("click", async () => {
        await fetch("/api/guests", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: Number(link.dataset.shareId), is_sent: true }),
        });
        loadGuests();
      });
    });

    list.querySelectorAll("[data-sent-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const currentlySent = btn.dataset.sent === "true";
        await fetch("/api/guests", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: Number(btn.dataset.sentId), is_sent: !currentlySent }),
        });
        loadGuests();
      });
    });

    list.querySelectorAll("[data-del-guest]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Remove this guest from the board?")) return;
        await fetch(`/api/guests?id=${btn.dataset.delGuest}`, { method: "DELETE" });
        loadGuests();
      });
    });
  }

  document.getElementById("add-guest-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("admin-guest-name").value.trim();
    const phone = document.getElementById("admin-guest-phone").value.trim();
    const max_pax = Number(document.getElementById("admin-guest-pax").value) || 2;
    if (!name) return;
    const res = await fetch("/api/guests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, phone, max_pax }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      alert(data.error || "Failed to add guest.");
      return;
    }
    e.target.reset();
    loadGuests();
  });

  document.getElementById("guest-search").addEventListener("input", renderGuests);
  document.getElementById("refresh-guests-btn").addEventListener("click", loadGuests);

  // =========================================================
  // TAB 4: MCP TOKEN GENERATOR & CONFIG
  // =========================================================
  const mcpEndpointEl = document.getElementById("mcp-endpoint-url");
  const mcpSnippetEl = document.getElementById("mcp-config-snippet");

  function renderMcpSnippet(tokenPlaceholder = "<YOUR_MCP_TOKEN>") {
    const endpoint = `${window.location.origin}/api/mcp`;
    if (mcpEndpointEl) mcpEndpointEl.textContent = endpoint;
    const cfg = {
      mcpServers: {
        "wedding-invite": {
          url: endpoint,
          headers: {
            Authorization: `Bearer ${tokenPlaceholder}`,
          },
        },
      },
    };
    if (mcpSnippetEl) mcpSnippetEl.textContent = JSON.stringify(cfg, null, 2);
  }
  renderMcpSnippet();

  async function loadMcpTokens() {
    try {
      const res = await fetch("/api/mcp-tokens");
      const data = await res.json();
      const tokens = Array.isArray(data.tokens) ? data.tokens : [];
      const list = document.getElementById("mcp-tokens-list");
      if (!tokens.length) {
        list.innerHTML = `<p style="color: var(--ink-muted); font-size: 13px;">No MCP tokens generated yet.</p>`;
        return;
      }
      list.innerHTML = tokens
        .map(
          (t) => `
        <div class="rsvp-admin-row">
          <div>
            <strong>${escapeHtml(t.label)}</strong>
            <p class="wish-body" style="font-size:12px;"><code>${escapeHtml(t.token_prefix)}</code></p>
          </div>
          <button class="mini-btn danger" data-revoke-token="${t.id}">Revoke</button>
        </div>`
        )
        .join("");

      list.querySelectorAll("[data-revoke-token]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Revoke this MCP token? AI clients using it will lose access.")) return;
          await fetch(`/api/mcp-tokens?id=${btn.dataset.revokeToken}`, { method: "DELETE" });
          loadMcpTokens();
        });
      });
    } catch {
      // ignore
    }
  }

  document.getElementById("mcp-token-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const label = document.getElementById("mcp-token-label").value.trim() || "Muse AI";
    const res = await fetch("/api/mcp-tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      alert(data.error || "Failed to generate MCP token.");
      return;
    }
    if (data.token) {
      document.getElementById("mcp-new-token-box").hidden = false;
      document.getElementById("mcp-raw-token").textContent = data.token;
      renderMcpSnippet(data.token);
      e.target.reset();
      loadMcpTokens();
    }
  });

  document.getElementById("copy-raw-token").addEventListener("click", async () => {
    const t = document.getElementById("mcp-raw-token").textContent;
    await navigator.clipboard.writeText(t);
    document.getElementById("copy-raw-token").textContent = "COPIED!";
    setTimeout(() => (document.getElementById("copy-raw-token").textContent = "COPY TOKEN"), 1600);
  });

  document.getElementById("copy-mcp-config").addEventListener("click", async () => {
    await navigator.clipboard.writeText(mcpSnippetEl.textContent);
    document.getElementById("copy-mcp-config").textContent = "COPIED CONFIG!";
    setTimeout(() => (document.getElementById("copy-mcp-config").textContent = "COPY JSON CONFIG"), 1600);
  });

  checkSession();
})();
