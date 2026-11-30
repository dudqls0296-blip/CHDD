/* =========================================================
   RESONANCE — main.js
   GSAP + ScrollTrigger + Lenis (vendor 폴더에 로컬 포함)
   GSAP 로드 실패 시에도 IntersectionObserver 기반으로 동작
   ========================================================= */
(() => {
  'use strict';

  const root = document.documentElement;
  const body = document.body;
  root.classList.add('js');

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasGSAP = !!(window.gsap && window.ScrollTrigger);

  if (!hasGSAP) root.classList.add('no-gsap');
  if (reduceMotion) root.classList.add('no-motion');
  if (hasGSAP) gsap.registerPlugin(ScrollTrigger);

  /* -------------------------------------------------------
     SMOOTH SCROLL (Lenis)
     ------------------------------------------------------- */
  let lenis = null;
  if (window.Lenis && !reduceMotion) {
    lenis = new Lenis({
      duration: 1.35,
      easing: (t) => 1 - Math.pow(1 - t, 3.2),
      smoothWheel: true,
      wheelMultiplier: 0.9,
    });
    if (hasGSAP) {
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add((t) => lenis.raf(t * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }
    lenis.stop(); // 로딩 중 스크롤 잠금
  }

  const scrollTo = (target, opts = {}) => {
    if (lenis) lenis.scrollTo(target, { duration: 1.8, ...opts });
    else {
      const y = typeof target === 'number' ? target : target.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: y, behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  };
  const lockScroll = (lock) => {
    if (lenis) lock ? lenis.stop() : lenis.start();
    body.style.overflow = lock ? 'hidden' : '';
  };

  /* -------------------------------------------------------
     TEXT SPLITTING
     ------------------------------------------------------- */
  $$('[data-split]').forEach((el) => {
    const words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.innerHTML = words
      .map((w) => `<span class="word" aria-hidden="true"><span>${w}</span></span>`)
      .join(' ');
  });
  $$('[data-letters]').forEach((el) => {
    const text = el.textContent;
    el.setAttribute('aria-label', text);
    el.innerHTML = [...text].map((c) => `<span class="ch" aria-hidden="true">${c}</span>`).join('');
  });

  /* -------------------------------------------------------
     LOADER
     ------------------------------------------------------- */
  const loader = $('#loader');
  const loaderBar = $('#loaderBar');
  const heroImg = $('.hero__art > img');
  const started = performance.now();
  let progress = 0;
  const setBar = (p) => { progress = Math.max(progress, p); loaderBar.style.transform = `scaleX(${progress})`; };

  const waitImg = (img) => new Promise((res) => {
    if (!img || (img.complete && img.naturalWidth)) return res();
    img.addEventListener('load', res, { once: true });
    img.addEventListener('error', res, { once: true });
  });

  setBar(0.15);
  const tasks = [
    waitImg(heroImg).then(() => setBar(0.7)),
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => setBar(0.45)),
  ];
  const timeout = new Promise((res) => setTimeout(res, 1500));

  Promise.race([Promise.all(tasks), timeout]).then(() => {
    setBar(1);
    const wait = Math.max(0, 450 - (performance.now() - started));
    setTimeout(() => {
      loader.classList.add('is-done');
      body.classList.remove('is-loading');
      lockScroll(false);
      introHero();
      if (hasGSAP) ScrollTrigger.refresh();
    }, wait);
  });

  /* -------------------------------------------------------
     HERO — intro / mouse parallax / torch / glitch
     ------------------------------------------------------- */
  const heroSection = $('#main');
  const heroGlitch = $('.hero__glitch');

  function introHero() {
    const items = $$('[data-hero-in]');
    if (hasGSAP && !reduceMotion) {
      const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
      tl.fromTo('.hero__art > img', { scale: 1.12, opacity: 0, filter: 'brightness(0.2) contrast(1.05)' },
        { scale: 1, opacity: 1, filter: 'brightness(0.95) contrast(1.05)', duration: 3.2, ease: 'power3.out' }, 0)
        .fromTo('.hero__ambient', { opacity: 0 }, { opacity: 1, duration: 3 }, 0.3)
        .add(() => glitch(), 1.6)
        .fromTo(items, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 1.8, stagger: 0.35 }, 1.9)
        .fromTo('.scroll-cue, .hero__meta', { opacity: 0 }, { opacity: 1, duration: 1.6 }, 2.8);
    } else {
      items.forEach((el) => { el.style.transition = 'opacity 1.6s'; el.style.opacity = 1; });
    }
    scheduleGlitch();
  }

  function glitch() {
    if (!heroGlitch || reduceMotion) return;
    heroGlitch.classList.remove('is-glitching');
    void heroGlitch.offsetWidth;
    heroGlitch.classList.add('is-glitching');
    setTimeout(() => heroGlitch.classList.remove('is-glitching'), 480);
  }
  function scheduleGlitch() {
    if (reduceMotion) return;
    setTimeout(() => {
      if (window.scrollY < window.innerHeight) {
        glitch();
        if (Math.random() > 0.55) setTimeout(glitch, 180);
      }
      scheduleGlitch();
    }, 4500 + Math.random() * 6000);
  }

  // Mouse parallax (lerped)
  if (finePointer && !reduceMotion && heroSection) {
    const layers = $$('[data-depth]', heroSection);
    const torch = $('#heroTorch');
    let tx = 0, ty = 0, cx = 0, cy = 0;
    let mx = 50, my = 45, cmx = 50, cmy = 45;
    let heroVisible = true;

    heroSection.addEventListener('mousemove', (e) => {
      const r = heroSection.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width - 0.5;
      ty = (e.clientY - r.top) / r.height - 0.5;
      mx = ((e.clientX - r.left) / r.width) * 100;
      my = ((e.clientY - r.top) / r.height) * 100;
    });
    heroSection.addEventListener('mouseleave', () => { tx = 0; ty = 0; });

    new IntersectionObserver(([en]) => { heroVisible = en.isIntersecting; }).observe(heroSection);

    const tick = () => {
      if (heroVisible) {
        cx += (tx - cx) * 0.045;
        cy += (ty - cy) * 0.045;
        cmx += (mx - cmx) * 0.08;
        cmy += (my - cmy) * 0.08;
        layers.forEach((l) => {
          const d = parseFloat(l.dataset.depth) || 10;
          l.style.transform = `translate3d(${(-cx * d).toFixed(2)}px, ${(-cy * d).toFixed(2)}px, 0)`;
        });
        if (torch) {
          torch.style.setProperty('--mx', cmx.toFixed(2) + '%');
          torch.style.setProperty('--my', cmy.toFixed(2) + '%');
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* -------------------------------------------------------
     DUST PARTICLES (canvas)
     ------------------------------------------------------- */
  $$('canvas.dust').forEach((canvas) => {
    if (reduceMotion) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const base = parseInt(canvas.dataset.dust, 10) || 50;
    let w = 0, h = 0, parts = [], visible = false;

    const make = (init) => ({
      x: Math.random() * w,
      y: init ? Math.random() * h : h + 10,
      r: Math.random() < 0.12 ? 1.6 + Math.random() * 2.4 : 0.4 + Math.random() * 1.1,
      vx: (Math.random() - 0.5) * 0.12,
      vy: -(0.05 + Math.random() * 0.22),
      a: 0.15 + Math.random() * 0.5,
      p: Math.random() * Math.PI * 2,
      s: 0.004 + Math.random() * 0.012,
    });

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width; h = r.height;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(base * (w < 700 ? 0.5 : 1));
      parts = Array.from({ length: n }, () => make(true));
    };

    const draw = () => {
      if (visible) {
        ctx.clearRect(0, 0, w, h);
        for (const q of parts) {
          q.p += q.s;
          q.x += q.vx + Math.sin(q.p) * 0.12;
          q.y += q.vy;
          if (q.y < -10 || q.x < -10 || q.x > w + 10) Object.assign(q, make(false));
          const alpha = q.a * (0.55 + Math.sin(q.p * 1.7) * 0.45);
          ctx.beginPath();
          ctx.fillStyle = q.r > 1.5
            ? `rgba(216, 180, 130, ${alpha * 0.22})`
            : `rgba(232, 214, 186, ${alpha})`;
          ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener('resize', debounce(resize, 200));
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(canvas);
    requestAnimationFrame(draw);
  });

  /* -------------------------------------------------------
     SCROLL UI — progress / nav / to-top
     ------------------------------------------------------- */
  const progressBar = $('#progressBar');
  const nav = $('#nav');
  const toTop = $('#toTop');
  const toTopRing = $('#toTopRing');
  const RING = 2 * Math.PI * 22;
  let lastY = 0;

  const onScroll = () => {
    const y = window.scrollY;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
    progressBar.style.transform = `scaleX(${p})`;
    toTopRing.style.strokeDashoffset = (RING * (1 - p)).toFixed(2);
    toTop.classList.toggle('is-visible', y > window.innerHeight * 0.8);

    nav.classList.toggle('is-solid', y > 40);
    if (!body.classList.contains('menu-open')) {
      nav.classList.toggle('is-hidden', y > lastY && y > window.innerHeight * 0.6);
    }
    lastY = y;
  };
  if (lenis) lenis.on('scroll', onScroll);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  toTop.addEventListener('click', () => scrollTo(0, { duration: 2.4 }));

  // Anchor links
  $$('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (id === '#' || id.length < 2) { e.preventDefault(); return; }
      const target = $(id);
      if (!target) return;
      e.preventDefault();
      closeMenu();
      scrollTo(target, { offset: id === '#main' ? 0 : 0 });
    });
  });

  // Current section & museum hall indicator + floorplan minimap
  const navLinks = $$('.nav__menu a');
  const fpLinks = $$('#floorplan [data-fp]');
  const hallCodeEl = $('#hallCode');
  const hallNameEl = $('#hallName');
  const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const hash = '#' + en.target.id;
      navLinks.forEach((l) => l.classList.toggle('is-current', l.getAttribute('href') === hash));
      fpLinks.forEach((l) => l.classList.toggle('is-active', l.dataset.fp === hash));
      if (hallCodeEl && en.target.dataset.hall) hallCodeEl.textContent = en.target.dataset.hall;
      if (hallNameEl && en.target.dataset.hallName) hallNameEl.textContent = en.target.dataset.hallName;
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  $$('main > section').forEach((s) => sectionObserver.observe(s));

  /* -------------------------------------------------------
     WEB AUDIO API — MUSEUM RESONANCE SOUNDSCAPE
     ------------------------------------------------------- */
  const audioToggle = $('#audioToggle');
  let audioCtx = null;
  let masterGain = null;
  let filterNode = null;
  let audioEnabled = false;

  function initResonanceAudio() {
    if (audioCtx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = new Ctx();
    masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);

    filterNode = audioCtx.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.frequency.setValueAtTime(125, audioCtx.currentTime);
    filterNode.Q.setValueAtTime(3.2, audioCtx.currentTime);

    // Sub-bass detuned museum hall drones (55Hz A1, 82.41Hz E2, 55.35Hz beating)
    [
      { f: 55.0, type: 'sine', g: 0.34 },
      { f: 55.38, type: 'triangle', g: 0.16 },
      { f: 82.41, type: 'sine', g: 0.18 },
      { f: 110.0, type: 'sawtooth', g: 0.045 },
    ].forEach(({ f, type, g }) => {
      const osc = audioCtx.createOscillator();
      const og = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f, audioCtx.currentTime);
      og.gain.setValueAtTime(g, audioCtx.currentTime);
      osc.connect(og);
      og.connect(filterNode);
      osc.start();
    });

    // Slow breathing LFO on filter cutoff
    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    lfo.frequency.setValueAtTime(0.11, audioCtx.currentTime);
    lfoGain.gain.setValueAtTime(32, audioCtx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(filterNode.frequency);
    lfo.start();

    filterNode.connect(masterGain);
    masterGain.connect(audioCtx.destination);
  }

  function setAudioState(on) {
    if (on) initResonanceAudio();
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    audioEnabled = on;
    const now = audioCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
    masterGain.gain.exponentialRampToValueAtTime(on ? 0.16 : 0.0001, now + 1.1);
    if (audioToggle) {
      audioToggle.setAttribute('aria-pressed', String(on));
    }
    if (on) playResonancePing(220, 0.05);
  }

  function playResonancePing(freq = 330, vol = 0.035) {
    if (!audioEnabled || !audioCtx || (video && !video.paused)) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.985, now + 1.4);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 1.45);
  }

  if (audioToggle) {
    audioToggle.addEventListener('click', () => setAudioState(!audioEnabled));
  }
  $$('.museum-frame, .exhibit').forEach((el, idx) => {
    el.addEventListener('mouseenter', () => playResonancePing(246.94 + (idx % 4) * 36, 0.025));
  });

  /* -------------------------------------------------------
     MUSEUM FLASHLIGHT & FULLSCREEN CONTROLS
     ------------------------------------------------------- */
  const fxFlashlight = $('#fxFlashlight');
  const torchToggle = $('#torchToggle');
  if (finePointer && !reduceMotion && fxFlashlight) {
    let gx = 50, gy = 40, cgx = 50, cgy = 40;
    window.addEventListener('mousemove', (e) => {
      gx = (e.clientX / window.innerWidth) * 100;
      gy = (e.clientY / window.innerHeight) * 100;
    }, { passive: true });
    const updateTorch = () => {
      if (!body.classList.contains('torch-off')) {
        cgx += (gx - cgx) * 0.1;
        cgy += (gy - cgy) * 0.1;
        fxFlashlight.style.setProperty('--gx', cgx.toFixed(2) + '%');
        fxFlashlight.style.setProperty('--gy', cgy.toFixed(2) + '%');
      }
      requestAnimationFrame(updateTorch);
    };
    requestAnimationFrame(updateTorch);
  }
  if (torchToggle) {
    torchToggle.addEventListener('click', () => {
      const off = body.classList.toggle('torch-off');
      torchToggle.setAttribute('aria-pressed', String(!off));
    });
  }

  const fsToggle = $('#fullscreenToggle');
  const fsLabel = $('#fullscreenLabel');
  const getFsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;

  function toggleFullscreen(target = document.documentElement) {
    const active = getFsElement();
    if (!active) {
      const req = target.requestFullscreen || target.webkitRequestFullscreen;
      if (req) req.call(target).catch(() => {});
      else if (target.tagName === 'VIDEO' && target.webkitEnterFullscreen) target.webkitEnterFullscreen();
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) exit.call(document).catch(() => {});
    }
  }

  function syncFsState() {
    const active = !!getFsElement();
    body.classList.toggle('is-fullscreen', active);
    if (fsToggle) {
      fsToggle.setAttribute('aria-pressed', String(active));
      fsToggle.setAttribute('aria-label', active ? '전체화면 종료' : '전체화면 모드로 전환');
    }
    if (fsLabel) fsLabel.textContent = active ? '전체화면 종료' : '전체화면';
  }
  document.addEventListener('fullscreenchange', syncFsState);
  document.addEventListener('webkitfullscreenchange', syncFsState);
  if (fsToggle) fsToggle.addEventListener('click', () => toggleFullscreen(document.documentElement));

  // Mobile menu
  const navToggle = $('#navToggle');
  function closeMenu() {
    if (!body.classList.contains('menu-open')) return;
    body.classList.remove('menu-open');
    navToggle.setAttribute('aria-expanded', 'false');
    navToggle.setAttribute('aria-label', '메뉴 열기');
    lockScroll(false);
  }
  navToggle.addEventListener('click', () => {
    const open = !body.classList.contains('menu-open');
    if (!open) return closeMenu();
    body.classList.add('menu-open');
    nav.classList.remove('is-hidden');
    navToggle.setAttribute('aria-expanded', 'true');
    navToggle.setAttribute('aria-label', '메뉴 닫기');
    lockScroll(true);
  });

  /* -------------------------------------------------------
     SCROLL ANIMATIONS (GSAP)
     ------------------------------------------------------- */
  if (hasGSAP && !reduceMotion) {
    const mm = gsap.matchMedia();

    // Background colour shift per section
    $$('[data-bg]').forEach((sec) => {
      ScrollTrigger.create({
        trigger: sec, start: 'top 55%', end: 'bottom 55%',
        onToggle: (self) => { if (self.isActive) body.style.backgroundColor = sec.dataset.bg; },
      });
    });

    // Hero sinks into darkness while scrolling
    gsap.to('.hero__stage', {
      yPercent: 16, scale: 1.06, opacity: 0.15, ease: 'none',
      scrollTrigger: { trigger: '#main', start: 'top top', end: 'bottom top', scrub: true },
    });
    gsap.to('.hero__content', {
      y: -80, opacity: 0, ease: 'none',
      scrollTrigger: { trigger: '#main', start: '20% top', end: '70% top', scrub: true },
    });
    gsap.to('.scroll-cue, .hero__meta', {
      opacity: 0, ease: 'none',
      scrollTrigger: { trigger: '#main', start: 'top top', end: '25% top', scrub: true },
    });

    // Split headings — words rise
    $$('[data-split]').forEach((el) => {
      gsap.from($$('.word > span', el), {
        yPercent: 110, opacity: 0, duration: 1.6, ease: 'power3.out', stagger: 0.12,
        scrollTrigger: { trigger: el, start: 'top 85%' },
      });
    });

    // Simple fades
    $$('[data-fade]').forEach((el) => {
      gsap.from(el, {
        y: 30, opacity: 0, duration: 1.6, ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top 88%' },
      });
    });
    $$('[data-fade-group]').forEach((group) => {
      const kids = Array.from(group.children).filter((k) => !k.matches('[data-split]'));
      gsap.from(kids, {
        y: 34, opacity: 0, duration: 1.5, ease: 'power2.out', stagger: 0.18,
        scrollTrigger: { trigger: group, start: 'top 86%' },
      });
    });

    // Intro body — lines light up sequentially as user scrolls into the section
    const lines = $$('#introBody .scrub-line');
    if (lines.length) {
      gsap.fromTo(lines,
        { opacity: 0.1, y: 16, filter: 'blur(4px)' },
        {
          opacity: 1, y: 0, filter: 'blur(0px)',
          duration: 1.25, stagger: 0.42, ease: 'power2.out',
          scrollTrigger: {
            trigger: '#introBody',
            start: 'top 84%',
            toggleActions: 'play none none reverse',
          },
        }
      );
    }

    // Media reveal: curtain + slow zoom-out, then slow parallax drift
    $$('[data-reveal-media]').forEach((fig) => {
      const box = $('.frame__inner, .tile__img', fig);
      const img = $('img', box);
      const cap = $('.placard', fig);
      const tl = gsap.timeline({ scrollTrigger: { trigger: fig, start: 'top 85%' } });
      tl.fromTo(box, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.8, ease: 'power3.inOut' })
        .fromTo(img, { scale: 1.3 }, { scale: 1, duration: 2.6, ease: 'power2.out' }, 0);
      if (cap) tl.from(cap, { opacity: 0, y: 12, duration: 1.2, ease: 'power2.out' }, 1.1);

      gsap.fromTo(img, { yPercent: -6 }, {
        yPercent: 6, ease: 'none',
        scrollTrigger: { trigger: fig, start: 'top bottom', end: 'bottom top', scrub: true },
      });
    });

    // Video player — expands into place
    gsap.fromTo('#player', { scale: 0.9, opacity: 0.2 }, {
      scale: 1, opacity: 1, ease: 'none',
      scrollTrigger: { trigger: '#player', start: 'top 95%', end: 'top 35%', scrub: 1 },
    });

    // Feature exhibits
    mm.add('(min-width: 901px)', () => {
      gsap.from('[data-exhibit]', {
        y: 90, opacity: 0, duration: 1.8, ease: 'power3.out', stagger: 0.22,
        scrollTrigger: { trigger: '.exhibits', start: 'top 80%' },
      });
    });
    mm.add('(max-width: 900px)', () => {
      $$('[data-exhibit]').forEach((ex) => {
        gsap.from(ex, { y: 50, opacity: 0, duration: 1.4, ease: 'power2.out', scrollTrigger: { trigger: ex, start: 'top 88%' } });
      });
    });
    $$('[data-exhibit]').forEach((ex) => {
      const img = $('.exhibit__img img', ex);
      gsap.fromTo(img, { yPercent: -4 }, {
        yPercent: 4, ease: 'none',
        scrollTrigger: { trigger: ex, start: 'top bottom', end: 'bottom top', scrub: true },
      });
    });

    // Final — corridor slowly approaches, emblem surfaces, letters flicker in
    gsap.fromTo('.final__bg img', { scale: 1.3 }, {
      scale: 1, ease: 'none',
      scrollTrigger: { trigger: '#final', start: 'top bottom', end: 'bottom bottom', scrub: true },
    });
    gsap.from('.final__emblem', {
      opacity: 0, scale: 0.92, filter: 'blur(8px)', duration: 2.6, ease: 'power2.out',
      scrollTrigger: { trigger: '.final__emblem', start: 'top 80%' },
    });
    const chars = $$('.final__line .ch');
    gsap.set(chars, { opacity: 0 });
    ScrollTrigger.create({
      trigger: '.final__line', start: 'top 88%', once: true,
      onEnter: () => {
        chars.forEach((c, i) => {
          const d = 0.15 + i * 0.03 + Math.random() * 0.25;
          gsap.timeline({ delay: d })
            .to(c, { opacity: 0.85, duration: 0.04 })
            .to(c, { opacity: 0.15, duration: 0.06 })
            .to(c, { opacity: 1, duration: 0.45, ease: 'power1.out' });
        });
      },
    });
    gsap.from('.final__rule', {
      scaleY: 0, transformOrigin: 'top', duration: 2, ease: 'power2.inOut',
      scrollTrigger: { trigger: '.final__rule', start: 'top 92%' },
    });

    window.addEventListener('load', () => ScrollTrigger.refresh());
  } else if (!reduceMotion) {
    // Fallback reveal without GSAP
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -12% 0px' });
    $$('[data-fade], [data-fade-group], [data-reveal-media], [data-exhibit]').forEach((el) => io.observe(el));
  }

  /* -------------------------------------------------------
     GAMEPLAY VIDEO PLAYER
     ------------------------------------------------------- */
  const player = $('#player');
  const video = $('#playerVideo');
  const poster = $('#playerPoster');
  const playBtn = $('#playerPlay');
  const empty = $('#playerEmpty');
  const chapterBtns = $$('#chapters .chapter');
  const label = { ch: $('#playerChapter'), title: $('#playerTitle') };
  let current = chapterBtns.find((b) => b.classList.contains('is-active')) || chapterBtns[0];
  let loaded = false;

  const showEmpty = (msg) => {
    empty.hidden = false;
    if (msg) $('p', empty).textContent = msg;
    playBtn.hidden = true;
    player.classList.remove('is-playing');
  };

  function prepare(btn) {
    video.pause();
    video.removeAttribute('src');
    video.innerHTML = '';
    video.controls = false;
    player.classList.remove('is-playing');
    loaded = false;

    chapterBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
    current = btn;
    if (btn.dataset.poster) poster.src = btn.dataset.poster;
    label.ch.textContent = btn.dataset.chapter || '';
    label.title.textContent = btn.dataset.title || '';

    const mp4 = (btn.dataset.src || '').trim();
    const webm = (btn.dataset.webm || '').trim();
    if (!mp4 && !webm) { showEmpty('영상 준비 중'); return false; }

    empty.hidden = true;
    playBtn.hidden = false;
    const srcs = [];
    if (mp4) srcs.push([mp4, 'video/mp4']);
    if (webm) srcs.push([webm, 'video/webm']);
    srcs.forEach(([src, type], i) => {
      const s = document.createElement('source');
      s.src = src; s.type = type;
      if (i === srcs.length - 1) s.addEventListener('error', () => showEmpty('영상을 불러올 수 없습니다'));
      video.appendChild(s);
    });
    return true;
  }

  function play() {
    if (!loaded) { video.load(); loaded = true; }
    video.controls = true;
    player.classList.add('is-playing');
    const p = video.play();
    if (p && p.catch) p.catch(() => { /* 자동재생 정책 등 — 컨트롤로 재생 가능 */ });
  }

  if (player && video) {
    if (current) prepare(current);
    playBtn.addEventListener('click', play);
    poster.addEventListener('click', play);
    const playerFrame = $('#playerFrame') || player;
    const enterPlayerFs = () => {
      if (!player.classList.contains('is-playing')) play();
      toggleFullscreen(playerFrame);
    };
    const pFsBtn = $('#playerFullscreen');
    const pCornerFs = $('#playerCornerFs');
    if (pFsBtn) pFsBtn.addEventListener('click', enterPlayerFs);
    if (pCornerFs) pCornerFs.addEventListener('click', enterPlayerFs);
    chapterBtns.forEach((b) => b.addEventListener('click', () => {
      if (b === current && player.classList.contains('is-playing')) return;
      if (prepare(b)) play();
    }));
    video.addEventListener('play', () => {
      if (audioEnabled && audioCtx && masterGain) {
        const now = audioCtx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
      }
    });
    video.addEventListener('pause', () => {
      if (audioEnabled && audioCtx && masterGain) {
        const now = audioCtx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.exponentialRampToValueAtTime(0.16, now + 0.9);
      }
    });
    video.addEventListener('ended', () => {
      player.classList.remove('is-playing');
      video.controls = false;
    });
    new IntersectionObserver(([en]) => {
      if (!en.isIntersecting && !video.paused) video.pause();
    }, { threshold: 0.15 }).observe(player);

    // Live archive recording timecode in HALL 02
    const tcEl = $('#playerTimecode');
    if (tcEl) {
      let tickFrame = 0;
      setInterval(() => {
        tickFrame = (tickFrame + 1) % 24;
        if (!video.paused && video.currentTime > 0) {
          const s = Math.floor(video.currentTime);
          const f = Math.floor((video.currentTime % 1) * 24);
          tcEl.textContent = `PLAY 00:00:${String(s).padStart(2, '0')}:${String(f).padStart(2, '0')}`;
        } else {
          const now = new Date();
          const ss = String(now.getSeconds()).padStart(2, '0');
          tcEl.textContent = `REC 02:14:${ss}:${String(tickFrame).padStart(2, '0')}`;
        }
      }, 125);
    }
  }

  /* -------------------------------------------------------
     LIGHTBOX
     ------------------------------------------------------- */
  const lb = $('#lightbox');
  const lbImg = $('#lightboxImg');
  const lbCap = $('#lightboxCaption');
  const lbCount = $('#lightboxCount');
  const tiles = $$('#gallery .tile__btn');
  let lbIndex = 0;
  let lastFocus = null;

  function renderLB(i, dir = 0) {
    lbIndex = (i + tiles.length) % tiles.length;
    const t = tiles[lbIndex];
    const apply = () => {
      lbImg.src = t.dataset.full;
      lbImg.alt = $('img', t).alt;
      lbCap.textContent = t.dataset.caption || '';
      lbCount.textContent = `${String(lbIndex + 1).padStart(2, '0')} / ${String(tiles.length).padStart(2, '0')}`;
    };
    if (hasGSAP && dir) {
      gsap.to(lbImg, {
        opacity: 0, x: -30 * dir, duration: 0.35, ease: 'power2.in',
        onComplete: () => { apply(); gsap.fromTo(lbImg, { opacity: 0, x: 30 * dir }, { opacity: 1, x: 0, duration: 0.7, ease: 'power3.out' }); },
      });
    } else apply();
  }

  function openLB(i) {
    lastFocus = document.activeElement;
    renderLB(i);
    lb.hidden = false;
    lockScroll(true);
    if (hasGSAP) {
      gsap.fromTo(lb, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: 'power2.out' });
      gsap.fromTo('.lightbox__figure', { scale: 0.94, y: 20 }, { scale: 1, y: 0, duration: 1, ease: 'power3.out' });
    }
    $('.lightbox__close', lb).focus();
  }
  function closeLB() {
    const done = () => { lb.hidden = true; lockScroll(false); if (lastFocus) lastFocus.focus({ preventScroll: true }); };
    if (hasGSAP) gsap.to(lb, { opacity: 0, duration: 0.45, ease: 'power2.in', onComplete: done });
    else done();
  }

  tiles.forEach((t, i) => t.addEventListener('click', () => openLB(i)));
  $$('[data-close]', lb).forEach((el) => el.addEventListener('click', closeLB));
  $('#lightboxPrev').addEventListener('click', () => renderLB(lbIndex - 1, -1));
  $('#lightboxNext').addEventListener('click', () => renderLB(lbIndex + 1, 1));
  const lbFs = $('#lightboxFullscreen');
  if (lbFs) lbFs.addEventListener('click', () => toggleFullscreen(lb));

  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen(!lb.hidden ? lb : document.documentElement);
        return;
      }
      if ((e.key === 'l' || e.key === 'L') && torchToggle) {
        e.preventDefault();
        torchToggle.click();
        return;
      }
      if ((e.key === 'm' || e.key === 'M') && audioToggle) {
        e.preventDefault();
        audioToggle.click();
        return;
      }
    }
    if (e.key === 'Escape') { if (!lb.hidden) closeLB(); else closeMenu(); }
    if (lb.hidden) return;
    if (e.key === 'ArrowLeft') renderLB(lbIndex - 1, -1);
    if (e.key === 'ArrowRight') renderLB(lbIndex + 1, 1);
    if (e.key === 'Tab') {
      const f = $$('button', lb);
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  // Touch swipe in lightbox
  let sx = null;
  lb.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', (e) => {
    if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx;
    if (Math.abs(dx) > 50) renderLB(lbIndex + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    sx = null;
  });

  /* -------------------------------------------------------
     UTIL
     ------------------------------------------------------- */
  function debounce(fn, ms) {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  }
})();
