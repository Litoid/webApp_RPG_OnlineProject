// made by alienGraphs | client/src/ui/HudIcons.ts
import { ITEM_ID } from '@rpg/shared';

const SVG_NS = 'http://www.w3.org/2000/svg';

function makeSvg(size: number, viewBox: string, bodyMarkup: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', `${size}`);
  svg.setAttribute('height', `${size}`);
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = bodyMarkup;
  return svg;
}

export function createBagIcon(size = 18): SVGSVGElement {
  return makeSvg(size, '0 0 24 24',
    '<path d="M8 7V6a4 4 0 0 1 8 0v1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="4" y="7" width="16" height="13" rx="3" fill="rgba(232,190,85,0.2)" stroke="currentColor" stroke-width="2"/><path d="M4 12h16" stroke="currentColor" stroke-width="1.8"/><rect x="10" y="10.5" width="4" height="3" rx="0.8" fill="currentColor"/>');
}

export function createStatsIcon(size = 18): SVGSVGElement {
  return makeSvg(size, '0 0 24 24',
    '<polygon points="12,3 20,8 20,16 12,21 4,16 4,8" fill="rgba(169,146,255,0.2)" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>');
}

export function createSpellbookIcon(size = 18): SVGSVGElement {
  return makeSvg(size, '0 0 24 24',
    '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z" fill="rgba(155,107,255,0.2)" stroke="currentColor" stroke-width="1.9"/><path d="M12 7l1.2 2.6L16 10l-2.2 1.8.6 2.8L12 13.2 9.6 14.6l.6-2.8L8 10l2.8-.4z" fill="currentColor"/>');
}

export function createEmoteIcon(size = 18): SVGSVGElement {
  return makeSvg(size, '0 0 24 24',
    '<circle cx="12" cy="12" r="8.5" fill="rgba(77,216,255,0.16)" stroke="currentColor" stroke-width="1.9"/><circle cx="9.2" cy="10" r="1.2" fill="currentColor"/><circle cx="14.8" cy="10" r="1.2" fill="currentColor"/><path d="M8.5 14c1 1.6 2.2 2.2 3.5 2.2s2.5-.6 3.5-2.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>');
}

export function createSettingsIcon(size = 18): SVGSVGElement {
  return makeSvg(size, '0 0 24 24',
    '<circle cx="12" cy="12" r="3.2" stroke="currentColor" stroke-width="2"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>');
}

export function createDashIcon(size = 22): SVGSVGElement {
  return makeSvg(size, '0 0 24 24',
    '<path d="M4 12h11M11 6l6 6-6 6" stroke="#c89eff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 6l3 3M17 18l3-3" stroke="#79d2ff" stroke-width="2" stroke-linecap="round"/>');
}

export function createInteractIcon(size = 22): SVGSVGElement {
  return makeSvg(size, '0 0 24 24',
    '<path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z" fill="rgba(255,224,125,0.28)" stroke="#ffe07d" stroke-width="1.9" stroke-linejoin="round"/>');
}

export function createLogIcon(size = 20): SVGSVGElement {
  return makeSvg(size, '0 0 24 24',
    '<rect x="3" y="4" width="18" height="16" rx="2.5" fill="rgba(74,102,156,0.16)" stroke="currentColor" stroke-width="2"/><path d="M7 9l3 3-3 3M12 15h5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>');
}

export function createAudioOnIcon(size = 20): SVGSVGElement {
  return makeSvg(size, '0 0 24 24',
    '<path d="M4 9h4l5-4v14l-5-4H4z" fill="rgba(121,184,255,0.2)" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>');
}

export function createAudioMutedIcon(size = 20): SVGSVGElement {
  return makeSvg(size, '0 0 24 24',
    '<path d="M4 9h4l5-4v14l-5-4H4z" fill="rgba(255,90,110,0.2)" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="#ff6b81" stroke-width="2.2" stroke-linecap="round"/>');
}

export function createMoonIcon(size = 14): SVGSVGElement {
  return makeSvg(size, '0 0 24 24',
    '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z" fill="#e5c158" stroke="#7d5700" stroke-width="1.8" stroke-linejoin="round"/>');
}

