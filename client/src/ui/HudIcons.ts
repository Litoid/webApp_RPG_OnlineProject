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

export function createBagIcon(size = 20): SVGSVGElement {
  return makeSvg(
    size,
    '0 0 24 24',
    '<path d="M8 7V6a4 4 0 0 1 8 0v1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="4" y="7" width="16" height="13" rx="3" fill="rgba(74,102,156,0.16)" stroke="currentColor" stroke-width="2"/><path d="M4 12h16" stroke="currentColor" stroke-width="1.8"/><rect x="10" y="10.5" width="4" height="3" rx="0.8" fill="currentColor"/>',
  );
}

export function createLogIcon(size = 20): SVGSVGElement {
  return makeSvg(
    size,
    '0 0 24 24',
    '<rect x="3" y="4" width="18" height="16" rx="2.5" fill="rgba(74,102,156,0.16)" stroke="currentColor" stroke-width="2"/><path d="M7 9l3 3-3 3M12 15h5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  );
}

export function createAudioOnIcon(size = 20): SVGSVGElement {
  return makeSvg(
    size,
    '0 0 24 24',
    '<path d="M4 9h4l5-4v14l-5-4H4z" fill="rgba(74,102,156,0.2)" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  );
}

export function createAudioMutedIcon(size = 20): SVGSVGElement {
  return makeSvg(
    size,
    '0 0 24 24',
    '<path d="M4 9h4l5-4v14l-5-4H4z" fill="rgba(166,52,66,0.18)" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="#a63442" stroke-width="2.2" stroke-linecap="round"/>',
  );
}

export function createMoonIcon(size = 14): SVGSVGElement {
  return makeSvg(
    size,
    '0 0 24 24',
    '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z" fill="#e5c158" stroke="#7d5700" stroke-width="1.8" stroke-linejoin="round"/>',
  );
}

export function createSkullIcon(size = 28): SVGSVGElement {
  return makeSvg(
    size,
    '0 0 24 24',
    '<path d="M12 3a7 7 0 0 0-7 7c0 2.6 1.4 4.8 3.5 6v2.5a1.5 1.5 0 0 0 1.5 1.5h4a1.5 1.5 0 0 0 1.5-1.5V16c2.1-1.2 3.5-3.4 3.5-6a7 7 0 0 0-7-7z" fill="#eef2fa" stroke="#2b3a55" stroke-width="1.8"/><circle cx="9.2" cy="10.5" r="1.6" fill="#8f2230"/><circle cx="14.8" cy="10.5" r="1.6" fill="#8f2230"/><path d="M10.5 15.5v2M13.5 15.5v2" stroke="#2b3a55" stroke-width="1.6" stroke-linecap="round"/>',
  );
}

export function createFallbackItemIcon(itemId: number, size = 26): SVGSVGElement {
  if (itemId === ITEM_ID.JELLOPY) {
    return makeSvg(
      size,
      '0 0 24 24',
      '<path d="M12 4l6 6-2 9H8l-2-9z" fill="#7be0ff" stroke="#1f5e7a" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 9l2-2" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>',
    );
  }
  if (itemId === ITEM_ID.RED_POTION) {
    return makeSvg(
      size,
      '0 0 24 24',
      '<path d="M10 3h4v4l4.5 7.5A4.5 4.5 0 0 1 14.6 21H9.4a4.5 4.5 0 0 1-3.9-6.5L10 7z" fill="#ff5a6e" stroke="#7d1c28" stroke-width="1.8" stroke-linejoin="round"/><rect x="9" y="2.5" width="6" height="2" rx="1" fill="#c79e65" stroke="#5c4221" stroke-width="1.2"/>',
    );
  }
  if (itemId === ITEM_ID.GOLDEN_PORING_CARD) {
    return makeSvg(
      size,
      '0 0 24 24',
      '<rect x="5" y="3" width="14" height="18" rx="2" fill="#ffe17d" stroke="#8a6200" stroke-width="1.8"/><circle cx="12" cy="11" r="3.5" fill="#ff9cc2" stroke="#8a3254" stroke-width="1.4"/><path d="M8 17h8" stroke="#8a6200" stroke-width="1.6" stroke-linecap="round"/>',
    );
  }
  return makeSvg(size, '0 0 24 24', '');
}
