/* =====================================================================
   Aarti weds Yogin — invitation behaviour (vanilla JS, no libraries)
   1. Preloader (max 1.5 s)      5. Countdown (Gujarati digits)
   2. Gatefold open + music      6. Particles (sprites, 60fps)
   3. Slides, dots, chevrons     7. Maps / Calendar / Share
   4. Reveal-on-view             8. Read-only protection
   ===================================================================== */
(() => {
  'use strict';

  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const app      = $('#app');
  const slidesEl = $('#slides');
  const slides   = $$('.slide');
  const audio    = $('#bgm');
  const muteBtn  = $('#muteBtn');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Event details (single source of truth) ---------- */
  const EVENT = {
    title: 'શુભ વિવાહ — ચિ. આરતી સંગ ચિ. યોગીન (હસ્ત મેળાપ)',
    location: 'Gurubhumi Party Plot, Banas Dairy Road, Palanpur',
    details: 'ચિ. આરતી સંગ ચિ. યોગીનના શુભ લગ્ન — હસ્ત મેળાપ: સાંજે ૫:૧૫ કલાકે, ગુરુભૂમિ પાર્ટી પ્લોટ, બનાસ ડેરી રોડ, પાલનપુર.',
    startUTC: '20270128T114500Z',   // 28 Jan 2027, 17:15 IST
    endUTC:   '20270128T163000Z',   // 28 Jan 2027, 22:00 IST
  };
  const WEDDING_TIME = Date.UTC(2027, 0, 28, 11, 45, 0); // 17:15 IST = 11:45 UTC

  /* ---------- Gujarati numerals ---------- */
  const GU_DIGITS = '૦૧૨૩૪૫૬૭૮૯';
  const gu = (n, pad = 0) => String(n).padStart(pad, '0').replace(/\d/g, d => GU_DIGITS[d]);

  /* ---------- Toast ---------- */
  const toastEl = $('#toast');
  let toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  /* =================================================================
     0a. ROYAL DECORATION — frames, corner flourishes, garlands, vines
         (all drawn from the inline SVG sprite in index.html)
     ================================================================= */
  const use = (id, cls, vb) =>
    `<svg class="${cls}" viewBox="${vb}" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  const corners = ['tl', 'tr', 'bl', 'br'].map(c => use('o-corner', `crn ${c}`, '0 0 120 120')).join('');
  $$('.gate-half').forEach(h => h.querySelector('.gate-art')
    .insertAdjacentHTML('afterend', `<div class="gate-frame" aria-hidden="true">${corners}</div>`));
  slides.forEach((s, i) => {
    let html = `<div class="royal-frame" aria-hidden="true">${corners}</div>`;
    if (!s.classList.contains('s1')) html += `<div class="swag rv ft" style="--i:0" aria-hidden="true">${use('o-swag', '', '0 0 360 44')}</div>`;
    if (s.classList.contains('s4')) html += use('o-crest', 'crest', '0 0 80 40');
    else html += use('o-bel', 'bel l', '0 0 200 26') + use('o-bel', 'bel r', '0 0 200 26');
    s.querySelector('.slide-bg').insertAdjacentHTML('afterend', html);
  });

  /* Slide-1 mantras: keep all three on ONE line (shrink font only if needed) */
  const mantraRow = $('.mantras');
  function fitMantras() {
    if (!mantraRow) return;
    mantraRow.style.fontSize = '';
    let fs = parseFloat(getComputedStyle(mantraRow).fontSize);
    while (mantraRow.scrollWidth > mantraRow.clientWidth + 0.5 && fs > 7) {
      fs -= 0.25;
      mantraRow.style.fontSize = fs + 'px';
    }
  }
  fitMantras();
  if (document.fonts) document.fonts.ready.then(fitMantras);
  window.addEventListener('resize', fitMantras);

  /* =================================================================
     0. IMAGE FALLBACKS — missing files never break the design
     ================================================================= */
  $$('img[data-fallback]').forEach(img => {
    const fail = () => {
      if (img.dataset.fallback === 'logo') {
        const fb = document.createElement('span');
        fb.className = 'logo-fallback';
        fb.textContent = 'AY';
        img.replaceWith(fb);
      } else {
        img.style.display = 'none';
      }
    };
    if (img.complete && img.naturalWidth === 0) fail();
    else img.addEventListener('error', fail, { once: true });
  });

  /* =================================================================
     1. PRELOADER — wait for key images + fonts, but never > 1.5 s
     ================================================================= */
  const KEY_IMAGES = ['assets/cover-bg.jpg', 'assets/ay-logo.png', 'assets/slide1-bg.jpg', 'assets/ganesha.png'];
  const loadImg = src => new Promise(res => {
    const i = new Image();
    i.onload = i.onerror = res;           // a missing file resolves too
    i.src = src;
    if (i.decode) i.decode().then(res, res);
  });
  const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
  const safety = new Promise(res => setTimeout(res, 1500));

  Promise.race([Promise.all([...KEY_IMAGES.map(loadImg), fontsReady]), safety]).then(() => {
    requestAnimationFrame(() => $('#preloader').classList.add('done'));
  });

  /* =================================================================
     2. GATEFOLD OPEN + MUSIC
     ================================================================= */
  let opened = false;
  let musicOK = true;          // false if music.mp3 is missing / unplayable
  let userMuted = false;       // manual mute by the guest
  let resumeOnReturn = false;  // auto-paused by visibility change
  let fadeRAF = 0;
  const TARGET_VOL = 0.6;

  // music.mp3 may already have failed before this script ran
  if (audio.error || audio.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) musicOK = false;
  audio.addEventListener('error', () => {
    musicOK = false;
    muteBtn.classList.remove('ready');
  });

  function fadeTo(target, ms, done) {
    cancelAnimationFrame(fadeRAF);
    const from = audio.volume;
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / ms);
      audio.volume = from + (target - from) * k * k * (3 - 2 * k); // smoothstep
      if (k < 1) fadeRAF = requestAnimationFrame(step);
      else if (done) done();
    };
    fadeRAF = requestAnimationFrame(step);
  }

  function playMusic(fadeMs = 2500) {
    if (!musicOK || userMuted) return;
    audio.volume = 0;
    const p = audio.play();
    if (p && p.then) {
      p.then(() => fadeTo(TARGET_VOL, fadeMs)).catch(() => { /* blocked or missing: stay silent */ });
    } else {
      fadeTo(TARGET_VOL, fadeMs);
    }
  }

  function pauseMusic(fadeMs = 400) {
    if (audio.paused) return;
    fadeTo(0, fadeMs, () => audio.pause());
  }

  function setMuteUI() {
    muteBtn.classList.toggle('muted', userMuted);
    muteBtn.setAttribute('aria-pressed', String(userMuted));
    muteBtn.setAttribute('aria-label', userMuted ? 'સંગીત ચાલુ કરો' : 'સંગીત બંધ કરો');
  }

  muteBtn.addEventListener('click', () => {
    userMuted = !userMuted;
    setMuteUI();
    if (userMuted) pauseMusic(500);
    else playMusic(1200);
  });

  $('#openBtn').addEventListener('click', () => {
    if (opened) return;
    opened = true;

    // Music must start inside the tap handler (browser autoplay rules)
    playMusic();
    if (musicOK) muteBtn.classList.add('ready');

    app.classList.add('is-opening');
    const doorTime = reduceMotion ? 250 : 1300;

    // Slide 1 starts its entrance while the doors are still swinging
    setTimeout(() => slides[0].classList.add('in-view'), reduceMotion ? 0 : 450);
    setTimeout(() => {
      app.classList.add('is-open');
      slidesEl.scrollTop = 0;
      startObserver();
    }, doorTime);
  });

  /* Smart auto-pause: phone call, app switch, screen lock */
  function onHide() {
    if (!audio.paused && !userMuted) {
      resumeOnReturn = true;
      cancelAnimationFrame(fadeRAF);
      audio.pause();                         // pause immediately (rAF stops in background)
    }
  }
  function onShow() {
    if (resumeOnReturn && !userMuted && opened) playMusic(900);
    resumeOnReturn = false;
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? onHide() : onShow()));
  window.addEventListener('pagehide', onHide);
  window.addEventListener('pageshow', e => { if (e.persisted) onShow(); });

  /* =================================================================
     3. SLIDES — native scroll-snap (touch + wheel), dots, chevrons, keys
     ================================================================= */
  const dotsNav = $('#dots');
  const dots = slides.map((s, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', s.dataset.title || `સ્લાઇડ ${i + 1}`);
    b.addEventListener('click', () => goTo(i));
    dotsNav.appendChild(b);
    return b;
  });
  dots[0].classList.add('active');

  let current = 0;
  function goTo(i) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    slidesEl.scrollTo({ top: slides[i].offsetTop, behavior: reduceMotion ? 'auto' : 'smooth' });
  }
  $$('[data-next]').forEach(btn =>
    btn.addEventListener('click', () => goTo(slides.indexOf(btn.closest('.slide')) + 1)));

  document.addEventListener('keydown', e => {
    if (!opened) {
      if (e.key === 'Enter' || e.key === ' ') $('#openBtn').click();
      return;
    }
    if (['ArrowDown', 'PageDown'].includes(e.key)) { e.preventDefault(); goTo(current + 1); }
    if (['ArrowUp', 'PageUp'].includes(e.key))     { e.preventDefault(); goTo(current - 1); }
  });

  /* =================================================================
     4. REVEAL ON VIEW — re-animates every time a slide is entered
     ================================================================= */
  function startObserver() {
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        const idx = slides.indexOf(en.target);
        if (en.isIntersecting && en.intersectionRatio >= 0.55) {
          en.target.classList.add('in-view');
          current = idx;
          dots.forEach((d, j) => d.classList.toggle('active', j === idx));
        } else if (en.intersectionRatio < 0.15) {
          en.target.classList.remove('in-view');
        }
      });
    }, { root: slidesEl, threshold: [0, 0.15, 0.55, 1] });
    slides.forEach(s => io.observe(s));
  }

  /* =================================================================
     5. COUNTDOWN (slide 1 only) — Gujarati digits, ticks each second
     ================================================================= */
  const cd = {
    d: $('[data-cd="d"]'), h: $('[data-cd="h"]'),
    m: $('[data-cd="m"]'), s: $('[data-cd="s"]'),
  };
  function tick() {
    let diff = Math.max(0, WEDDING_TIME - Date.now());
    const d = Math.floor(diff / 864e5); diff -= d * 864e5;
    const h = Math.floor(diff / 36e5);  diff -= h * 36e5;
    const m = Math.floor(diff / 6e4);   diff -= m * 6e4;
    const s = Math.floor(diff / 1e3);
    cd.d.textContent = gu(d);
    cd.h.textContent = gu(h, 2);
    cd.m.textContent = gu(m, 2);
    cd.s.textContent = gu(s, 2);
  }
  tick();
  // align to the next whole second, then tick every second
  setTimeout(() => { tick(); setInterval(tick, 1000); }, 1000 - (Date.now() % 1000));

  /* =================================================================
     6. PARTICLES — rose & marigold petals, golden sparkles, soft bokeh
        Each kind is pre-drawn once to a small sprite canvas, so every frame
        is just cheap drawImage calls (smooth 60fps on phones).
     ================================================================= */
  (function particles() {
    if (reduceMotion) return;
    const cv = $('#particles');
    const ctx = cv.getContext('2d');
    let W = 0, H = 0, DPR = 1, parts = [], running = true, last = 0;
    const rnd = (a, b) => a + Math.random() * (b - a);

    function sprite(size, paint) {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      paint(c.getContext('2d'), size);
      return c;
    }
    function petalSprite(c0, c1, c2) {
      return sprite(64, (g, s) => {
        const gr = g.createRadialGradient(s * .42, s * .35, 2, s / 2, s / 2, s / 2);
        gr.addColorStop(0, c0); gr.addColorStop(.6, c1); gr.addColorStop(1, c2);
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(s / 2, 4);
        g.bezierCurveTo(s * .95, s * .25, s * .85, s * .8, s / 2, s - 4);
        g.bezierCurveTo(s * .15, s * .8, s * .05, s * .25, s / 2, 4);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.2;      // vein highlight
        g.beginPath(); g.moveTo(s / 2, 10); g.quadraticCurveTo(s * .44, s / 2, s / 2, s - 10); g.stroke();
      });
    }
    const SPR = {
      rose:  [petalSprite('#ffe6ec', '#f4aabb', '#d66f88'), petalSprite('#fff0f3', '#f7c3cf', '#e08aa0')],
      mari:  [petalSprite('#fff1c4', '#f7c25a', '#d98a24')],
      spark: sprite(64, (g, s) => {                                    // glowing 4-point star
        const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        gr.addColorStop(0, 'rgba(255,245,215,1)'); gr.addColorStop(.25, 'rgba(240,205,130,.55)'); gr.addColorStop(1, 'rgba(212,175,55,0)');
        g.fillStyle = gr; g.fillRect(0, 0, s, s);
        g.fillStyle = '#fff6dc';
        const c = s / 2, r = s * .46, k = s * .07;
        g.beginPath();
        g.moveTo(c, c - r); g.lineTo(c + k, c - k); g.lineTo(c + r, c); g.lineTo(c + k, c + k);
        g.lineTo(c, c + r); g.lineTo(c - k, c + k); g.lineTo(c - r, c); g.lineTo(c - k, c - k);
        g.closePath(); g.fill();
      }),
      bokeh: sprite(64, (g, s) => {
        const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        gr.addColorStop(0, 'rgba(255,236,200,.9)'); gr.addColorStop(.55, 'rgba(232,190,140,.35)'); gr.addColorStop(1, 'rgba(232,190,140,0)');
        g.fillStyle = gr; g.fillRect(0, 0, s, s);
      }),
    };

    function resize() {
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }

    function make(initial) {
      const r = Math.random();
      const kind = r < .42 ? 'rose' : r < .58 ? 'mari' : r < .88 ? 'spark' : 'bokeh';
      const p = {
        kind,
        x: rnd(0, W),
        sway: rnd(.5, 1.4), phase: rnd(0, Math.PI * 2),
        rot: rnd(0, Math.PI * 2), vr: rnd(-1.1, 1.1),
      };
      if (kind === 'rose' || kind === 'mari') {
        p.img = SPR[kind][Math.floor(Math.random() * SPR[kind].length)];
        p.size = kind === 'rose' ? rnd(10, 17) : rnd(7, 11);
        p.vy = rnd(16, 34); p.vx = rnd(-8, 8); p.a = rnd(.55, .85);
        p.y = initial ? rnd(-H * .1, H) : rnd(-60, -15);
      } else if (kind === 'spark') {
        p.img = SPR.spark; p.size = rnd(7, 15);
        p.vy = rnd(-10, 8); p.vx = rnd(-4, 4); p.a = rnd(.55, 1);
        p.y = rnd(0, H); p.life = rnd(2.5, 6); p.age = initial ? rnd(0, p.life) : 0;
      } else {
        p.img = SPR.bokeh; p.size = rnd(14, 34);
        p.vy = rnd(-14, -6); p.vx = rnd(-3, 3); p.a = rnd(.18, .38);
        p.y = initial ? rnd(0, H) : H + 30;
      }
      return p;
    }

    function frame(now) {
      if (!running) return;
      const dt = Math.min(.05, (now - (last || now)) / 1000);
      last = now;
      const t = now / 1000;
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < parts.length; i++) {
        let p = parts[i];
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(t * p.sway + p.phase) * 12) * dt;
        p.rot += p.vr * dt;
        if (p.kind === 'spark') {
          p.age += dt;
          if (p.age > p.life) { p = parts[i] = make(false); continue; }
          const k = p.age / p.life;
          ctx.globalAlpha = p.a * Math.sin(k * Math.PI) * (.6 + .4 * Math.sin(t * 6 * p.sway + p.phase));
          const s = p.size * (.7 + .5 * Math.sin(k * Math.PI));
          ctx.drawImage(p.img, p.x - s / 2, p.y - s / 2, s, s);
          continue;
        }
        if (p.y > H + 40 || p.y < -80 || p.x < -40 || p.x > W + 40) { parts[i] = make(false); continue; }
        ctx.globalAlpha = p.a;
        if (p.kind === 'bokeh') {
          ctx.drawImage(p.img, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        } else {
          const flip = .35 + .65 * Math.abs(Math.sin(t * p.sway * 1.6 + p.phase));   // 3D flutter
          ctx.setTransform(DPR, 0, 0, DPR, p.x * DPR, p.y * DPR);
          ctx.rotate(p.rot);
          ctx.scale(flip, 1);
          ctx.drawImage(p.img, -p.size / 2, -p.size * .6, p.size, p.size * 1.2);
          ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        }
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(frame);
    }

    resize();
    const COUNT = Math.round(Math.min(60, Math.max(32, (W * H) / 6500)));
    parts = Array.from({ length: COUNT }, () => make(true));
    requestAnimationFrame(frame);

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => {
      running = !document.hidden;
      if (running) { last = 0; requestAnimationFrame(frame); }
    });
  })();

  /* =================================================================
     7. ACTIONS — Calendar (.ics on Apple, Google Calendar elsewhere), Share
     ================================================================= */
  const isApple = /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent) &&
                  !/Android/.test(navigator.userAgent);

  function googleCalUrl() {
    const q = new URLSearchParams({
      action: 'TEMPLATE',
      text: EVENT.title,
      dates: `${EVENT.startUTC}/${EVENT.endUTC}`,
      location: EVENT.location,
      details: EVENT.details,
      ctz: 'Asia/Kolkata',
    });
    return `https://calendar.google.com/calendar/render?${q}`;
  }

  function icsFile() {
    const esc = s => s.replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\n/g, '\\n');
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AartiYogin//Invite//GU', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:aarti-yogin-20270128@invite',
      `DTSTAMP:${stamp}`,
      `DTSTART:${EVENT.startUTC}`,
      `DTEND:${EVENT.endUTC}`,
      `SUMMARY:${esc(EVENT.title)}`,
      `LOCATION:${esc(EVENT.location)}`,
      `DESCRIPTION:${esc(EVENT.details)}`,
      'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:શુભ વિવાહ — આવતીકાલે', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
  }

  $('#calBtn').addEventListener('click', () => {
    if (isApple) {
      const blob = new Blob([icsFile()], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement('a'), { href: url, download: 'Aarti-Yogin-Shubh-Vivah.ics' });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast('કેલેન્ડર ફાઇલ તૈયાર છે');
    } else {
      window.open(googleCalUrl(), '_blank', 'noopener');
    }
  });

  $('#shareBtn').addEventListener('click', async () => {
    const url = location.href.split('#')[0];
    const text =
      '🌸 ॥ શુભવિવાહ ॥ 🌸\n' +
      'ચિ. આરતી સંગ ચિ. યોગીનના શુભ લગ્ન પ્રસંગે આપને સહપરિવાર હાર્દિક આમંત્રણ છે.\n' +
      '📅 ગુરૂવાર, ૨૮ જાન્યુઆરી ૨૦૨૭\n' +
      '📍 ગુરુભૂમિ પાર્ટી પ્લોટ, બનાસ ડેરી રોડ, પાલનપુર\n' +
      'આમંત્રણ જુઓ 👇';
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, text, url });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;   // guest cancelled
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text + '\n' + url)}`, '_blank', 'noopener');
  });

  /* =================================================================
     8. READ-ONLY PROTECTION (buttons & links stay fully clickable)
     ================================================================= */
  const block = e => e.preventDefault();
  document.addEventListener('contextmenu', block);      // right-click & long-press menu
  document.addEventListener('dragstart', block);        // image dragging
  document.addEventListener('selectstart', block);      // text selection
  document.addEventListener('copy', block);
  document.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && ['s', 'u', 'p', 'c', 'a'].includes(k)) e.preventDefault();
  });
  $$('img').forEach(img => img.setAttribute('draggable', 'false'));
})();
