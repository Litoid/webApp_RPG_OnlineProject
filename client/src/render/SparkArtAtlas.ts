// made by alienGraphs | client/src/render/SparkArtAtlas.ts
import { EMOTE_ID, ITEM_ID } from '@rpg/shared';

export type PortraitMood = 'normal' | 'combat' | 'hit' | 'hurt' | 'dead' | 'levelup';

function mkCanvas(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

// ===== PORTRAIT GENERATOR =====
function paintPortrait(mood: PortraitMood): string {
  const c = mkCanvas(96);
  const ctx = c.getContext('2d');
  if (!ctx) {
    return '';
  }
  const bg = ctx.createRadialGradient(48, 42, 8, 48, 48, 60);
  bg.addColorStop(0, mood === 'levelup' ? '#6348b8' : mood === 'hurt' || mood === 'hit' ? '#5c1f36' : '#31235c');
  bg.addColorStop(1, '#090b18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 96, 96);

  // Stars
  ctx.fillStyle = 'rgba(220, 238, 255, 0.8)';
  ctx.fillRect(14, 16, 2, 2);
  ctx.fillRect(78, 22, 2, 2);
  ctx.fillRect(24, 68, 2, 2);
  ctx.fillRect(82, 54, 1.5, 1.5);

  if (mood === 'dead') {
    ctx.filter = 'grayscale(1) brightness(0.75)';
  }

  // Long wavy red-orange hair back
  ctx.fillStyle = '#c43e22';
  ctx.beginPath();
  ctx.ellipse(48, 46, 30, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e86130';
  ctx.beginPath();
  ctx.ellipse(48, 38, 26, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  // Indigo high-collar magician coat
  ctx.fillStyle = '#2e2a6b';
  ctx.beginPath();
  ctx.moveTo(16, 96);
  ctx.lineTo(28, 64);
  ctx.lineTo(68, 64);
  ctx.lineTo(80, 96);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5ee8ff';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(30, 66);
  ctx.lineTo(48, 82);
  ctx.lineTo(66, 66);
  ctx.stroke();

  // Face
  ctx.fillStyle = '#ffe0c4';
  ctx.beginPath();
  ctx.ellipse(48, 46, 17, 19, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair bangs
  ctx.fillStyle = '#ff7b3b';
  ctx.beginPath();
  ctx.moveTo(24, 38);
  ctx.quadraticCurveTo(48, 12, 72, 38);
  ctx.lineTo(64, 44);
  ctx.lineTo(54, 34);
  ctx.lineTo(44, 44);
  ctx.lineTo(34, 34);
  ctx.closePath();
  ctx.fill();

  // Violet eyes
  const eyeY = 48;
  if (mood === 'dead') {
    ctx.strokeStyle = '#31235c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(38, eyeY - 2); ctx.lineTo(44, eyeY + 2);
    ctx.moveTo(44, eyeY - 2); ctx.lineTo(38, eyeY + 2);
    ctx.moveTo(52, eyeY - 2); ctx.lineTo(58, eyeY + 2);
    ctx.moveTo(58, eyeY - 2); ctx.lineTo(52, eyeY + 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#5e34a6';
    ctx.beginPath();
    ctx.ellipse(40, eyeY, 4, mood === 'combat' ? 4.5 : 5, 0, 0, Math.PI * 2);
    ctx.ellipse(56, eyeY, 4, mood === 'combat' ? 4.5 : 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c89bff';
    ctx.fillRect(39, eyeY - 2, 2, 2);
    ctx.fillRect(55, eyeY - 2, 2, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(38, eyeY - 3, 1.5, 1.5);
    ctx.fillRect(54, eyeY - 3, 1.5, 1.5);
  }

  // Mouth
  ctx.strokeStyle = '#b85c5c';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  if (mood === 'hit' || mood === 'hurt') {
    ctx.arc(48, 59, 3.2, 0, Math.PI * 2);
  } else if (mood === 'levelup') {
    ctx.arc(48, 55, 5, 0.15, Math.PI - 0.15);
  } else {
    ctx.moveTo(44, 57);
    ctx.quadraticCurveTo(48, 59, 52, 57);
  }
  ctx.stroke();

  if (mood === 'levelup') {
    ctx.strokeStyle = '#ffdf66';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 92, 92);
  }
  return c.toDataURL('image/png');
}

// ===== SPELL ICON GENERATOR (1..12) =====
function paintSpellIconUrl(spellId: number): string {
  const c = mkCanvas(48);
  const ctx = c.getContext('2d');
  if (!ctx) {
    return '';
  }
  const palettes: readonly [string, string, string][] = [
    ['#ff6a26', '#ffd266', '#5e1a0c'], // 1 Fireball
    ['#54d0ff', '#d8f8ff', '#103558'], // 2 Ice Armor
    ['#ff5020', '#ffbe4a', '#4a120c'], // 3 Meteora
    ['#ff7a2e', '#ffe07a', '#591c08'], // 4 Firewall
    ['#48c4ff', '#d6f7ff', '#102e54'], // 5 Ice Shards
    ['#6ae0ff', '#ffffff', '#123861'], // 6 Blizzard
    ['#ffd84a', '#fffbe0', '#4a3208'], // 7 Lightning Ray
    ['#ffc438', '#9cf2ff', '#282652'], // 8 Thunderstorm
    ['#ffe05c', '#ffffff', '#4a3b0c'], // 9 Sparklings
    ['#a64fff', '#e6b8ff', '#240b4a'], // 10 Gravity Orb
    ['#8f42ff', '#6cf2ff', '#180a3d'], // 11 Void Comet
    ['#c048ff', '#72f8ff', '#220838'], // 12 Quantum Void
  ];
  const pal = palettes[Math.max(0, Math.min(11, spellId - 1))]!;
  const grad = ctx.createRadialGradient(24, 24, 4, 24, 24, 24);
  grad.addColorStop(0, pal[1]);
  grad.addColorStop(0.55, pal[0]);
  grad.addColorStop(1, pal[2]);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(24, 24, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(24, 24, 20, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  if (spellId <= 4 && spellId !== 2) {
    ctx.beginPath();
    ctx.arc(24, 26, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal[0];
    ctx.beginPath();
    ctx.moveTo(16, 26); ctx.lineTo(24, 10); ctx.lineTo(32, 26); ctx.closePath(); ctx.fill();
  } else if (spellId === 2 || spellId === 5 || spellId === 6) {
    ctx.beginPath();
    ctx.moveTo(24, 10); ctx.lineTo(33, 24); ctx.lineTo(24, 38); ctx.lineTo(15, 24);
    ctx.closePath(); ctx.fill();
  } else if (spellId <= 9) {
    ctx.beginPath();
    ctx.moveTo(27, 9); ctx.lineTo(17, 25); ctx.lineTo(24, 25);
    ctx.lineTo(20, 39); ctx.lineTo(32, 22); ctx.lineTo(25, 22);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(24, 24, 13, 6, -0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#18082e';
    ctx.beginPath();
    ctx.arc(24, 24, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  return c.toDataURL('image/png');
}

// ===== ITEM ICON GENERATOR (1..16) =====
function paintItemIconUrl(itemId: number): string {
  const c = mkCanvas(40);
  const ctx = c.getContext('2d');
  if (!ctx) {
    return '';
  }
  ctx.fillStyle = '#14192a';
  ctx.fillRect(0, 0, 40, 40);
  ctx.strokeStyle = '#334060';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(1, 1, 38, 38);

  if (itemId === ITEM_ID.RED_POTION) {
    ctx.fillStyle = '#e83e54';
    ctx.beginPath(); ctx.arc(20, 24, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd2dc'; ctx.fillRect(16, 10, 8, 6);
  } else if (itemId === ITEM_ID.MANA_CELL) {
    ctx.fillStyle = '#3898ff';
    ctx.beginPath(); ctx.arc(20, 24, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b8e8ff'; ctx.fillRect(16, 10, 8, 6);
  } else if (itemId === ITEM_ID.GOLDEN_PORING_CARD) {
    ctx.fillStyle = '#ffcf48'; ctx.fillRect(10, 6, 20, 28);
    ctx.fillStyle = '#ff7ea8'; ctx.beginPath(); ctx.arc(20, 19, 6, 0, Math.PI * 2); ctx.fill();
  } else if (itemId === ITEM_ID.STAR_SHARD) {
    ctx.fillStyle = '#68f0ff';
    ctx.beginPath(); ctx.moveTo(20, 6); ctx.lineTo(30, 20); ctx.lineTo(20, 34); ctx.lineTo(10, 20); ctx.closePath(); ctx.fill();
  } else if (itemId === ITEM_ID.NOVICE_KNIFE) {
    ctx.strokeStyle = '#dce8f8'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(12, 28); ctx.lineTo(28, 10); ctx.stroke();
    ctx.strokeStyle = '#c89b48'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(10, 23); ctx.lineTo(18, 31); ctx.stroke();
  } else if (itemId === ITEM_ID.APPRENTICE_STAFF || itemId === ITEM_ID.STARWOOD_STAFF) {
    ctx.strokeStyle = '#9c6c42'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(12, 32); ctx.lineTo(26, 12); ctx.stroke();
    ctx.fillStyle = itemId === ITEM_ID.STARWOOD_STAFF ? '#6cf8ff' : '#96a8ff';
    ctx.beginPath(); ctx.arc(27, 11, 5.5, 0, Math.PI * 2); ctx.fill();
  } else if (itemId === ITEM_ID.HUNTER_BOW) {
    ctx.strokeStyle = '#b88248'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(16, 20, 12, -1.1, 1.1); ctx.stroke();
    ctx.strokeStyle = '#dce8f8'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(21, 9); ctx.lineTo(21, 31); ctx.stroke();
  } else if (itemId === ITEM_ID.COTTON_SHIRT || itemId === ITEM_ID.ASTRAL_COAT) {
    ctx.fillStyle = itemId === ITEM_ID.ASTRAL_COAT ? '#36327a' : '#b8c4d8';
    ctx.fillRect(11, 12, 18, 20);
    ctx.fillStyle = '#5ee8ff'; ctx.fillRect(18, 12, 4, 20);
  } else if (itemId === ITEM_ID.COMET_HAT) {
    ctx.fillStyle = '#312b70';
    ctx.beginPath(); ctx.moveTo(8, 28); ctx.lineTo(20, 7); ctx.lineTo(32, 28); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffdc5e'; ctx.beginPath(); ctx.arc(20, 20, 3, 0, Math.PI * 2); ctx.fill();
  } else if (itemId === ITEM_ID.VOID_HELM) {
    ctx.fillStyle = '#241e3c'; ctx.beginPath(); ctx.arc(20, 22, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5ee8ff'; ctx.fillRect(12, 19, 16, 4);
  } else if (itemId === ITEM_ID.RUNE_CIRCLET) {
    ctx.strokeStyle = '#f0c850'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(20, 22, 11, 5, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#5ee8ff'; ctx.fillRect(18, 15, 4, 5);
  } else if (itemId === ITEM_ID.STAR_RING || itemId === ITEM_ID.NOVA_LOOP) {
    ctx.strokeStyle = itemId === ITEM_ID.NOVA_LOOP ? '#c872ff' : '#ffd254';
    ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(20, 22, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#6cf8ff'; ctx.fillRect(18, 11, 4, 4);
  } else {
    ctx.fillStyle = '#8ef0ff';
    ctx.beginPath(); ctx.arc(20, 22, 9, 0, Math.PI * 2); ctx.fill();
  }
  return c.toDataURL('image/png');
}

// ===== EMOTE CANVAS GENERATOR (1..6) =====
function paintEmoteCanvas(emoteId: number): HTMLCanvasElement {
  const c = mkCanvas(28);
  const ctx = c.getContext('2d');
  if (!ctx) {
    return c;
  }
  ctx.fillStyle = 'rgba(18, 22, 38, 0.92)';
  ctx.beginPath(); ctx.arc(14, 14, 12, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7adfff'; ctx.lineWidth = 1.6; ctx.stroke();

  if (emoteId === EMOTE_ID.HEART) {
    ctx.fillStyle = '#ff5e8c';
    ctx.beginPath(); ctx.arc(11, 12, 4, 0, Math.PI * 2); ctx.arc(17, 12, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(7.5, 13.5); ctx.lineTo(14, 21); ctx.lineTo(20.5, 13.5); ctx.fill();
  } else if (emoteId === EMOTE_ID.SWEAT) {
    ctx.fillStyle = '#6ed8ff';
    ctx.beginPath(); ctx.moveTo(14, 6); ctx.quadraticCurveTo(21, 17, 14, 22); ctx.quadraticCurveTo(7, 17, 14, 6); ctx.fill();
  } else if (emoteId === EMOTE_ID.EXCLAMATION) {
    ctx.fillStyle = '#ff625c';
    ctx.fillRect(12, 6, 4, 10); ctx.fillRect(12, 18, 4, 4);
  } else if (emoteId === EMOTE_ID.STAR) {
    ctx.fillStyle = '#ffdf5e';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = (i & 1) === 0 ? 8 : 3.5;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const x = 14 + Math.cos(a) * r;
      const y = 14 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
  } else if (emoteId === EMOTE_ID.GG) {
    ctx.fillStyle = '#7dffb2';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GG', 14, 18);
  } else {
    ctx.fillStyle = '#ffe09c';
    ctx.beginPath(); ctx.arc(14, 14, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.fillRect(11, 12, 2, 2); ctx.fillRect(15, 12, 2, 2);
  }
  return c;
}

export class SparkArtAtlas {
  private readonly portraits = new Map<PortraitMood, string>();
  private readonly spellIcons = new Map<number, string>();
  private readonly itemIcons = new Map<number, string>();
  private readonly emotes = new Map<number, HTMLCanvasElement>();

  getPortraitUrl(mood: PortraitMood = 'normal'): string {
    let url = this.portraits.get(mood);
    if (!url) {
      url = paintPortrait(mood);
      this.portraits.set(mood, url);
    }
    return url;
  }

  getSpellIconUrl(spellId: number): string {
    const id = Math.max(1, Math.min(12, spellId | 0));
    let url = this.spellIcons.get(id);
    if (!url) {
      url = paintSpellIconUrl(id);
      this.spellIcons.set(id, url);
    }
    return url;
  }

  getItemIconUrl(itemId: number): string {
    const id = Math.max(1, Math.min(16, itemId | 0));
    let url = this.itemIcons.get(id);
    if (!url) {
      url = paintItemIconUrl(id);
      this.itemIcons.set(id, url);
    }
    return url;
  }

  getEmoteCanvas(emoteId: number): HTMLCanvasElement {
    const id = Math.max(1, Math.min(6, emoteId | 0));
    let canvas = this.emotes.get(id);
    if (!canvas) {
      canvas = paintEmoteCanvas(id);
      this.emotes.set(id, canvas);
    }
    return canvas;
  }
}