export function createSkullIcon(size = 28): SVGSVGElement {
  return makeSvg(size, '0 0 24 24',
    '<path d="M12 3a7 7 0 0 0-7 7c0 2.6 1.4 4.8 3.5 6v2.5a1.5 1.5 0 0 0 1.5 1.5h4a1.5 1.5 0 0 0 1.5-1.5V16c2.1-1.2 3.5-3.4 3.5-6a7 7 0 0 0-7-7z" fill="#eef2fa" stroke="#2b3a55" stroke-width="1.8"/><circle cx="9.2" cy="10.5" r="1.6" fill="#8f2230"/><circle cx="14.8" cy="10.5" r="1.6" fill="#8f2230"/><path d="M10.5 15.5v2M13.5 15.5v2" stroke="#2b3a55" stroke-width="1.6" stroke-linecap="round"/>');
}

export function createFallbackItemIcon(itemId: number, size = 26): SVGSVGElement {
  if (itemId === ITEM_ID.RED_POTION) {
    return makeSvg(size, '0 0 24 24',
      '<path d="M10 3h4v4l4.5 7.5A4.5 4.5 0 0 1 14.6 21H9.4a4.5 4.5 0 0 1-3.9-6.5L10 7z" fill="#ff5a6e" stroke="#7d1c28" stroke-width="1.8" stroke-linejoin="round"/><rect x="9" y="2.5" width="6" height="2" rx="1" fill="#e8be55"/>');
  }
  if (itemId === ITEM_ID.MANA_CELL) {
    return makeSvg(size, '0 0 24 24',
      '<path d="M10 3h4v4l4.5 7.5A4.5 4.5 0 0 1 14.6 21H9.4a4.5 4.5 0 0 1-3.9-6.5L10 7z" fill="#46a6ff" stroke="#183f7a" stroke-width="1.8" stroke-linejoin="round"/><rect x="9" y="2.5" width="6" height="2" rx="1" fill="#d0e8ff"/>');
  }
  if (itemId === ITEM_ID.GOLDEN_PORING_CARD) {
    return makeSvg(size, '0 0 24 24',
      '<rect x="5" y="3" width="14" height="18" rx="2" fill="#ffe17d" stroke="#8a6200" stroke-width="1.8"/><circle cx="12" cy="11" r="3.5" fill="#ff9cc2" stroke="#8a3254" stroke-width="1.4"/>');
  }
  if (itemId === ITEM_ID.JELLOPY || itemId === ITEM_ID.STAR_SHARD) {
    return makeSvg(size, '0 0 24 24',
      '<path d="M12 4l6 6-2 9H8l-2-9z" fill="#7be0ff" stroke="#1f5e7a" stroke-width="1.8" stroke-linejoin="round"/>');
  }
  if (itemId >= ITEM_ID.NOVICE_KNIFE && itemId <= ITEM_ID.HUNTER_BOW) {
    return makeSvg(size, '0 0 24 24',
      '<path d="M5 19L19 5M14 5h5v5" stroke="#c7d8ff" stroke-width="2.2" stroke-linecap="round"/><path d="M5 15l4 4" stroke="#e8be55" stroke-width="2.2" stroke-linecap="round"/>');
  }
  if (itemId >= ITEM_ID.COTTON_SHIRT && itemId <= ITEM_ID.ASTRAL_COAT) {
    return makeSvg(size, '0 0 24 24',
      '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" fill="rgba(121,184,255,0.28)" stroke="#79b8ff" stroke-width="1.9" stroke-linejoin="round"/>');
  }
  if (itemId >= ITEM_ID.RUNE_CIRCLET && itemId <= ITEM_ID.VOID_HELM) {
    return makeSvg(size, '0 0 24 24',
      '<path d="M4 16l2-8 6 4 6-4 2 8z" fill="rgba(197,112,255,0.3)" stroke="#c570ff" stroke-width="1.9" stroke-linejoin="round"/>');
  }
  if (itemId >= ITEM_ID.STAR_RING) {
    return makeSvg(size, '0 0 24 24',
      '<circle cx="12" cy="13" r="6" stroke="#e8be55" stroke-width="2.2"/><path d="M12 4l2 3-2 2-2-2z" fill="#7be0ff"/>');
  }
  return makeSvg(size, '0 0 24 24', '<circle cx="12" cy="12" r="7" stroke="#9aa7bd" stroke-width="2"/>');
}
