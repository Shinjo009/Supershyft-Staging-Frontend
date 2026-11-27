import React, { useEffect, useRef } from 'react';

/**
 * Live Cura particle orb (Canvas 2D).
 * Dense bright magenta core → sparse fuzzy rim, continuous rotation.
 * Perf ideas from MetabolicAgeOrb2: DPR cap, pause only when tab hidden /
 * fully off-screen, lighter budget on weak devices.
 */

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const hash01 = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const pickBudget = () => {
  if (typeof window === 'undefined') {
    return { count: 900, dprCap: 1.75, skipOdd: false };
  }
  const cores = Number(navigator.hardwareConcurrency) || 4;
  const memory = Number(navigator.deviceMemory) || 4;
  const width = window.innerWidth || 390;
  if (cores <= 4 || memory <= 2 || width < 380) {
    return { count: 560, dprCap: 1.4, skipOdd: true };
  }
  if (cores <= 6 || memory <= 4) {
    return { count: 780, dprCap: 1.65, skipOdd: false };
  }
  return { count: 1050, dprCap: 1.9, skipOdd: false };
};

/** Soft glow sprites — hot pink / magenta / violet */
const makeSprites = () => {
  const colors = [
    [255, 150, 230],
    [240, 80, 200],
    [180, 90, 235],
    [140, 120, 255],
  ];
  return colors.map(([r, g, b]) => {
    const size = 48;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const sctx = c.getContext('2d');
    if (!sctx) {
      return c;
    }
    const m = size * 0.5;
    const g1 = sctx.createRadialGradient(m, m, 0, m, m, m);
    g1.addColorStop(0, 'rgba(255,255,255,1)');
    g1.addColorStop(0.15, `rgba(${r},${g},${b},1)`);
    g1.addColorStop(0.4, `rgba(${r},${g},${b},0.45)`);
    g1.addColorStop(0.7, `rgba(${r},${g},${b},0.08)`);
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = g1;
    sctx.fillRect(0, 0, size, size);
    return c;
  });
};

/**
 * Dense core, sparse rim (matches screenshot nebula).
 * Fib-sphere shell + inward fill biased to center.
 */
const buildParticles = (count) => {
  const xs = new Float32Array(count);
  const ys = new Float32Array(count);
  const zs = new Float32Array(count);
  const hues = new Uint8Array(count);
  const sizes = new Float32Array(count);
  const spin = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    const n1 = hash01(i * 1.7);
    const n2 = hash01(i * 4.3 + 19);
    const n3 = hash01(i * 9.1 + 7);

    // Radius bias: pow > 1 → more particles near center
    const radial = Math.pow(n1, 0.55);
    const t = i / Math.max(1, count - 1);
    const yUnit = 1 - 2 * t;
    const rAtY = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
    const theta = GOLDEN * i + n2 * 0.4;

    const x = Math.cos(theta) * rAtY * radial;
    const y = yUnit * radial;
    const z = Math.sin(theta) * rAtY * radial;

    // Soft crust irregularity on outer particles
    const edge = radial > 0.72 ? 1 + (n2 - 0.5) * 0.18 : 1 + (n3 - 0.5) * 0.06;

    xs[i] = x * edge;
    ys[i] = y * edge;
    zs[i] = z * edge;

    if (radial < 0.35) {
      hues[i] = n2 > 0.5 ? 0 : 1; // brightest pinks in core
    } else if (radial < 0.65) {
      hues[i] = n1 > 0.45 ? 1 : 2;
    } else {
      hues[i] = n2 > 0.55 ? 2 : 3;
    }

    sizes[i] = (1.15 - radial * 0.7) * (0.7 + n3 * 1.1);
    spin[i] = (n2 - 0.5) * 0.55; // individual drift around Y
    phases[i] = n3 * Math.PI * 2;
  }

  return { xs, ys, zs, hues, sizes, spin, phases, count };
};

