import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Header from '../../components/HomePage/Header';
import NavBar from '../../components/NavBar';
import {
  buildPlaylistCardsFromSelection,
  pickPlaylistCardsForFan,
} from './superclubPlaylistFromSelection';
import { readSuperclubPlaylistLock } from '../../utils/superclubPlaylistLock';
import line365 from '../../images/Superclub2/Line 365.svg';
import line368 from '../../images/Superclub2/Line 368.svg';
import line363 from '../../images/Superclub2/Line 363.svg';
import bookmarkIcon from '../../images/Superclub2/playlist-tile-bookmark.svg';
import './SuperclubPlaylistConfirmPage.css';

/** Figma 4558:17391 — 159.5×159.5 tiles; uniform fan overlap; shared `top` for wave alignment. */
const FAN_SLOT_TOP_PX = 35;
/** Visible width of each card before the next stacks on top (~32% overlap, same for every pair). */
const FAN_VISIBLE_STRIP_PX = 108;
const FAN_OVERLAP_STEP_PX = FAN_VISIBLE_STRIP_PX;
const FAN_ORIGIN_X_PX = 0;
/** One marquee period = 4 strips so slab B card0 meets slab A card3 with the same overlap. */
const FAN_MARQUEE_PERIOD_PX = FAN_OVERLAP_STEP_PX * 4;

const FAN_SLOT_SHELLS = ['t10', 't2', 't7', 't5'];

const FAN_SLOTS = FAN_SLOT_SHELLS.map((shell, i) => ({
  slot: `c${i}`,
  left: FAN_ORIGIN_X_PX + i * FAN_OVERLAP_STEP_PX,
  top: FAN_SLOT_TOP_PX,
  z: i + 1,
  shell,
}));

const SLOT_ORDER = FAN_SLOTS.map((s) => s.slot);

const SLOT_LEFT_PX = Object.fromEntries(FAN_SLOTS.map((s) => [s.slot, s.left]));

function buildScaledSlotLeftPx(lanePx) {
  const scale = lanePx / FAN_MARQUEE_PERIOD_PX;
  return Object.fromEntries(FAN_SLOTS.map(({ slot, left }) => [slot, left * scale]));
}

function cardForSlot(slotId, cards) {
  const idx = SLOT_ORDER.indexOf(slotId);
  if (idx < 0 || idx >= cards.length) return null;
  return cards[idx];
}

function parseMarqueeDurationMs(cssValue) {
  const raw = (cssValue || '').trim();
  if (!raw) return 22000;
  const n = parseFloat(raw);
  if (Number.isNaN(n) || n <= 0) return 22000;
  if (raw.endsWith('ms')) return n;
  return n * 1000;
}

function playlistFanTiles(cards, idSuffix, listItem, slotLeftPx) {
  return FAN_SLOTS.map(({ slot, top, z, shell }) => {
    const card = cardForSlot(slot, cards);
    const left = slotLeftPx[slot] ?? 0;
    if (!card) return null;
    return (
      <article
        key={`${slot}-${idSuffix}`}
        data-pc-slot={slot}
        data-pc-slab={idSuffix}
        data-pc-card={card.id}
        className={`superclub-pc__tile superclub-pc__tile--${shell}${card.id === 'other' ? ' superclub-pc__tile--custom' : ''}${card.userSelected === false ? ' superclub-pc__tile--faded' : ''}`}
        style={{ left, top, zIndex: z }}
        role={listItem ? 'listitem' : undefined}
      >
        <div className="superclub-pc__tile-motion">
          <div className="superclub-pc__tile-media">
            <img src={card.image} alt="" className="superclub-pc__tile-img" draggable={false} loading="lazy" />
          </div>
          <div className="superclub-pc__tile-ghost" aria-hidden>
            <img src={card.image} alt="" className="superclub-pc__tile-ghost-img" draggable={false} />
          </div>
          <div className="superclub-pc__tile-grad-a" aria-hidden />
          <div className="superclub-pc__tile-grad-b" aria-hidden />
          <div className="superclub-pc__tile-body">
            <p className="superclub-pc__tile-cat">{card.category}</p>
            <p className="superclub-pc__tile-title">{card.title}</p>
            <p className="superclub-pc__tile-sub">{card.subtitle}</p>
          </div>
          {shell === 't5' ? (
            <div className="superclub-pc__tile-bookmark" aria-hidden>
              <img src={bookmarkIcon} alt="" width={16} height={16} />
            </div>
          ) : null}
          <div className="superclub-pc__tile-rim" aria-hidden />
        </div>
      </article>
    );
  });
}

