// made by alienGraphs | client/src/render/BillboardSprites.ts
import {
  CHAR_CLASS, ENTITY_ANIM_STATE, ENTITY_FLAG_BITS, ENTITY_KIND,
  ITEM_ID, MONSTER_ARCHETYPE, MONSTER_VARIANT, NPC_KIND,
  getItemDef, getMonsterVariantScale, unpackPlayerAppearance,
} from '@rpg/shared';
import type { ClientEntity } from '../net/WorldStateStore.js';
import type { AssetManifest } from './AssetManifest.js';
import { drawHairstyleOverlay } from './HairstyleOverlay.js';
import { IsoProjection, type ScreenPoint } from './IsoProjection.js';
import { drawMonsterEntity } from './MonsterRenderer.js';
import {
  getSelfWorldPos, getStoreEquipWeaponId, isChestOpened, type RenderStoreView,
} from './RenderStoreView.js';
import { drawRoEmoteBubble } from './RoEmoteRenderer.js';
import { dir8ToWorldVector, resolveScreenDirSprite, type BaseDir5 } from './SpriteDirections.js';
import { drawPlayerWithPose } from './SpritePoseRenderer.js';

interface DrawEntry { ent: ClientEntity; sx: number; sy: number; depth: number; }

// ===== RARITY COLORS =====
function getDropRarityColor(itemId: number): string {
  if (itemId === ITEM_ID.GOLDEN_PORING_CARD || itemId === ITEM_ID.STARWOOD_STAFF || itemId === ITEM_ID.NOVA_LOOP) return '#ffcc40';
  if (itemId === ITEM_ID.VOID_HELM || itemId === ITEM_ID.ASTRAL_COAT) return '#cc73ff';
  return itemId >= ITEM_ID.NOVICE_KNIFE ? '#6699ff' : '#ebebf2';
}

// ===== BILLBOARD SPRITE RENDERER =====
export class BillboardSprites {
  private readonly assets: AssetManifest;
  private readonly scratchPoint: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly scratchPt2: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly drawPool: DrawEntry[] = [];
  private readonly activeList: DrawEntry[] = [];
  private readonly partyIdSet = new Set<number>();
  private readonly deadStartMs = new Map<number, number>();
  private readonly fallbackSelf: ClientEntity = {
    entityId: 0, kind: ENTITY_KIND.PLAYER, archetypeOrItemId: 0,
    prevTx: 0, prevTy: 0, tx: 0, ty: 0, renderX: 0, renderY: 0,
    hpOrQty: 100, maxHpOrLockTicks: 100, facingAndFlags: 4, animState: ENTITY_ANIM_STATE.IDLE,
    hitFlashUntilMs: 0, active: true,
  };

  constructor(assets: AssetManifest) {
    this.assets = assets;
    for (let i = 0; i < 600; i++) {
      this.drawPool.push({ ent: this.fallbackSelf, sx: 0, sy: 0, depth: 0 });
    }
  }

