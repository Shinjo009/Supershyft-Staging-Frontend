import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import './navbar2.css';
import {
  IconHome,
  IconSuperCare,
  IconSuperClub,
  IconPackages,
  IconCura,
} from './NavIcons';
import { prefetchRouteChunk } from '../../utils/routePrefetch';

/**
 * Floating bottom nav — Figma BNB-22 + iOS glass.
 * Same DOM on every route; only the active slot styling changes.
 * Order: Home · Super Care · Super Club · Packages | Cura
 */
export default function NavBar2({ defaultActive = 'home', onNavigate }) {
  const navItems = useMemo(
    () => [
      { id: 'home', label: 'Home', Icon: IconHome },
      { id: 'super-sync', label: 'Super Care', Icon: IconSuperCare },
      { id: 'super-club', label: 'Super Club', Icon: IconSuperClub },
      { id: 'packages', label: 'Packages', Icon: IconPackages },
    ],
    []
  );

  const [activeItem, setActiveItem] = useState(defaultActive);
  const prevDefaultActiveRef = useRef(null);

  useLayoutEffect(() => {
    if (prevDefaultActiveRef.current === defaultActive) {
      return;
    }
    prevDefaultActiveRef.current = defaultActive;
    setActiveItem(defaultActive);
  }, [defaultActive]);

  const navigateTo = useCallback(
    (id) => {
      prefetchRouteChunk(id);
      if (id !== activeItem) {
        setActiveItem(id);
      }
      onNavigate?.(id);
    },
    [activeItem, onNavigate]
  );

  return (
    <nav className="navbar2" aria-label="Main navigation">
      <div className="navbar2__dock">
        <div className="navbar2__pill">
          {navItems.map(({ id, label, Icon }) => {
            const isActive = activeItem === id;
            return (
              <button
                key={id}
                type="button"
                className={`navbar2__tab${isActive ? ' navbar2__tab--active' : ''}`}
                aria-label={label}
                aria-current={isActive ? 'page' : undefined}
                data-tour={
                  id === 'super-sync'
                    ? 'nav-super-care'
                    : id === 'packages'
                      ? 'nav-packages'
                      : undefined
                }
                onClick={() => navigateTo(id)}
                onPointerEnter={() => prefetchRouteChunk(id)}
              >
                <span className="navbar2__tab-chip">
                  <Icon className="navbar2__glyph" />
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className={`navbar2__cura${activeItem === 'cura' ? ' navbar2__cura--active' : ''}`}
          aria-label="Cura"
          aria-current={activeItem === 'cura' ? 'page' : undefined}
          data-tour="nav-cura"
          onClick={() => navigateTo('cura')}
          onPointerEnter={() => prefetchRouteChunk('cura')}
        >
          <IconCura className="navbar2__glyph" />
        </button>
      </div>
    </nav>
  );
}