/**
 * Post–early-access playlist confirmation (Figma 4558:17284).
 */
export default function SuperclubPlaylistConfirmPage({
  userName = 'there',
  playlistPayload = null,
  onMenuClick,
  onNavigateHome,
  onNavigateToDoctors,
  onNavigateToPackages,
  onNavigateToSuperClub,
  onOpenCura,
  onStayUpdated,
}) {
  const cards = useMemo(() => {
    const payload =
      playlistPayload ||
      (typeof window !== 'undefined' ? readSuperclubPlaylistLock().payload : null) ||
      {};
    return pickPlaylistCardsForFan(buildPlaylistCardsFromSelection(payload));
  }, [playlistPayload]);
  const fanMarqueeRef = useRef(null);
  const fanTrackRef = useRef(null);
  const slotLeftPxRef = useRef(SLOT_LEFT_PX);
  const [slotLeftPx, setSlotLeftPx] = useState(SLOT_LEFT_PX);

  useLayoutEffect(() => {
    const root = fanMarqueeRef.current;
    const track = fanTrackRef.current;
    if (!root || !track || cards.length === 0) {
      return undefined;
    }

    track.getAnimations?.().forEach((a) => a.cancel());
    track.classList.remove('superclub-pc__fan-marquee-inner--css-fallback');

    let rafId = 0;
    let alive = true;
    let lanePx = FAN_MARQUEE_PERIOD_PX;
    let durationMs = parseMarqueeDurationMs(getComputedStyle(root).getPropertyValue('--pc-marquee-duration'));
    const t0 = performance.now();

    const syncMetrics = () => {
      const viewW = root.clientWidth;
      lanePx = viewW > 0 ? viewW : FAN_MARQUEE_PERIOD_PX;
      root.style.setProperty('--pc-fan-w', `${lanePx}px`);
      const scaled = buildScaledSlotLeftPx(lanePx);
      slotLeftPxRef.current = scaled;
      setSlotLeftPx(scaled);
      durationMs = parseMarqueeDurationMs(getComputedStyle(root).getPropertyValue('--pc-marquee-duration'));
    };

    const clearTileWave = () => {
      track.querySelectorAll('article[data-pc-slot]').forEach((el) => {
        el.style.removeProperty('transform');
      });
    };

    const TWO_PI = Math.PI * 2;
    const WAVE_AMP_PX = 18;
    const WAVE_LENGTH_PX = 220;
    const WAVE_TIME_HZ = 0.1;

    const frame = (now) => {
      if (!alive) return;
      const u = ((now - t0) % durationMs) / durationMs;
      const xTrack = (-1 + u) * lanePx;
      track.style.transform = `translate3d(${xTrack.toFixed(2)}px, 0, 0)`;

      const tSec = (now - t0) / 1000;
      const k = TWO_PI / WAVE_LENGTH_PX;
      track.querySelectorAll('article[data-pc-slot]').forEach((art) => {
        const slot = art.getAttribute('data-pc-slot');
        const slab = art.getAttribute('data-pc-slab');
        const slabOffset = slab === 'b' ? lanePx : 0;
        const leftPx = slot ? slotLeftPxRef.current[slot] ?? 0 : 0;
        const sAlong = leftPx + slabOffset + xTrack;
        const phase = k * sAlong + TWO_PI * WAVE_TIME_HZ * tSec;
        const dy = WAVE_AMP_PX * Math.sin(phase);
        art.style.transform = `translate3d(0, ${dy.toFixed(2)}px, 0)`;
      });

      rafId = window.requestAnimationFrame(frame);
    };

    syncMetrics();
    rafId = window.requestAnimationFrame(frame);

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => syncMetrics()) : null;
    ro?.observe(root);

    return () => {
      alive = false;
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      track.getAnimations?.().forEach((a) => a.cancel());
      track.style.removeProperty('transform');
      clearTileWave();
    };
  }, [cards.length, playlistPayload]);

  const handleNav = useCallback(
    (itemId) => {
      if (itemId === 'home' && onNavigateHome) {
        onNavigateHome();
        return;
      }
      if (itemId === 'super-sync' && onNavigateToDoctors) {
        onNavigateToDoctors();
        return;
      }
      if (itemId === 'packages' && onNavigateToPackages) {
        onNavigateToPackages();
        return;
      }
      if (itemId === 'super-club' && onNavigateToSuperClub) {
        onNavigateToSuperClub();
        return;
      }
      if (itemId === 'cura' && onOpenCura) {
        onOpenCura();
      }
    },
    [onNavigateHome, onNavigateToDoctors, onNavigateToPackages, onNavigateToSuperClub, onOpenCura]
  );

  const handleStay = useCallback(() => {
    if (onStayUpdated) {
      onStayUpdated();
      return;
    }
    onNavigateHome?.();
  }, [onStayUpdated, onNavigateHome]);

  return (
    <div className="superclub-pc">
      <div className="superclub-pc__top">
        <Header name={userName} onMenuClick={onMenuClick} showGreeting={false} />
        <p className="superclub-pc__kicker">You&apos;ll love what&apos;s coming</p>
      </div>

      <main className="superclub-pc__main">
        <div className="superclub-pc__col">
          <div className="superclub-pc__block">
            <div className="superclub-pc__copy">
              <h1 className="superclub-pc__headline">Those were some Interesting Choices!</h1>
              <p className="superclub-pc__lede">Something built for your active life is on its way.</p>
            </div>

            <div className={`superclub-pc__fan-wrap${cards.length === 0 ? ' superclub-pc__fan-wrap--collapsed' : ''}`}>
              {cards.length === 0 ? (
                <p className="superclub-pc__empty">Select sports on the previous screen to build your playlist preview.</p>
              ) : (
                <>
                  <div className="superclub-pc__lines" aria-hidden>
                    <img src={line365} alt="" className="superclub-pc__fan-line superclub-pc__fan-line--365" draggable={false} />
                    <img src={line368} alt="" className="superclub-pc__fan-line superclub-pc__fan-line--368" draggable={false} />
                    <img src={line363} alt="" className="superclub-pc__fan-line superclub-pc__fan-line--363" draggable={false} />
                  </div>
                  <div
                    ref={fanMarqueeRef}
                    className="superclub-pc__fan superclub-pc__fan--marquee"
                    style={{ '--pc-fan-strip': `${FAN_VISIBLE_STRIP_PX}px` }}
                  >
                    <div ref={fanTrackRef} className="superclub-pc__fan-marquee-inner">
                      <div className="superclub-pc__fan-slab" role="list" aria-label="Your selected sports">
                        {playlistFanTiles(cards, 'a', true, slotLeftPx)}
                      </div>
                      <div className="superclub-pc__fan-slab" aria-hidden="true">
                        {playlistFanTiles(cards, 'b', false, slotLeftPx)}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="superclub-pc__cta-margin">
              <button type="button" className="superclub-pc__cta" onClick={handleStay}>
                Spot Reserved
              </button>
            </div>
          </div>
        </div>
      </main>

      <NavBar defaultActive="super-club" onNavigate={handleNav} />
    </div>
  );
}