  render(ctx: CanvasRenderingContext2D, proj: IsoProjection, store: RenderStoreView, nowMs: number): void {
    const scale = proj.getTileScale();
    const selfPos = getSelfWorldPos(store);
    const cosYaw = Math.cos(proj.yawRad);
    const sinYaw = Math.sin(proj.yawRad);

    this.partyIdSet.clear();
    if (store.partyMembers) {
      for (let i = 0; i < store.partyMembers.length; i++) {
        const m = store.partyMembers[i];
        if (m) this.partyIdSet.add(m.entityId);
      }
    }

    if (store.dashTrail && store.dashTrail.length > 0) {
      this.drawDashTrail(ctx, proj, store, scale, nowMs);
    }

    let count = 0;
    let sawSelf = false;
    const entities = store.entities;
    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!ent || !ent.active) continue;
      if (ent.entityId === store.selfId && store.selfId > 0) sawSelf = true;
      const pt = proj.worldToScreen(ent.renderX, ent.renderY, 0, this.scratchPoint);
      if (pt.x < -140 || pt.x > proj.viewportW + 140 || pt.y < -170 || pt.y > proj.viewportH + 140) continue;
      const slot = this.drawPool[count];
      if (!slot) break;
      slot.ent = ent; slot.sx = pt.x; slot.sy = pt.y; slot.depth = pt.depth;
      count += 1;
    }

    if (store.selfId > 0 && !sawSelf && count < this.drawPool.length) {
      const fb = this.fallbackSelf;
      fb.entityId = store.selfId; fb.renderX = store.selfTx; fb.renderY = store.selfTy;
      fb.tx = store.selfTx; fb.ty = store.selfTy;
      fb.hpOrQty = typeof store.selfHp === 'number' ? store.selfHp : 100;
      fb.maxHpOrLockTicks = typeof store.selfMaxHp === 'number' ? store.selfMaxHp : 100;
      fb.animState = store.playerDead ? ENTITY_ANIM_STATE.DEAD : ENTITY_ANIM_STATE.IDLE;
      const pt = proj.worldToScreen(fb.renderX, fb.renderY, 0, this.scratchPoint);
      const slot = this.drawPool[count]!;
      slot.ent = fb; slot.sx = pt.x; slot.sy = pt.y; slot.depth = pt.depth;
      count += 1;
    }

    this.activeList.length = count;
    for (let i = 0; i < count; i++) this.activeList[i] = this.drawPool[i]!;
    this.activeList.sort((a, b) => a.depth - b.depth);

    const prevSmooth = ctx.imageSmoothingEnabled;
    const prevQuality = ctx.imageSmoothingQuality;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    for (let i = 0; i < count; i++) {
      const item = this.activeList[i];
      if (item) this.drawEntity(ctx, item.ent, item.sx, item.sy, scale, store, selfPos, cosYaw, sinYaw, nowMs);
    }
    ctx.imageSmoothingEnabled = prevSmooth; ctx.imageSmoothingQuality = prevQuality;
  }

  // ===== DIRECTIONAL SHIFT DASH AFTERIMAGES & WARP RING =====
  private drawDashTrail(ctx: CanvasRenderingContext2D, proj: IsoProjection, store: RenderStoreView, scale: number, nowMs: number): void {
    const trail = store.dashTrail;
    if (!trail || trail.length === 0) return;
    const newest = trail[trail.length - 1]!;
    const oldest = trail[0]!;
    const dx = newest.wx - oldest.wx;
    const dy = newest.wy - oldest.wy;
    const cosYaw = Math.cos(proj.yawRad);
    const sinYaw = Math.sin(proj.yawRad);
    const dir = resolveScreenDirSprite(dx, dy, cosYaw, sinYaw);
    const sz = scale * 1.46;
    const sprite = this.assets.getPlayerAppearanceFrame(
      store.charClass ?? CHAR_CLASS.MAGI_FIGHTER, store.hairStyle ?? 0, store.hairColor ?? 0,
      store.outfitPalette ?? 0, dir.baseDir5, ENTITY_ANIM_STATE.DASH, 0, store.gender ?? 0,
    );

    // 4 fading holographic cyan-violet afterimage silhouettes along travel vector
    const ghostCount = 4;
    const dur = newest.durationMs ?? 320;
    const age = nowMs - newest.startedAtMs;
    if (age >= 0 && age <= dur) {
      const fade = 1 - age / dur;
      const startPt = proj.worldToScreen(oldest.wx, oldest.wy, 0, this.scratchPoint);
      const endPt = proj.worldToScreen(newest.wx, newest.wy, 0, this.scratchPt2);

      // Expanding warp-streak ring at origin
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(98, 240, 255, ${0.7 * fade})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(startPt.x, startPt.y, scale * (0.35 + (1 - fade) * 0.9), scale * (0.2 + (1 - fade) * 0.48), 0, 0, Math.PI * 2);
      ctx.stroke();

      // Streak plasma line
      ctx.strokeStyle = `rgba(176, 108, 255, ${0.5 * fade})`;
      ctx.lineWidth = Math.max(2, scale * 0.14 * fade);
      ctx.beginPath();
      ctx.moveTo(startPt.x, startPt.y - scale * 0.55);
      ctx.lineTo(endPt.x, endPt.y - scale * 0.55);
      ctx.stroke();
      ctx.restore();

      for (let g = 0; g < ghostCount; g++) {
        const frac = g / ghostCount;
        const gx = oldest.wx + dx * frac;
        const gy = oldest.wy + dy * frac;
        const sp = proj.worldToScreen(gx, gy, 0, this.scratchPoint);
        ctx.save();
        ctx.globalAlpha = fade * (0.14 + frac * 0.28);
        ctx.filter = g % 2 === 0 ? 'brightness(1.5) hue-rotate(165deg)' : 'brightness(1.4) hue-rotate(225deg)';
        this.drawMirroredSprite(ctx, sprite, sp.x, sp.y - sz + 8, sz, sz, Boolean(newest.mirrorX ?? dir.mirrorX));
        ctx.restore();
      }
    }
  }

  private drawGroundShadow(ctx: CanvasRenderingContext2D, sx: number, sy: number, rx: number, ry: number, alpha: number): void {
    const grad = ctx.createRadialGradient(sx, sy + 2, 1, sx, sy + 2, rx);
    grad.addColorStop(0, `rgba(6, 9, 18, ${alpha})`); grad.addColorStop(1, 'rgba(6, 9, 18, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  }

  private drawRing(ctx: CanvasRenderingContext2D, sx: number, sy: number, rx: number, ry: number, stroke: string, width: number): void {
    ctx.save(); ctx.strokeStyle = stroke; ctx.lineWidth = width;
    ctx.beginPath(); ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }

  private drawAutoAttackReticle(ctx: CanvasRenderingContext2D, sx: number, sy: number, scale: number, nowMs: number): void {
    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.015);
    const rx = scale * (0.56 + pulse * 0.08);
    const ry = scale * (0.3 + pulse * 0.04);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 206, 82, ${0.7 + pulse * 0.3})`; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ff4868';
    ctx.beginPath();
    ctx.moveTo(sx - rx - 5, sy + 2); ctx.lineTo(sx - rx + 6, sy + 2);
    ctx.moveTo(sx + rx - 6, sy + 2); ctx.lineTo(sx + rx + 5, sy + 2);
    ctx.moveTo(sx, sy + 2 - ry - 4); ctx.lineTo(sx, sy + 2 - ry + 5);
    ctx.moveTo(sx, sy + 2 + ry - 5); ctx.lineTo(sx, sy + 2 + ry + 4);
    ctx.stroke(); ctx.restore();
  }

  private drawMirroredSprite(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement | HTMLImageElement, cx: number, drawY: number, w: number, h: number, mirrorX: boolean): void {
    const rw = Math.round(w); const rh = Math.round(h); const rx = Math.round(cx); const ry = Math.round(drawY);
    if (!mirrorX) { ctx.drawImage(sprite, Math.round(rx - rw * 0.5), ry, rw, rh); return; }
    ctx.save(); ctx.translate(rx, ry); ctx.scale(-1, 1);
    ctx.drawImage(sprite, Math.round(-rw * 0.5), 0, rw, rh); ctx.restore();
  }

  // ===== ENTITY DISPATCH =====
  private drawEntity(
    ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number,
    store: RenderStoreView, selfPos: { x: number; y: number }, cosYaw: number, sinYaw: number, nowMs: number,
  ): void {
    const isSelf = ent.entityId === store.selfId;
    const isTarget = ent.entityId === store.selectedTargetId;
    const isAutoTarget = Boolean(store.autoAttackTargetId && ent.entityId === store.autoAttackTargetId);
    const isDuelOpp = Boolean(store.duelOpponentId && ent.entityId === store.duelOpponentId);

    const [wxDir, wyDir] = dir8ToWorldVector(ent.facingAndFlags & ENTITY_FLAG_BITS.DIR_MASK);
    const { baseDir5, mirrorX } = resolveScreenDirSprite(wxDir, wyDir, cosYaw, sinYaw);
    const isDead = ent.animState === ENTITY_ANIM_STATE.DEAD ||
      (ent.hpOrQty <= 0 && ent.kind !== ENTITY_KIND.GROUND_DROP &&
        ent.kind !== ENTITY_KIND.NPC && ent.kind !== ENTITY_KIND.PORTAL && ent.kind !== ENTITY_KIND.CHEST);
    const wakeGrace = !isDead && ((ent.facingAndFlags & ENTITY_FLAG_BITS.WAKE_GRACE) !== 0 ||
      (isSelf && store.lastServerTick < store.graceUntilTick));

    if (isDuelOpp && !isDead) {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.016);
      this.drawRing(ctx, sx, sy + 2, scale * (0.62 + pulse * 0.06), scale * (0.34 + pulse * 0.03), `rgba(255, 42, 62, ${0.75 + pulse * 0.25})`, 3.0);
    }
    if (isAutoTarget && !isDead) this.drawAutoAttackReticle(ctx, sx, sy, scale, nowMs);
    else if (isTarget && !isDead) {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.012);
      const col = ent.kind === ENTITY_KIND.MONSTER ? `rgba(255, 78, 114, ${0.65 + pulse * 0.35})` : `rgba(94, 232, 255, ${0.65 + pulse * 0.35})`;
      this.drawRing(ctx, sx, sy + 2, scale * (0.48 + pulse * 0.05), scale * (0.26 + pulse * 0.03), col, 2.2);
    }
    if (wakeGrace) {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.01);
      this.drawRing(ctx, sx, sy + 1, scale * 0.54, scale * 0.3, `rgba(255, 224, 102, ${0.45 + pulse * 0.45})`, 2.2);
    }

    const isFlashing = ent.hitFlashUntilMs > nowMs && !isDead;
    const recoilX = isFlashing ? Math.sin(nowMs * 0.09) * 3.4 : 0;

    if (ent.kind === ENTITY_KIND.PLAYER) {
      this.drawPlayer(ctx, ent, sx, sy, scale, store, baseDir5, mirrorX, isSelf, isDead, isFlashing, nowMs);
    } else if (ent.kind === ENTITY_KIND.MONSTER) {
      this.drawMonster(ctx, ent, sx, sy, scale, baseDir5, mirrorX, isDead, isFlashing, isTarget, recoilX, nowMs);
    } else if (ent.kind === ENTITY_KIND.NPC) {
      this.drawNpc(ctx, ent, sx, sy, scale, nowMs);
    } else if (ent.kind === ENTITY_KIND.PORTAL) {
      this.drawPortal(ctx, ent, sx, sy, scale, nowMs);
    } else if (ent.kind === ENTITY_KIND.CHEST) {
      this.drawChest(ctx, sx, sy, scale, isChestOpened(store, ent.archetypeOrItemId || ent.entityId), Math.hypot(ent.renderX - selfPos.x, ent.renderY - selfPos.y) <= 2.6);
    } else if (ent.kind === ENTITY_KIND.GROUND_DROP) {
      this.drawGroundDrop(ctx, ent, sx, sy, scale, nowMs);
    }
  }

  // ===== PLAYER RENDER =====
  private drawPlayer(
    ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number,
    store: RenderStoreView, baseDir5: BaseDir5, mirrorX: boolean,
    isSelf: boolean, isDead: boolean, isFlashing: boolean, nowMs: number,
  ): void {
    const isParty = !isSelf && this.partyIdSet.has(ent.entityId);
    if (isParty && !isDead) this.drawRing(ctx, sx, sy + 2, scale * 0.44, scale * 0.22, 'rgba(84, 232, 255, 0.72)', 2);
    this.drawGroundShadow(ctx, sx, sy, scale * 0.46, scale * 0.22, isDead ? 0.25 : 0.48);

    const packed = ent.archetypeOrItemId | 0;
    const useSelf = packed === 0 && isSelf && Boolean(store.charClass);
    const app = unpackPlayerAppearance(packed);
    const classId = useSelf ? store.charClass! : (app.classId || CHAR_CLASS.MAGI_FIGHTER);
    const gender = useSelf ? (store.gender ?? 0) : app.gender;
    const hairStyle = useSelf ? (store.hairStyle ?? 0) : app.hairStyle;
    const hairColor = useSelf ? (store.hairColor ?? 0) : app.hairColor;
    const outfitPalette = useSelf ? (store.outfitPalette ?? 0) : app.outfitPalette;

    const visualState = isDead ? ENTITY_ANIM_STATE.DEAD : isFlashing ? ENTITY_ANIM_STATE.HIT : ent.animState;
    const frame = ent.animState === ENTITY_ANIM_STATE.WALK && !isDead ? Math.floor(nowMs / 130) & 3 : 0;
    const sprite = this.assets.getPlayerAppearanceFrame(classId, hairStyle, hairColor, outfitPalette, baseDir5, visualState, frame, gender);

    const h = scale * 1.48;
    const weaponId = isSelf ? getStoreEquipWeaponId(store) : 0;
    const { drawX, drawY } = drawPlayerWithPose(ctx, sprite, sx, sy, h, h, visualState, mirrorX, nowMs, weaponId);

    if (!isDead) {
      drawHairstyleOverlay(ctx, drawX, drawY + h * 0.06, h * 0.96, hairStyle, hairColor, mirrorX, nowMs);
    }
    if (!isDead && (isSelf || ent.hpOrQty < ent.maxHpOrLockTicks)) {
      this.drawHpBar(ctx, sx, sy + 10, scale * 0.96, ent.hpOrQty, ent.maxHpOrLockTicks, isParty ? '#5ee8ff' : '#3ed660');
    }

    const bubble = store.socialBubbles?.get(ent.entityId);
    if (!bubble) return;
    let topY = sy - h - 2;
    if (bubble.name) {
      this.drawPillLabel(ctx, sx, topY, bubble.name, isParty ? '#9ff6ff' : '#dce8ff', 'rgba(10, 14, 28, 0.78)');
      topY -= 16;
    }
    if (bubble.text && (!bubble.textUntilMs || bubble.textUntilMs > nowMs)) {
      const alpha = bubble.textUntilMs ? Math.min(1, (bubble.textUntilMs - nowMs) / 700) : 1;
      ctx.save(); ctx.globalAlpha = alpha;
      this.drawPillLabel(ctx, sx, topY, bubble.text, '#101424', 'rgba(242, 248, 255, 0.94)');
      ctx.restore(); topY -= 20;
    }
    if (bubble.emoteId && (!bubble.emoteUntilMs || bubble.emoteUntilMs > nowMs)) {
      drawRoEmoteBubble(ctx, sx, topY, bubble.emoteId, nowMs);
    }
  }

  // ===== 5-ANIMATION MONSTER, VARIANT & BOSS RENDER =====
  private drawMonster(
    ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number,
    baseDir5: BaseDir5, mirrorX: boolean, isDead: boolean, isFlashing: boolean,
    isTarget: boolean, recoilX: number, nowMs: number,
  ): void {
    drawMonsterEntity(
      ctx,
      this.assets,
      this.deadStartMs,
      {
        drawGroundShadow: (c, x, y, rx, ry, a) => this.drawGroundShadow(c, x, y, rx, ry, a),
        drawRing: (c, x, y, rx, ry, s, w) => this.drawRing(c, x, y, rx, ry, s, w),
        drawMirroredSprite: (c, sp, cx, dy, w, h, m) => this.drawMirroredSprite(c, sp, cx, dy, w, h, m),
        drawHpBar: (c, cx, y, w, hp, max, col) => this.drawHpBar(c, cx, y, w, hp, max, col),
        drawPillLabel: (c, cx, y, t, col, bg) => this.drawPillLabel(c, cx, y, t, col, bg),
      },
      ent, sx, sy, scale, baseDir5, mirrorX, isDead, isFlashing, isTarget, recoilX, nowMs,
    );
  }

  // ===== WORLD INTERACTABLES =====
  private drawNpc(ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number, nowMs: number): void {
    const kind = ent.archetypeOrItemId;
    const bob = Math.sin(nowMs * 0.004 + ent.entityId) * 2;
    this.drawGroundShadow(ctx, sx, sy, scale * 0.42, scale * 0.2, 0.45);
    const sprite = this.assets.getNpcSprite(kind);
    const h = scale * 1.44;
    if (sprite) this.drawMirroredSprite(ctx, sprite, sx, sy - h + 8, h, h, false);
    else { ctx.fillStyle = kind === NPC_KIND.HEALER ? '#e6f7ff' : kind === NPC_KIND.STYLIST ? '#f5d4ff' : '#2f3570'; ctx.fillRect(sx - scale * 0.24, sy - scale * 0.86, scale * 0.48, scale * 0.86); }
    if (kind === NPC_KIND.HEALER) {
      ctx.fillStyle = '#4ef098'; ctx.fillRect(sx - 2, sy - h - 10 + bob, 4, 10); ctx.fillRect(sx - 5, sy - h - 7 + bob, 10, 4);
      this.drawPillLabel(ctx, sx, sy - h - 14, 'Medic Aria', '#b6ffe0', 'rgba(10, 24, 30, 0.86)');
    } else if (kind === NPC_KIND.STYLIST) {
      ctx.strokeStyle = '#ffd2fa'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(sx, sy - h - 5 + bob, 5, 0, Math.PI * 2); ctx.stroke();
      this.drawPillLabel(ctx, sx, sy - h - 14, 'Stylist Lumina', '#ffd2fa', 'rgba(32, 12, 42, 0.86)');
    } else {
      ctx.fillStyle = '#62e8ff'; ctx.beginPath();
      ctx.moveTo(sx, sy - h - 12 + bob); ctx.lineTo(sx + 6, sy - h - 5 + bob); ctx.lineTo(sx, sy - h + 2 + bob); ctx.lineTo(sx - 6, sy - h - 5 + bob);
      ctx.closePath(); ctx.fill();
      this.drawPillLabel(ctx, sx, sy - h - 14, 'Gatekeeper Lyra', '#b8f2ff', 'rgba(12, 18, 36, 0.86)');
    }
  }

  private drawPortal(ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number, nowMs: number): void {
    const pulse = 0.6 + 0.4 * Math.sin(nowMs * 0.005);
    this.drawRing(ctx, sx, sy + 2, scale * 0.82, scale * 0.42, `rgba(79, 230, 240, ${pulse})`, 3);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(sx, sy - scale * 0.68, 2, sx, sy - scale * 0.68, scale * 0.72);
    g.addColorStop(0, `rgba(180, 250, 255, ${0.55 * pulse})`);
    g.addColorStop(0.55, `rgba(72, 186, 255, ${0.32 * pulse})`);
    g.addColorStop(1, 'rgba(64, 120, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(sx, sy - scale * 0.68, scale * 0.62, scale * 0.78, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    const label = ent.archetypeOrItemId === 0 ? 'Starhaven Base' : ent.archetypeOrItemId === 2 ? 'Void Vault' : 'Nebula Outpost';
    this.drawPillLabel(ctx, sx, sy - scale * 1.62, label, '#9cf8ff', 'rgba(8, 16, 30, 0.88)');
  }

  private drawChest(ctx: CanvasRenderingContext2D, sx: number, sy: number, scale: number, opened: boolean, near: boolean): void {
    const w = scale * 0.68; const h = scale * 0.42;
    ctx.fillStyle = '#1f2536'; ctx.fillRect(sx - w * 0.5, sy - h, w, h);
    ctx.strokeStyle = opened ? '#3d4a66' : '#5ee8ff'; ctx.lineWidth = 1.6; ctx.strokeRect(sx - w * 0.5, sy - h, w, h);
    if (opened) { ctx.fillStyle = '#2e3852'; ctx.fillRect(sx - w * 0.5, sy - h - 7, w, 7); return; }
    ctx.fillStyle = '#ffd254'; ctx.fillRect(sx - 3, sy - h * 0.55, 6, 5);
    if (near) this.drawPillLabel(ctx, sx, sy - h - 14, 'F Open', '#fff2b0', 'rgba(12, 16, 30, 0.88)');
  }

  private drawGroundDrop(ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number, nowMs: number): void {
    const bob = Math.sin(nowMs * 0.006 + ent.entityId) * 2.4;
    const size = scale * 0.56;
    ctx.drawImage(this.assets.getDropSprite(ent.archetypeOrItemId), Math.round(sx - size * 0.5), Math.round(sy - size + 3 + bob), Math.round(size), Math.round(size));
    const itemDef = getItemDef(ent.archetypeOrItemId);
    this.drawPillLabel(ctx, sx, sy - size - 6 + bob, itemDef ? itemDef.name : 'Loot', getDropRarityColor(ent.archetypeOrItemId), 'rgba(8, 12, 22, 0.82)');
  }

  private drawPillLabel(ctx: CanvasRenderingContext2D, cx: number, y: number, text: string, color: string, bg: string): void {
    ctx.save(); ctx.font = 'bold 10px system-ui, sans-serif';
    const pw = ctx.measureText(text).width + 10;
    ctx.fillStyle = bg; ctx.fillRect(Math.round(cx - pw * 0.5), Math.round(y - 12), Math.round(pw), 14);
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.fillText(text, Math.round(cx), Math.round(y - 2)); ctx.restore();
  }

  private drawHpBar(ctx: CanvasRenderingContext2D, cx: number, y: number, width: number, hp: number, maxHp: number, fillColor: string): void {
    const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const w = Math.max(28, Math.round(width)); const x = Math.round(cx - w * 0.5);
    ctx.fillStyle = '#0e1220'; ctx.fillRect(x - 1, y - 1, w + 2, 6);
    ctx.fillStyle = '#2d364d'; ctx.fillRect(x, y, w, 4);
    ctx.fillStyle = fillColor; ctx.fillRect(x, y, Math.round(w * ratio), 4);
  }
}
