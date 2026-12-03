import React, { useEffect, useRef } from 'react';

/**
 * Live Cura particle orb — Figma 9745:37538.
 *
 * Radii from measured Figma radial CDF (peak ~0.85). Colors from measured
 * Y LUT. Soft bloom on fine dust recreates mid-disk glow without filling
 * the eye. Outside → inside drift + slow spin.
 */

const TWO_PI = Math.PI * 2;

/** Measured radial mass from Figma PNG (40 bins over [0,1] of image half-size). */
const RADIUS_WEIGHTS = [
  0, 0.000758, 0.000741, 0.001297, 0.000758, 0.001061, 0.00123, 0.001651,
  0.002004, 0.002392, 0.003857, 0.004346, 0.005997, 0.006182, 0.006603, 0.009534,
  0.00945, 0.008742, 0.009652, 0.010932, 0.013442, 0.013913, 0.014267, 0.020112,
  0.021342, 0.024593, 0.025553, 0.030471, 0.039466, 0.048731, 0.06726, 0.104081,
  0.140314, 0.169151, 0.179763, 0.000354, 0, 0, 0, 0,
];

/**
 * Cool top → teal mid → warm bottom (Figma hues, saturated enough to
 * read on purple — not washed white “speck” dots).
 */
const Y_COLOR_LUT = [
  [70, 130, 210],
  [85, 155, 225],
  [95, 170, 220],
  [100, 185, 210],
  [110, 195, 195],
  [125, 200, 175],
  [145, 200, 155],
  [165, 195, 140],
  [185, 185, 125],
  [200, 170, 105],
  [215, 155, 85],
  [220, 140, 70],
];

const RADIUS_BINS = RADIUS_WEIGHTS.length;

const buildCdf = (weights, startBin = 0) => {
  const cdf = new Float64Array(RADIUS_BINS);
  let sum = 0;
  for (let i = 0; i < RADIUS_BINS; i += 1) {
    if (i >= startBin) {
      sum += weights[i];
    }
    cdf[i] = sum;
  }
  const last = cdf[RADIUS_BINS - 1] || 1;
  for (let i = 0; i < RADIUS_BINS; i += 1) {
    cdf[i] /= last;
  }
  return cdf;
};

const RADIUS_CDF = buildCdf(RADIUS_WEIGHTS, 0);
const RIM_CDF = buildCdf(RADIUS_WEIGHTS, Math.floor(0.78 * RADIUS_BINS));

const hash01 = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const sampleRadiusFromCdf = (u, cdf) => {
  let lo = 0;
  let hi = RADIUS_BINS - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cdf[mid] < u) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  const bin = lo;
  const prev = bin > 0 ? cdf[bin - 1] : 0;
  const span = Math.max(1e-9, cdf[bin] - prev);
  const t = (u - prev) / span;
  return (bin + Math.min(1, Math.max(0, t))) / RADIUS_BINS;
};

const pickBudget = () => {
  if (typeof window === 'undefined') {
    return { count: 5200, dprCap: 1.85, skipOdd: false };
  }
  const cores = Number(navigator.hardwareConcurrency) || 4;
  const memory = Number(navigator.deviceMemory) || 4;
  const width = window.innerWidth || 390;
  // Fewer particles → soft nebula dust, not a swarm of white mites
  if (cores <= 4 || memory <= 2 || width < 380) {
    return { count: 3400, dprCap: 1.5, skipOdd: true };
  }
  if (cores <= 6 || memory <= 4) {
    return { count: 4800, dprCap: 1.75, skipOdd: false };
  }
  return { count: 6200, dprCap: 2, skipOdd: false };
};

/** Soft colored glow — no white pinpoint cores (those read as “parasites”). */
const makeSprites = () =>
  Y_COLOR_LUT.map(([r, g, b]) => {
    const size = 28;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const sctx = c.getContext('2d');
    if (!sctx) {
      return c;
    }
    const m = size * 0.5;
    const g1 = sctx.createRadialGradient(m, m, 0, m, m, m);
    g1.addColorStop(0, `rgba(${Math.min(255, r + 40)},${Math.min(255, g + 35)},${Math.min(255, b + 30)},0.95)`);
    g1.addColorStop(0.2, `rgba(${r},${g},${b},0.85)`);
    g1.addColorStop(0.45, `rgba(${r},${g},${b},0.35)`);
    g1.addColorStop(0.75, `rgba(${r},${g},${b},0.08)`);
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = g1;
    sctx.fillRect(0, 0, size, size);
    return c;
  });

const hueIndexFromY = (yUnit) => {
  const t = Math.min(0.999, Math.max(0, (yUnit + 1) * 0.5));
  return Math.round(t * (Y_COLOR_LUT.length - 1));
};