const CuraOrb = () => {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) {
      return undefined;
    }

    // Avoid desynchronized — can freeze/blank on some Windows GPU paths
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      return undefined;
    }

    const budget = pickBudget();
    const particles = buildParticles(budget.count);
    const { xs, ys, zs, hues, sizes, spin, phases, count } = particles;
    const sprites = makeSprites();

    let rafId = 0;
    let alive = true;
    let looping = false;
    let pageVisible = typeof document === 'undefined' ? true : !document.hidden;
    // Stay true until IO confirms off-screen (avoids mount race killing the loop)
    let onScreen = true;
    let sawIntersect = false;
    let angleY = 0;
    let angleX = 0.2;
    let lastTs = 0;
    let frameGate = 0;
    let bufferW = 0;
    let bufferH = 0;
    let cssW = 1;
    let cssH = 1;

    const shouldAnimate = () => alive && pageVisible && onScreen;

    const syncSize = () => {
      cssW = Math.max(1, Math.round(wrap.clientWidth));
      cssH = Math.max(1, Math.round(wrap.clientHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, budget.dprCap);
      const nextW = Math.max(2, Math.round(cssW * dpr));
      const nextH = Math.max(2, Math.round(cssH * dpr));
      if (nextW !== bufferW || nextH !== bufferH) {
        bufferW = nextW;
        bufferH = nextH;
        canvas.width = bufferW;
        canvas.height = bufferH;
      }
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
    };

    const paint = (timeSec) => {
      const w = bufferW;
      const h = bufferH;
      if (w < 2 || h < 2) {
        return;
      }

      const cx = w * 0.5;
      const cy = h * 0.46;
      const baseR = Math.min(w, h) * 0.4;
      const breath = 1 + Math.sin(timeSec * 1.1) * 0.035;
      const radius = baseR * breath;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Intense magenta core bloom
      const haze = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.25);
      haze.addColorStop(0, 'rgba(255, 120, 230, 0.55)');
      haze.addColorStop(0.25, 'rgba(200, 70, 210, 0.32)');
      haze.addColorStop(0.55, 'rgba(120, 50, 180, 0.12)');
      haze.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = haze;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.25, 0, Math.PI * 2);
      ctx.fill();

      const cosX = Math.cos(angleX);
      const sinX = Math.sin(angleX);

      ctx.globalCompositeOperation = 'lighter';

      for (let pass = 0; pass < 2; pass += 1) {
        for (let i = 0; i < count; i += 1) {
          // Per-particle spin around Y for organic live motion
          const a = angleY + spin[i] * timeSec * 0.9;
          const cA = Math.cos(a);
          const sA = Math.sin(a);
          const x0 = xs[i];
          const y0 = ys[i];
          const z0 = zs[i];

          const xz = x0 * cA - z0 * sA;
          const zz = x0 * sA + z0 * cA;
          const yz = y0 * cosX - zz * sinX;
          const z1 = y0 * sinX + zz * cosX;

          const isFront = z1 >= 0;
          if ((pass === 0) === isFront) {
            continue;
          }

          const depth = (z1 + 1) * 0.5;
          const twinkle = 0.72 + 0.28 * Math.sin(timeSec * 3.2 + phases[i]);
          const px = cx + xz * radius;
          const py = cy + yz * radius;
          const drawSize = (2.2 + sizes[i] * 4.2) * (0.35 + depth * 1.05) * twinkle * (w / 360);
          const alpha = (0.25 + depth * 0.75) * (pass === 0 ? 0.45 : 1) * twinkle;

          ctx.globalAlpha = Math.min(1, alpha);
          ctx.drawImage(
            sprites[hues[i]],
            px - drawSize * 0.5,
            py - drawSize * 0.5,
            drawSize,
            drawSize,
          );
        }
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    };

    const animate = (ts) => {
      if (!alive) {
        looping = false;
        return;
      }
      if (!shouldAnimate()) {
        looping = false;
        rafId = 0;
        return;
      }

      rafId = window.requestAnimationFrame(animate);

      if (budget.skipOdd) {
        frameGate += 1;
        if ((frameGate & 1) === 0) {
          return;
        }
      }

      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;

      // Clearly visible rotation (~0.7 rad/s ≈ full turn ~9s)
      angleY += dt * 0.7;
      angleX = 0.18 + Math.sin(ts * 0.00045) * 0.08;
      paint(ts * 0.001);
    };

    const startLoop = () => {
      if (!alive || looping || !shouldAnimate()) {
        return;
      }
      looping = true;
      lastTs = 0;
      rafId = window.requestAnimationFrame(animate);
    };

    const stopLoop = () => {
      looping = false;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const syncLoop = () => {
      if (shouldAnimate()) {
        startLoop();
      } else {
        stopLoop();
      }
    };

    const onVisibility = () => {
      pageVisible = !document.hidden;
      syncLoop();
    };

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
          ([entry]) => {
            const hit = Boolean(entry?.isIntersecting);
            if (hit) {
              sawIntersect = true;
              onScreen = true;
            } else if (sawIntersect) {
              // Only pause after we've confirmed it was on-screen at least once
              onScreen = false;
            }
            syncLoop();
          },
          { threshold: 0, rootMargin: '40px' },
        )
        : null;
    io?.observe(wrap);

    let resizeRaf = 0;
    const onResize = () => {
      if (resizeRaf) {
        return;
      }
      resizeRaf = window.requestAnimationFrame(() => {
        resizeRaf = 0;
        syncSize();
        if (!looping && shouldAnimate()) {
          paint(performance.now() * 0.001);
          startLoop();
        }
      });
    };
    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(wrap);

    document.addEventListener('visibilitychange', onVisibility);

    syncSize();
    paint(0);
    startLoop();

    // Kick again next frame in case first layout was 0×0
    const bootId = window.requestAnimationFrame(() => {
      syncSize();
      if (!looping) {
        startLoop();
      }
    });

    return () => {
      alive = false;
      stopLoop();
      window.cancelAnimationFrame(bootId);
      document.removeEventListener('visibilitychange', onVisibility);
      io?.disconnect();
      ro?.disconnect();
      if (resizeRaf) {
        window.cancelAnimationFrame(resizeRaf);
      }
    };
  }, []);

  return (
    <div className="cura-page__orb-wrap" ref={wrapRef} aria-hidden="true">
      <div className="cura-page__orb-glow" />
      <canvas className="cura-page__orb-canvas" ref={canvasRef} />
    </div>
  );
};

export default CuraOrb;
