(() => {
  "use strict";

  // =========================================================
  // 1. PERSONALIZED GUEST NAME (?guest=slug or ?to=Name) & LIVE CMS
  // =========================================================
  const params = new URLSearchParams(window.location.search);
  const rawGuest = params.get("to");
  const guestSlug = params.get("guest");
  const guestName = rawGuest && rawGuest.trim() ? rawGuest.trim() : "Honored Guest";
  const guestDisplay = document.getElementById("guest-name-display");
  const rsvpNameInput = document.getElementById("rsvp-name");
  if (guestDisplay) guestDisplay.textContent = guestName;
  if (rsvpNameInput && rawGuest) rsvpNameInput.value = guestName;

  function syncDynamicVisibility() {
    document.querySelectorAll(".timeline-item").forEach((item) => {
      const p = item.querySelector("[data-cms]");
      if (p) item.hidden = !p.textContent.trim();
    });
    document.querySelectorAll("[data-cms-href]").forEach((a) => {
      const href = a.getAttribute("href");
      a.hidden = !href || href === "#";
    });
  }
  syncDynamicVisibility();

  async function hydrateFromApi() {
    if (window.location.protocol === "file:") return;
    try {
      if (guestSlug) {
        const gRes = await fetch(`/api/guests?slug=${encodeURIComponent(guestSlug)}`);
        const gData = await gRes.json();
        if (gData.guest) {
          if (guestDisplay) guestDisplay.textContent = gData.guest.name;
          if (rsvpNameInput) rsvpNameInput.value = gData.guest.name;
        }
      }
      const cRes = await fetch("/api/content");
      const cData = await cRes.json();
      if (cData.content) {
        Object.entries(cData.content).forEach(([key, val]) => {
          if (typeof val === "string") {
            document.querySelectorAll(`[data-cms="${key}"]`).forEach((el) => {
              el.textContent = val;
            });
            document.querySelectorAll(`[data-cms-href="${key}"]`).forEach((el) => {
              el.href = val;
            });
            document.querySelectorAll(`[data-cms-img="${key}"]`).forEach((img) => {
              if (val) {
                img.src = val;
                img.hidden = false;
              }
            });
          }
        });
        if (Array.isArray(cData.content.galleryPhotos) && cData.content.galleryPhotos.length) {
          renderDynamicGallery(cData.content.galleryPhotos);
        }
        if (cData.content.bgMusicUrl && bgAudio) {
          bgMusicStart = Number(cData.content.bgMusicStart) || 0;
          bgMusicEnd = Number(cData.content.bgMusicEnd) || 0;
          const rawUrl = cData.content.bgMusicUrl;
          if (rawUrl.startsWith("data:") || rawUrl.startsWith("blob:")) {
            bgAudio.src = rawUrl;
          } else {
            fetch(rawUrl)
              .then((r) => (r.ok ? r.blob() : null))
              .then((blob) => {
                if (blob) {
                  bgAudio.src = URL.createObjectURL(blob);
                } else {
                  bgAudio.src = rawUrl;
                }
                bgAudio.volume = 0.65;
                if (isPlaying) {
                  clearInterval(chordInterval);
                  playCustomTrack();
                }
              })
              .catch(() => {
                bgAudio.src = rawUrl;
              });
          }
          bgAudio.volume = 0.65;
          if (isPlaying && bgAudio.getAttribute("src")) {
            clearInterval(chordInterval);
            playCustomTrack();
          }
        }
        syncDynamicVisibility();
      }
    } catch {
      // Fallback to static state
    }
  }
  hydrateFromApi();

  // =========================================================
  // 2. 3D DEPTH GOLD DUST PARTICLE CANVAS + BURST
  // =========================================================
  const canvas = document.getElementById("gold-dust-canvas");
  const ctx = canvas.getContext("2d");
  let particles = [];
  let burstParticles = [];
  let pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  function initParticles() {
    const count = Math.min(75, Math.floor(window.innerWidth / 18));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      z: 0.3 + Math.random() * 1.2,
      r: 0.9 + Math.random() * 2.1,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -0.15 - Math.random() * 0.35,
      alpha: 0.25 + Math.random() * 0.5,
      rose: Math.random() > 0.78,
    }));
  }
  initParticles();

  function triggerCelebrationBurst() {
    for (let i = 0; i < 60; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 6;
      burstParticles.push({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        r: 2 + Math.random() * 3,
        life: 1,
        rose: Math.random() > 0.45,
      });
    }
  }

  function animateCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const pxOffset = (pointer.x / canvas.width - 0.5) * 18;
    const pyOffset = (pointer.y / canvas.height - 0.5) * 18;

    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -10) p.y = canvas.height + 10;
      if (p.x < -10) p.x = canvas.width + 10;
      if (p.x > canvas.width + 10) p.x = -10;

      const drawX = p.x + pxOffset * p.z;
      const drawY = p.y + pyOffset * p.z;

      ctx.beginPath();
      ctx.arc(drawX, drawY, p.r * p.z, 0, Math.PI * 2);
      ctx.fillStyle = p.rose
        ? `rgba(184, 92, 123, ${p.alpha * 0.65})`
        : `rgba(185, 154, 73, ${p.alpha})`;
      ctx.fill();
    }

    for (let i = burstParticles.length - 1; i >= 0; i--) {
      const b = burstParticles[i];
      b.x += b.vx;
      b.y += b.vy;
      b.vy += 0.12;
      b.life -= 0.016;
      if (b.life <= 0) {
        burstParticles.splice(i, 1);
        continue;
      }
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = b.rose
        ? `rgba(184, 92, 123, ${b.life})`
        : `rgba(185, 154, 73, ${b.life})`;
      ctx.fill();
    }

    requestAnimationFrame(animateCanvas);
  }
  animateCanvas();

  // =========================================================
  // 3. POINTER-REACTIVE FOIL SHEEN & MAGNETIC CURSOR
  // =========================================================
  const cursorDot = document.getElementById("cursor-dot");
  const cursorRing = document.getElementById("cursor-ring");
  let ringPos = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

  window.addEventListener("pointermove", (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    const mx = ((e.clientX / window.innerWidth) * 100).toFixed(1) + "%";
    const my = ((e.clientY / window.innerHeight) * 100).toFixed(1) + "%";
    document.documentElement.style.setProperty("--mx", mx);
    document.documentElement.style.setProperty("--my", my);

    if (cursorDot) {
      cursorDot.style.opacity = "1";
      cursorDot.style.left = `${e.clientX}px`;
      cursorDot.style.top = `${e.clientY}px`;
    }
    if (cursorRing) {
      cursorRing.style.opacity = "1";
    }
  });

  function animateCursor() {
    if (cursorRing) {
      ringPos.x += (pointer.x - ringPos.x) * 0.16;
      ringPos.y += (pointer.y - ringPos.y) * 0.16;
      cursorRing.style.left = `${ringPos.x}px`;
      cursorRing.style.top = `${ringPos.y}px`;
    }
    requestAnimationFrame(animateCursor);
  }
  animateCursor();

  document.querySelectorAll(".magnetic").forEach((el) => {
    el.addEventListener("mouseenter", () => cursorRing && cursorRing.classList.add("is-hover"));
    el.addEventListener("mouseleave", () => {
      cursorRing && cursorRing.classList.remove("is-hover");
      el.style.transform = "";
    });
    el.addEventListener("mousemove", (e) => {
      const rect = el.getBoundingClientRect();
      const dx = (e.clientX - rect.left - rect.width / 2) * 0.16;
      const dy = (e.clientY - rect.top - rect.height / 2) * 0.16;
      el.style.transform = `translate(${dx}px, ${dy}px)`;
    });
  });

  // =========================================================
  // 4. KINETIC PRELOADER & COVER CURTAIN
  // =========================================================
  const curtain = document.getElementById("opening-curtain");
  const preloaderFill = document.getElementById("preloader-fill");
  const preloaderPercent = document.getElementById("preloader-percent");
  const curtainReveal = document.getElementById("curtain-reveal");
  const openBtn = document.getElementById("open-invitation-btn");
  const floatingNav = document.getElementById("floating-nav");

  function runPreloader() {
    let pct = 0;
    const timer = setInterval(() => {
      pct += 5;
      if (pct >= 100) {
        pct = 100;
        clearInterval(timer);
      }
      if (preloaderFill) preloaderFill.style.width = `${pct}%`;
      if (preloaderPercent) preloaderPercent.textContent = `${String(pct).padStart(2, "0")}%`;
    }, 20);
  }
  runPreloader();

  // =========================================================
  // 5. AMBIENT WEB AUDIO PLAYER (OFFLINE SAFE)
  // =========================================================
  let audioCtx = null;
  let isPlaying = false;
  let chordInterval = null;
  let bgMusicStart = 0;
  let bgMusicEnd = 0;
  const bgAudio = document.getElementById("bg-audio");
  const audioToggle = document.getElementById("audio-toggle");
  const audioLabel = document.getElementById("audio-label");
  const waveform = document.getElementById("waveform");

  function playCustomTrack() {
    if (!bgAudio || !bgAudio.getAttribute("src")) return;
    bgAudio.volume = 0.65;
    const seekAndPlay = () => {
      if (bgMusicStart > 0 && bgAudio.currentTime < bgMusicStart) {
        try {
          bgAudio.currentTime = bgMusicStart;
        } catch {
          // ignore
        }
      }
      bgAudio.play().catch(() => {});
    };
    if (bgAudio.readyState >= 1) {
      seekAndPlay();
    } else {
      bgAudio.addEventListener("loadedmetadata", seekAndPlay, { once: true });
      bgAudio.load();
    }
  }

  if (bgAudio) {
    bgAudio.addEventListener("loadedmetadata", () => {
      if (bgMusicStart > 0 && bgAudio.currentTime < bgMusicStart) {
        bgAudio.currentTime = bgMusicStart;
      }
    });
    bgAudio.addEventListener("timeupdate", () => {
      if (bgMusicStart > 0 && bgAudio.currentTime < bgMusicStart - 0.5) {
        bgAudio.currentTime = bgMusicStart;
      }
      if (bgMusicEnd > bgMusicStart && bgAudio.currentTime >= bgMusicEnd) {
        bgAudio.currentTime = bgMusicStart;
      }
    });
  }

  function playWarmChord() {
    if (!audioCtx || !isPlaying) return;
    const chords = [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0],  // G6
    ];
    const chord = chords[Math.floor(Date.now() / 4000) % chords.length];
    const now = audioCtx.currentTime;

    chord.forEach((freq) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.018, now + 1.2);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.1);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 4.2);
    });
  }

  function setAudioState(playing) {
    isPlaying = playing;
    if (waveform) waveform.classList.toggle("is-playing", playing);
    if (audioLabel) audioLabel.textContent = playing ? "SOUND ON" : "SOUND OFF";
    const hasCustomTrack = Boolean(bgAudio && bgAudio.getAttribute("src"));

    if (playing) {
      if (hasCustomTrack) {
        clearInterval(chordInterval);
        playCustomTrack();
        return;
      }
      if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (AudioContext) audioCtx = new AudioContext();
      }
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
      playWarmChord();
      clearInterval(chordInterval);
      chordInterval = setInterval(playWarmChord, 4000);
    } else {
      clearInterval(chordInterval);
      if (bgAudio && !bgAudio.paused) bgAudio.pause();
    }
  }

  if (audioToggle) {
    audioToggle.addEventListener("click", () => setAudioState(!isPlaying));
  }

  // =========================================================
  // 6. LENIS SMOOTH SCROLL + GSAP SCROLL CHOREOGRAPHY
  // =========================================================
  let lenis = null;

  function initScrollAnimations() {
    if (window.Lenis) {
      lenis = new window.Lenis({ duration: 1.2, smoothWheel: true });
      function raf(time) {
        lenis.raf(time);
        requestAnimationFrame(raf);
      }
      requestAnimationFrame(raf);
    }

    if (!window.gsap || !window.ScrollTrigger) return;
    const { gsap, ScrollTrigger } = window;
    gsap.registerPlugin(ScrollTrigger);

    // Hero entrance (subtle y motion without hiding text)
    gsap.from(".reveal-text", {
      y: 18,
      duration: 0.85,
      stagger: 0.08,
      ease: "power3.out",
    });

    // Parallax numerals 02 / 06 / 27
    document.querySelectorAll(".numeral-row").forEach((row) => {
      const depth = parseFloat(row.dataset.depth || "0.2");
      gsap.to(row, {
        y: -140 * depth,
        ease: "none",
        scrollTrigger: {
          trigger: "#hero",
          start: "top top",
          end: "bottom top",
          scrub: true,
        },
      });
    });

    // Scroll-drawn botanical paths
    document.querySelectorAll(".scroll-draw").forEach((path) => {
      const len = path.getTotalLength ? path.getTotalLength() : 200;
      path.style.strokeDasharray = `${len}`;
      path.style.strokeDashoffset = `${len}`;
      gsap.to(path, {
        strokeDashoffset: 0,
        duration: 1.4,
        ease: "power2.out",
        scrollTrigger: {
          trigger: path.closest("section"),
          start: "top 75%",
          once: true,
        },
      });
    });

    // Timeline progress line
    const timelineProgress = document.getElementById("timeline-progress");
    if (timelineProgress) {
      gsap.to(timelineProgress, {
        height: "100%",
        ease: "none",
        scrollTrigger: {
          trigger: ".timeline-wrapper",
          start: "top 70%",
          end: "bottom 75%",
          scrub: true,
        },
      });
    }

    // Card reveals (clear transform after animation so hover/layout never overlap)
    [".count-card", ".event-card", ".timeline-item", ".gallery-card"].forEach((sel) => {
      gsap.from(sel, {
        y: 18,
        duration: 0.65,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform",
        scrollTrigger: {
          trigger: sel,
          start: "top 88%",
          once: true,
        },
      });
    });
  }

  function openInvitation() {
    document.body.classList.remove("is-locked");
    if (curtain) curtain.classList.add("is-opened");
    if (floatingNav) floatingNav.classList.add("is-visible");
    setAudioState(true);
    initScrollAnimations();
  }

  // Smooth scroll for navigation links and CTA anchors
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", (e) => {
      const targetId = anchor.getAttribute("href");
      if (!targetId || targetId === "#") return;
      const targetEl = document.querySelector(targetId);
      if (!targetEl) return;
      e.preventDefault();
      const offset = window.innerWidth <= 680 ? -56 : -76;
      if (lenis && typeof lenis.scrollTo === "function") {
        lenis.scrollTo(targetEl, {
          offset,
          duration: 1.25,
          easing: (t) => 1 - Math.pow(1 - t, 4),
        });
      } else {
        const top = targetEl.getBoundingClientRect().top + window.scrollY + offset;
        window.scrollTo({ top, behavior: "smooth" });
      }
    });
  });

  if (openBtn) openBtn.addEventListener("click", openInvitation);

  if (params.get("open") === "1") {
    document.body.classList.remove("is-locked");
    if (curtain) curtain.style.display = "none";
    if (floatingNav) floatingNav.classList.add("is-visible");
    initScrollAnimations();
  }

  // =========================================================
  // 7. LIVE COUNTDOWN & .ICS DOWNLOAD
  // =========================================================
  const targetTime = new Date("2027-02-06T15:00:00+07:00").getTime();
  const cdDays = document.getElementById("cd-days");
  const cdHours = document.getElementById("cd-hours");
  const cdMinutes = document.getElementById("cd-minutes");
  const cdSeconds = document.getElementById("cd-seconds");

  function updateCountdown() {
    const diff = Math.max(0, targetTime - Date.now());
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);

    if (cdDays) cdDays.textContent = String(d).padStart(3, "0");
    if (cdHours) cdHours.textContent = String(h).padStart(2, "0");
    if (cdMinutes) cdMinutes.textContent = String(m).padStart(2, "0");
    if (cdSeconds) cdSeconds.textContent = String(s).padStart(2, "0");
  }
  updateCountdown();
  setInterval(updateCountdown, 1000);

  const icsBtn = document.getElementById("ics-download-btn");
  if (icsBtn) {
    icsBtn.addEventListener("click", () => {
      const ics = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Matias & Avrina//Wedding//EN",
        "BEGIN:VEVENT",
        "DTSTART:20270206T080000Z",
        "DTEND:20270206T150000Z",
        "SUMMARY:Wedding of Matias Austin & Erisa Avrina Christa",
        "DESCRIPTION:Save the Date — 02.06.27",
        "LOCATION:Venue To Be Confirmed",
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\r\n");
      const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "Matias-Avrina-02-06-27.ics";
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  // =========================================================
  // 8. DRESS CODE SWATCHES & GALLERY LIGHTBOX
  // =========================================================
  const swatchNote = document.getElementById("swatch-note");
  document.querySelectorAll(".swatch-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".swatch-btn").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      if (swatchNote) swatchNote.textContent = `${btn.dataset.name} — ${btn.dataset.note}`;
    });
  });

  const lightbox = document.getElementById("lightbox-modal");
  const lightboxStage = document.getElementById("lightbox-stage");
  const lightboxCaption = document.getElementById("lightbox-caption");
  const lightboxClose = document.getElementById("lightbox-close");

  function bindLightbox() {
    document.querySelectorAll(".gallery-card").forEach((card) => {
      card.addEventListener("click", () => {
        if (!lightbox || !lightboxStage) return;
        lightboxStage.innerHTML = card.innerHTML;
        if (lightboxCaption) lightboxCaption.textContent = card.dataset.caption || "";
        lightbox.hidden = false;
      });
    });
  }
  bindLightbox();

  function renderDynamicGallery(photos) {
    const rail = document.getElementById("gallery-rail");
    const emptyNote = document.getElementById("gallery-empty-note");
    if (!rail) return;
    if (emptyNote) emptyNote.hidden = true;
    rail.innerHTML = photos
      .map(
        (p, idx) => `
      <figure class="gallery-card magnetic" data-index="${idx}" data-caption="${escapeHtml(p.caption || "")}">
        <img src="${p.url}" alt="${escapeHtml(p.caption || `Portrait ${idx + 1}`)}" loading="lazy" />
      </figure>`
      )
      .join("");
    bindLightbox();
  }

  if (lightboxClose) lightboxClose.addEventListener("click", () => (lightbox.hidden = true));
  if (lightbox) {
    lightbox.addEventListener("click", (e) => {
      if (e.target === lightbox) lightbox.hidden = true;
    });
  }

  // =========================================================
  // 9. RSVP & LIVE WISHES WALL (VERCEL NEON DB + LOCAL FALLBACK)
  // =========================================================
  const STORAGE_KEY = "matias_avrina_wishes_v1";
  const defaultWishes = [];

  function loadLocalWishes() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return Array.isArray(saved) && saved.length ? saved : defaultWishes;
    } catch {
      return defaultWishes;
    }
  }

  const wishesList = document.getElementById("wishes-list");
  const wishesCount = document.getElementById("wishes-count");

  function renderWishItems(items) {
    if (wishesCount) wishesCount.textContent = `${items.length} Notes`;
    if (!wishesList) return;
    if (!items.length) {
      wishesList.innerHTML = `<p class="wish-body" style="text-align:center; padding: 18px 0;">No wishes yet — be the first to leave a warm note.</p>`;
      return;
    }
    wishesList.innerHTML = items
      .map(
        (item) => `
        <div class="wish-item">
          <div class="wish-top">
            <span class="wish-author">${escapeHtml(item.name)}</span>
            <span class="wish-badge">${escapeHtml(item.status)}</span>
          </div>
          <p class="wish-body">${escapeHtml(item.wish)}</p>
        </div>`
      )
      .join("");
  }

  async function loadWishes() {
    if (window.location.protocol !== "file:") {
      try {
        const res = await fetch("/api/rsvp");
        const data = await res.json();
        if (data.dbConnected && Array.isArray(data.items)) {
          renderWishItems(data.items.length ? data.items : defaultWishes);
          return;
        }
      } catch {
        // Fallback to local
      }
    }
    renderWishItems(loadLocalWishes());
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
  loadWishes();

  const rsvpForm = document.getElementById("rsvp-form");
  const rsvpFeedback = document.getElementById("rsvp-feedback");
  if (rsvpForm) {
    rsvpForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.getElementById("rsvp-name").value.trim();
      const status = document.getElementById("rsvp-status").value;
      const guests = Number(document.getElementById("rsvp-guests").value) || 1;
      const wish = document.getElementById("rsvp-wish").value.trim();
      if (!name || !wish) return;

      let savedToDb = false;
      if (window.location.protocol !== "file:") {
        try {
          const res = await fetch("/api/rsvp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, status, guests, wish }),
          });
          if (res.ok) savedToDb = true;
        } catch {
          // Fallback below
        }
      }

      if (!savedToDb) {
        const items = loadLocalWishes();
        items.unshift({ name, status, guests, wish });
        localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
      }

      await loadWishes();
      triggerCelebrationBurst();
      if (rsvpFeedback) rsvpFeedback.textContent = `Thank you, ${name}! Your RSVP has been recorded.`;
      rsvpForm.reset();
    });
  }

  // =========================================================
  // 10. GUEST LINK GENERATOR MODAL
  // =========================================================
  const linkModal = document.getElementById("link-gen-modal");
  const openLinkGen = document.getElementById("open-link-gen");
  const closeLinkGen = document.getElementById("link-gen-close");
  const genInput = document.getElementById("gen-guest-input");
  const genUrlBox = document.getElementById("generated-url-box");
  const copyLinkBtn = document.getElementById("copy-guest-link");

  function updateGenUrl() {
    const val = (genInput && genInput.value.trim()) || "Honored Guest";
    const base = window.location.href.split("?")[0];
    const url = `${base}?to=${encodeURIComponent(val)}`;
    if (genUrlBox) genUrlBox.textContent = url;
    return url;
  }

  if (openLinkGen) {
    openLinkGen.addEventListener("click", () => {
      updateGenUrl();
      if (linkModal) linkModal.hidden = false;
    });
  }
  if (closeLinkGen) closeLinkGen.addEventListener("click", () => (linkModal.hidden = true));
  if (genInput) genInput.addEventListener("input", updateGenUrl);
  if (copyLinkBtn) {
    copyLinkBtn.addEventListener("click", async () => {
      const url = updateGenUrl();
      try {
        await navigator.clipboard.writeText(url);
        copyLinkBtn.textContent = "COPIED TO CLIPBOARD";
        setTimeout(() => (copyLinkBtn.textContent = "COPY INVITATION LINK"), 2000);
      } catch {
        copyLinkBtn.textContent = "SELECT & COPY ABOVE";
      }
    });
  }
})();