const buildParticles = (count) => {
  const angles = new Float32Array(count);
  const radii = new Float32Array(count);
  const depths = new Float32Array(count);
  const speeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const spin = new Float32Array(count);
  const phases = new Float32Array(count);
  const noise = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    const n1 = hash01(i * 1.7);
    const n2 = hash01(i * 4.3 + 19);
    const n3 = hash01(i * 9.1 + 7);
    const n4 = hash01(i * 13.7 + 3);

    angles[i] = ((i + n2) / count) * TWO_PI;
    let r = sampleRadiusFromCdf(n1 * 0.999, RADIUS_CDF);
    // Keep only a thin dust trail in the middle — rest stays on the dense rim
    if (r < 0.7) {
      if (n4 > 0.1) {
        r = sampleRadiusFromCdf(0.35 + n1 * 0.65, RIM_CDF);
      } else {
        r = 0.48 + n1 * 0.22; // sparse mid only (~10%)
      }
    }
    radii[i] = r;
    depths[i] = (n3 - 0.5) * 0.16;
    noise[i] = n3;
    phases[i] = n3 * TWO_PI;
    spin[i] = (n2 - 0.5) * 0.06;
    sizes[i] = 0.55 + n4 * 0.9;
    speeds[i] = radii[i] >= 0.8
      ? 0.014 + n2 * 0.018
      : 0.032 + n2 * 0.04;
  }

  return {
    angles, radii, depths, speeds, sizes, spin, phases, noise, count,
  };
};

const respawnOnRim = (radii, depths, i, salt) => {
  const n = hash01(i * 19.1 + salt);
  const n2 = hash01(i * 7.3 + salt * 1.3);
  radii[i] = sampleRadiusFromCdf(n * 0.999, RIM_CDF);
  depths[i] = (n2 - 0.5) * 0.16;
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

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      return undefined;
    }

    const budget = pickBudget();
    const particles = buildParticles(budget.count);
    const {
      angles, radii, depths, speeds, sizes, spin, phases, noise, count,
    } = particles;
    const sprites = makeSprites();

    let rafId = 0;
    let alive = true;
    let looping = false;
    let pageVisible = typeof document === 'undefined' ? true : !document.hidden;
    let onScreen = true;
    let sawIntersect = false;
    let ringSpin = 0;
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
      const cy = h * 0.5;
      // CDF is fraction of image half-size
      const radius = Math.min(w, h) * 0.5;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      // Particles only — no haze ring / circular stroke (reads as a border)
      ctx.globalCompositeOperation = 'lighter';
      const scale = w / 300;

      for (let pass = 0; pass < 2; pass += 1) {
        for (let i = 0; i < count; i += 1) {
          const z0 = depths[i];
          const isFront = z0 >= 0;
          if ((pass === 0) === isFront) {
            continue;
          }

          const rLive = radii[i];
          if (rLive < 0.04) {
            continue;
          }

          const ang = angles[i] + ringSpin + spin[i] * timeSec;
          const x0 = Math.cos(ang) * rLive;
          const y0 = Math.sin(ang) * rLive;

          let rimFade;
          if (rLive >= 0.84) {
            rimFade = 1.2;
          } else if (rLive >= 0.78) {
            rimFade = 0.95 + ((rLive - 0.78) / 0.06) * 0.25;
          } else if (rLive >= 0.7) {
            rimFade = 0.5 + ((rLive - 0.7) / 0.08) * 0.45;
          } else if (rLive >= 0.55) {
            rimFade = 0.1 + ((rLive - 0.55) / 0.15) * 0.28;
          } else if (rLive >= 0.4) {
            rimFade = 0.04 + ((rLive - 0.4) / 0.15) * 0.06;
          } else {
            rimFade = 0.02;
          }

          const depth = 0.72 + z0 * 0.28;
          const twinkle = 0.92 + 0.08 * Math.sin(timeSec * 2.2 + phases[i]);
          const px = cx + x0 * radius;
          const py = cy + y0 * radius;

          // Soft luminous dust — larger/softer than hard white flecks
          const drawSize = (1.6 + sizes[i] * 2.1) * (0.85 + depth * 0.2) * twinkle * scale;
          const alpha =
            (0.38 + depth * 0.28) * rimFade * twinkle * (pass === 0 ? 0.35 : 1);

          if (alpha < 0.05 || drawSize < 0.7) {
            continue;
          }

          const hue = hueIndexFromY(y0 / Math.max(0.001, rLive));
          ctx.globalAlpha = Math.min(0.95, alpha);
          ctx.drawImage(
            sprites[hue],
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

      for (let i = 0; i < count; i += 1) {
        radii[i] -= speeds[i] * dt;
        // Respawn before the eye fills — keeps the hollow middle
        if (radii[i] < 0.42) {
          respawnOnRim(radii, depths, i, ts * 0.001 + i);
        }
      }

      ringSpin += dt * 0.085;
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
      <canvas className="cura-page__orb-canvas" ref={canvasRef} />
    </div>
  );
};

export default CuraOrb;
