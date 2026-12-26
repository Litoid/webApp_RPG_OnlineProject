// made by alienGraphs | client/src/render/BillboardSprites.ts
import {
  ENTITY_ANIM_STATE,
  ENTITY_FLAG_BITS,
  ENTITY_KIND,
  ITEM_ID,
  MONSTER_ARCHETYPE,
  NPC_KIND,
  getItemDef,
} from '@rpg/shared';
import type { ClientEntity } from '../net/WorldStateStore.js';
import type { AssetManifest } from './AssetManifest.js';
import type { IsoProjection, ScreenPoint } from './IsoProjection.js';
import { drawEquippedGearOverlay } from './ProceduralCharacters.js';
import {
  getSelfWorldPos,
  getStoreEquipHeadgearId,
  getStoreEquipWeaponId,
  isChestOpened,
  type RenderStoreView,
} from './RenderStoreView.js';
import { resolveEightDirSpriteIndex, type BaseDir5 } from './SpriteDirections.js';

interface DrawEntry { ent: ClientEntity; sx: number; sy: number; depth: number; }

function getDropRarityColor(itemId: number): string {
  if (itemId === ITEM_ID.GOLDEN_PORING_CARD || itemId === ITEM_ID.STARWOOD_STAFF || itemId === ITEM_ID.NOVA_LOOP) return '#ffcc40';
  if (itemId === ITEM_ID.VOID_HELM || itemId === ITEM_ID.ASTRAL_COAT) return '#cc73ff';
  if (itemId >= ITEM_ID.NOVICE_KNIFE) return '#6699ff';
  return '#ebebf2';
}

function isDrawableSprite(sprite: HTMLCanvasElement | HTMLImageElement | undefined): sprite is HTMLCanvasElement | HTMLImageElement {
  if (!sprite) return false;
  if (sprite instanceof HTMLImageElement) {
    return sprite.complete && sprite.naturalWidth > 0 && sprite.naturalHeight > 0;
  }
  return sprite.width > 0 && sprite.height > 0;
}

export class BillboardSprites {
  private readonly assets: AssetManifest;
  private readonly scratchPoint: ScreenPoint = { x: 0, y: 0, depth: 0 };
  private readonly drawPool: DrawEntry[] = [];
  private readonly activeList: DrawEntry[] = [];

  constructor(assets: AssetManifest) {
    this.assets = assets;
    for (let i = 0; i < 600; i++) {
      this.drawPool.push({ ent: null as unknown as ClientEntity, sx: 0, sy: 0, depth: 0 });
    }
  }

  render(ctx: CanvasRenderingContext2D, proj: IsoProjection, store: RenderStoreView, nowMs: number): void {
    const scale = proj.getTileScale();
    const selfPos = getSelfWorldPos(store);
    let count = 0;
    const entities = store.entities;

    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!ent || !ent.active) continue;
      const pt = proj.worldToScreen(ent.renderX, ent.renderY, 0, this.scratchPoint);
      if (pt.x < -100 || pt.x > proj.viewportW + 100 || pt.y < -120 || pt.y > proj.viewportH + 100) continue;
      const slot = this.drawPool[count];
      if (!slot) break;
      slot.ent = ent;
      slot.sx = pt.x;
      slot.sy = pt.y;
      slot.depth = pt.depth;
      count += 1;
    }

    this.activeList.length = count;
    for (let i = 0; i < count; i++) this.activeList[i] = this.drawPool[i]!;
    this.activeList.sort((a, b) => a.depth - b.depth);

    const prevSmooth = ctx.imageSmoothingEnabled;
    for (let i = 0; i < count; i++) {
      const item = this.activeList[i];
      if (item) {
        ctx.save();
        ctx.globalAlpha = 1;
        this.drawEntity(ctx, proj, item.ent, item.sx, item.sy, scale, store, selfPos, nowMs);
        ctx.restore();
      }
    }
    ctx.imageSmoothingEnabled = prevSmooth;
  }

  private drawAnchoredSprite(
    ctx: CanvasRenderingContext2D,
    sprite: HTMLCanvasElement | HTMLImageElement,
    cx: number,
    footY: number,
    w: number,
    h: number,
    mirrorX: boolean,
    scaleX = 1,
    scaleY = 1,
    skewX = 0,
    srcX = 0,
    srcY = 0,
    srcW = 0,
    srcH = 0,
    flashWhite = false,
    rotRad = 0,
  ): void {
    const rw = Math.max(1, Math.round(w));
    const rh = Math.max(1, Math.round(h));
    const rx = Math.round(cx);
    const ry = Math.round(footY);
    ctx.save();
    ctx.imageSmoothingEnabled = sprite instanceof HTMLImageElement;
    if (flashWhite) {
      ctx.filter = 'brightness(2.2) saturate(0.25)';
    }
    ctx.translate(rx, ry);
    if (rotRad !== 0) ctx.rotate(rotRad);
    if (skewX !== 0) ctx.transform(1, 0, skewX, 1, 0, 0);
    ctx.scale((mirrorX ? -1 : 1) * scaleX, scaleY);
    if (srcW > 0 && srcH > 0) {
      ctx.drawImage(sprite, srcX, srcY, srcW, srcH, Math.round(-rw * 0.5), -rh, rw, rh);
    } else {
      ctx.drawImage(sprite, Math.round(-rw * 0.5), -rh, rw, rh);
    }
    ctx.restore();
  }

  private drawEntity(
    ctx: CanvasRenderingContext2D,
    proj: IsoProjection,
    ent: ClientEntity,
    sx: number,
    sy: number,
    scale: number,
    store: RenderStoreView,
    selfPos: { x: number; y: number },
    nowMs: number,
  ): void {
    const isSelf = ent.entityId === store.selfId;
    const isTarget = ent.entityId === store.selectedTargetId;
    const worldDir8 = ent.facingAndFlags & ENTITY_FLAG_BITS.DIR_MASK;
    const screenDir8 = proj.worldDirToScreenDir8(worldDir8);
    const { baseDir5, mirrorX } = resolveEightDirSpriteIndex(screenDir8);
    const isDead =
      ent.animState === ENTITY_ANIM_STATE.DEAD ||
      (ent.hpOrQty <= 0 &&
        ent.kind !== ENTITY_KIND.GROUND_DROP &&
        ent.kind !== ENTITY_KIND.NPC &&
        ent.kind !== ENTITY_KIND.PORTAL &&
        ent.kind !== ENTITY_KIND.CHEST);
    const wakeGrace =
      !isDead &&
      ((ent.facingAndFlags & ENTITY_FLAG_BITS.WAKE_GRACE) !== 0 ||
        (isSelf && store.lastServerTick < store.graceUntilTick));

    if (isTarget && !isDead) {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.012);
      ctx.save();
      ctx.strokeStyle = ent.kind === ENTITY_KIND.MONSTER
        ? `rgba(255, 78, 114, ${0.65 + pulse * 0.35})`
        : `rgba(94, 232, 255, ${0.65 + pulse * 0.35})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 2, scale * (0.44 + pulse * 0.05), scale * (0.24 + pulse * 0.03), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (wakeGrace) {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.01);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 224, 102, ${0.45 + pulse * 0.45})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 1, scale * 0.5, scale * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const isFlashing = ent.hitFlashUntilMs > nowMs && !isDead;
    const recoilX = isFlashing ? Math.sin(nowMs * 0.09) * 2.8 : 0;

    if (ent.kind === ENTITY_KIND.PLAYER) {
      this.drawPlayer(ctx, ent, sx, sy, scale, store, baseDir5, mirrorX, isSelf, isDead, isFlashing, recoilX, nowMs);
    } else if (ent.kind === ENTITY_KIND.MONSTER) {
      this.drawMonster(ctx, ent, sx, sy, scale, baseDir5, mirrorX, isDead, isFlashing, isTarget, recoilX, nowMs);
    } else if (ent.kind === ENTITY_KIND.NPC) {
      this.drawNpc(ctx, ent, sx, sy, scale, nowMs);
    } else if (ent.kind === ENTITY_KIND.PORTAL) {
      this.drawPortal(ctx, ent, sx, sy, scale, nowMs);
    } else if (ent.kind === ENTITY_KIND.CHEST) {
      const near = Math.hypot(ent.renderX - selfPos.x, ent.renderY - selfPos.y) <= 2.6;
      this.drawChest(ctx, sx, sy, scale, isChestOpened(store, ent.archetypeOrItemId || ent.entityId), near);
    } else if (ent.kind === ENTITY_KIND.GROUND_DROP) {
      this.drawGroundDrop(ctx, ent, sx, sy, scale, nowMs);
    }
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number,
    store: RenderStoreView, baseDir5: BaseDir5, mirrorX: boolean,
    isSelf: boolean, isDead: boolean, isFlashing: boolean, recoilX: number, nowMs: number,
  ): void {
    const localSpeed = isSelf ? Math.hypot(store.localMoveWx, store.localMoveWy) : 0;
    const localWalking = isSelf && localSpeed > 0.08;
    const sprinting = isSelf && localSpeed > 1.15;
    const walking = !isDead && (ent.animState === ENTITY_ANIM_STATE.WALK || localWalking);
    const atkAge = isSelf && store.lastAttackAtMs > 0 ? nowMs - store.lastAttackAtMs : 9999;
    const attacking = !isDead && (ent.animState === ENTITY_ANIM_STATE.ATTACK || atkAge < 280);
    const castAge = isSelf && store.lastCastAtMs > 0 ? nowMs - store.lastCastAtMs : 9999;
    const casting = !isDead && (ent.animState === ENTITY_ANIM_STATE.CAST || castAge < 520);
    const visualState = isDead
      ? ENTITY_ANIM_STATE.DEAD
      : isFlashing
        ? ENTITY_ANIM_STATE.HIT
        : casting
          ? ENTITY_ANIM_STATE.CAST
          : attacking
            ? ENTITY_ANIM_STATE.ATTACK
            : walking
              ? ENTITY_ANIM_STATE.WALK
              : ent.animState;

    // Grounded contact shadow directly beneath boots
    const shadowScale = sprinting ? 0.42 : 0.36;
    ctx.fillStyle = isDead ? 'rgba(8, 10, 20, 0.25)' : 'rgba(8, 10, 20, 0.58)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, scale * shadowScale, scale * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    const sheet = !isDead ? this.assets.getPlayerSheet() : undefined;
    const breathWave = Math.sin(nowMs * 0.0028 + ent.entityId);
    const strideFreq = sprinting ? 0.024 : 0.017;
    const walkPhase = nowMs * strideFreq + ent.entityId;
    const strideSin = Math.sin(walkPhase);
    const strideBounce = Math.abs(strideSin);

    // Planted feet during attack/cast; brisk 2.5D walk rock + hop-step when moving
    const atkProg = attacking ? Math.min(1, atkAge / 260) : 0;
    const atkStrike = attacking ? Math.sin(atkProg * Math.PI) : 0;
    const scaleY = isDead
      ? 1
      : attacking
        ? 1 - atkStrike * 0.05
        : casting
          ? 1 + Math.sin(nowMs * 0.012) * 0.022
          : walking
            ? 1 - strideBounce * (sprinting ? 0.075 : 0.05)
            : 1 + breathWave * 0.014;
    const scaleX = isDead
      ? 1
      : attacking
        ? 1 + atkStrike * 0.05
        : walking
          ? 1 + strideBounce * (sprinting ? 0.045 : 0.03)
          : 1 - breathWave * 0.006;
    const leanDir = mirrorX ? -1 : 1;
    const skewX = isDead || casting
      ? 0
      : attacking
        ? leanDir * atkStrike * 0.12
        : walking
          ? leanDir * (sprinting ? 0.09 : 0.045)
          : 0;
    const rotRad = isDead || attacking || casting
      ? 0
      : walking
        ? strideSin * (sprinting ? 0.095 : 0.065)
        : 0;
    const stepLift = attacking || casting
      ? 0
      : walking
        ? strideBounce * (sprinting ? 6.0 : 3.6)
        : 0;
    const lungeX = attacking ? (mirrorX ? 1 : -1) * atkStrike * scale * 0.14 : 0;

    const w = sheet ? scale * 1.32 : scale * 1.02;
    const h = sheet ? scale * 1.68 : scale * 1.28;
    const footTrim = sheet ? this.assets.getFootTrimRatio('player_novice', baseDir5, 5) : 0;
    const footY = sy + 4 + (sheet ? footTrim * h : 1) - stepLift;

    if (sheet) {
      const cellW = sheet.naturalWidth / 5;
      const cellH = sheet.naturalHeight;
      this.drawAnchoredSprite(
        ctx, sheet, sx + recoilX + lungeX, footY, w, h, mirrorX, scaleX, scaleY, skewX,
        baseDir5 * cellW, 0, cellW, cellH, isFlashing, rotRad,
      );
    } else {
      const frame = walking ? Math.floor(nowMs / 115) & 3 : 0;
      const candidate = this.assets.getPlayerSprite(frame, baseDir5, visualState);
      const sprite = isDrawableSprite(candidate)
        ? candidate
        : this.assets.procedural.getPlayerFrame(baseDir5, visualState, frame);
      this.drawAnchoredSprite(ctx, sprite, sx + recoilX + lungeX, footY, w, h, mirrorX, scaleX, scaleY, skewX, 0, 0, 0, 0, isFlashing, rotRad);
      if (!isDead && isSelf) {
        const overlayY = sy - (scaleY - 1) * h * 0.5;
        drawEquippedGearOverlay(
          ctx, sx + recoilX + lungeX, overlayY, scale,
          getStoreEquipWeaponId(store), getStoreEquipHeadgearId(store), mirrorX, nowMs,
        );
      }
    }

    // Dynamic staff bolt / melee slash arc on attack strike
    if (attacking && atkProg < 0.95) {
      const slashAlpha = 1 - atkProg;
      const dirSign = mirrorX ? 1 : -1;
      const startA = dirSign > 0 ? -1.1 + atkProg * 0.6 : Math.PI - 0.5 - atkProg * 0.6;
      const endA = dirSign > 0 ? 0.65 + atkProg * 0.5 : Math.PI + 1.2 - atkProg * 0.5;
      ctx.save();
      ctx.strokeStyle = `rgba(110, 245, 255, ${0.85 * slashAlpha})`;
      ctx.lineWidth = 4.2 * (1 - atkProg * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(sx + lungeX, sy - h * 0.42, scale * 0.6, Math.min(startA, endA), Math.max(startA, endA));
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.95 * slashAlpha})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    if (!isDead && (isSelf || ent.hpOrQty < ent.maxHpOrLockTicks)) {
      this.drawHpBar(ctx, sx, sy + 10, scale * 0.96, ent.hpOrQty, ent.maxHpOrLockTicks, '#3ed660');
    }

    const bubble = store.socialBubbles?.get(ent.entityId);
    if (bubble) {
      let topY = sy - h * (1 - footTrim) - 6;
      if (bubble.name) {
        this.drawPillLabel(ctx, sx, topY, bubble.name, '#dce8ff', 'rgba(10, 14, 28, 0.78)');
        topY -= 16;
      }
      if (bubble.text && (!bubble.textUntilMs || bubble.textUntilMs > nowMs)) {
        const alpha = bubble.textUntilMs ? Math.min(1, (bubble.textUntilMs - nowMs) / 700) : 1;
        ctx.save(); ctx.globalAlpha = alpha;
        this.drawPillLabel(ctx, sx, topY, bubble.text, '#101424', 'rgba(242, 248, 255, 0.94)');
        ctx.restore();
        topY -= 20;
      }
      if (bubble.emoteId && (!bubble.emoteUntilMs || bubble.emoteUntilMs > nowMs)) {
        const em = this.assets.getEmoteCanvas(bubble.emoteId);
        if (isDrawableSprite(em)) ctx.drawImage(em, Math.round(sx - 13), Math.round(topY - 22), 26, 26);
      }
    }
  }

  private drawMonster(
    ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number,
    baseDir5: BaseDir5, mirrorX: boolean, isDead: boolean, isFlashing: boolean,
    isTarget: boolean, recoilX: number, nowMs: number,
  ): void {
    const arch = ent.archetypeOrItemId;
    const isBoss = arch === MONSTER_ARCHETYPE.VOID_WEAVER;
    const isSlime = arch === MONSTER_ARCHETYPE.PORING || arch === MONSTER_ARCHETYPE.DROPS || arch === MONSTER_ARCHETYPE.POPORING;
    const sizeMul = isBoss ? 1.85 : arch === MONSTER_ARCHETYPE.CRAWLER ? 1.28 : arch === MONSTER_ARCHETYPE.GUNNER ? 1.32 : 1.12;
    ctx.fillStyle = isDead ? 'rgba(8, 10, 20, 0.2)' : 'rgba(8, 10, 20, 0.5)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, scale * 0.36 * sizeMul, scale * 0.16 * sizeMul, 0, 0, Math.PI * 2); ctx.fill();

    const phase = nowMs * 0.0055 + ent.entityId * 1.3;
    const walkPhase = nowMs * 0.014 + ent.entityId * 1.7;
    const strideSin = Math.sin(walkPhase);
    const strideBounce = Math.abs(strideSin);
    const walking = ent.animState === ENTITY_ANIM_STATE.WALK && !isDead;
    const walkLift = isDead
      ? 0
      : isBoss
        ? Math.sin(phase * 0.7) * scale * 0.07
        : walking
          ? strideBounce * (isSlime ? scale * 0.14 : 3.2)
          : 0;
    const breathWave = Math.sin(nowMs * 0.0032 + ent.entityId);
    const scaleY = isDead ? 0.55 : walking ? 1 - strideBounce * 0.065 : 1 + breathWave * 0.025;
    const scaleX = isDead ? 1.15 : 1 - (scaleY - 1) * 0.65;
    const skewX = !isDead && walking && !isSlime && !isBoss ? strideSin * 0.06 : 0;
    const rotRad = !isDead && walking && !isBoss ? strideSin * (isSlime ? 0.08 : 0.075) : 0;
    const frame = walking ? (Math.sin(phase * 1.6) > 0 ? 1 : 0) : 0;
    const visualState = isDead ? ENTITY_ANIM_STATE.DEAD : isFlashing ? ENTITY_ANIM_STATE.HIT : ent.animState;
    const candidate = this.assets.getMonsterSprite(arch, frame, baseDir5, visualState);
    const sprite = isDrawableSprite(candidate)
      ? candidate
      : this.assets.procedural.getMonsterFrame(arch, baseDir5, visualState, frame);
    const isHiRes = sprite instanceof HTMLImageElement;
    const w = scale * (isHiRes ? 1.05 : 0.92) * sizeMul;
    const h = scale * (isHiRes ? 1.05 : 0.88) * sizeMul;
    const footTrim = isHiRes ? this.assets.getFootTrimRatio(this.assets.getMonsterManifestKey(arch), 0, 1) : 0;
    if (isDead && isHiRes) ctx.globalAlpha = 0.45;
    this.drawAnchoredSprite(
      ctx, sprite, sx + recoilX, sy + 4 + footTrim * h - walkLift, w, h, mirrorX, scaleX, scaleY, skewX,
      0, 0, 0, 0, isFlashing, rotRad,
    );
    ctx.globalAlpha = 1;

    if (!isDead && (ent.hpOrQty < ent.maxHpOrLockTicks || isTarget || isBoss)) {
      this.drawHpBar(ctx, sx, sy + 9, scale * (isBoss ? 1.5 : 0.88), ent.hpOrQty, ent.maxHpOrLockTicks, isBoss ? '#c048ff' : '#ff5e8c');
      if (isBoss) this.drawPillLabel(ctx, sx, sy - h * (1 - footTrim) - 8, 'VOID WEAVER', '#f0c4ff', 'rgba(28, 12, 52, 0.88)');
    }
  }

  private drawNpc(ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number, nowMs: number): void {
    const isHealer = ent.archetypeOrItemId === NPC_KIND.HEALER;
    const npcImg = this.assets.getNpcSprite(ent.archetypeOrItemId);
    const breathWave = Math.sin(nowMs * 0.0028 + ent.entityId);

    ctx.fillStyle = 'rgba(8, 10, 20, 0.48)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, scale * 0.38, scale * 0.17, 0, 0, Math.PI * 2); ctx.fill();

    if (isDrawableSprite(npcImg)) {
      const w = scale * 1.38;
      const h = scale * 1.72;
      const footTrim = this.assets.getFootTrimRatio(isHealer ? 'npc_healer' : 'npc_kafra', 0, 1);
      this.drawAnchoredSprite(ctx, npcImg, sx, sy + 4 + footTrim * h, w, h, false, 1 - breathWave * 0.006, 1 + breathWave * 0.016);
      const label = isHealer ? 'Medic Aria' : 'Relay Warp';
      const color = isHealer ? '#b6ffe0' : '#b8f2ff';
      const bg = isHealer ? 'rgba(10, 24, 30, 0.86)' : 'rgba(12, 18, 36, 0.86)';
      this.drawPillLabel(ctx, sx, sy - h * (1 - footTrim) - 4, label, color, bg);
      return;
    }

    const bob = Math.sin(nowMs * 0.004 + ent.entityId) * 2;
    ctx.fillStyle = isHealer ? '#e6f7ff' : '#2f3570';
    ctx.fillRect(sx - scale * 0.24, sy - scale * 0.86, scale * 0.48, scale * 0.86);
    ctx.fillStyle = isHealer ? '#4cf0b8' : '#5ee8ff';
    ctx.fillRect(sx - scale * 0.24, sy - scale * 0.86, scale * 0.48, 5);
    ctx.fillStyle = '#ffe0c4';
    ctx.beginPath(); ctx.arc(sx, sy - scale * 1.0, scale * 0.18, 0, Math.PI * 2); ctx.fill();
    if (isHealer) {
      ctx.fillStyle = '#4ef098';
      ctx.fillRect(sx - 2, sy - scale * 1.38 + bob, 4, 10);
      ctx.fillRect(sx - 5, sy - scale * 1.38 + 3 + bob, 10, 4);
      this.drawPillLabel(ctx, sx, sy - scale * 1.56, 'Medic Aria', '#b6ffe0', 'rgba(10, 24, 30, 0.84)');
    } else {
      ctx.fillStyle = '#62e8ff';
      ctx.beginPath();
      ctx.moveTo(sx, sy - scale * 1.42 + bob); ctx.lineTo(sx + 6, sy - scale * 1.3 + bob);
      ctx.lineTo(sx, sy - scale * 1.18 + bob); ctx.lineTo(sx - 6, sy - scale * 1.3 + bob);
      ctx.closePath(); ctx.fill();
      this.drawPillLabel(ctx, sx, sy - scale * 1.56, 'Relay Warp', '#b8f2ff', 'rgba(12, 18, 36, 0.84)');
    }
  }

  private drawPortal(ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number, nowMs: number): void {
    const pulse = 0.6 + 0.4 * Math.sin(nowMs * 0.005);
    ctx.save();
    ctx.strokeStyle = `rgba(79, 230, 240, ${pulse})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, scale * 1.15, scale * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#2d3448';
    ctx.fillRect(sx - scale * 0.56, sy - scale * 1.25, scale * 0.2, scale * 1.25);
    ctx.fillRect(sx + scale * 0.36, sy - scale * 1.25, scale * 0.2, scale * 1.25);
    ctx.fillRect(sx - scale * 0.62, sy - scale * 1.35, scale * 1.24, scale * 0.2);
    ctx.fillStyle = `rgba(94, 240, 255, ${0.28 * pulse})`;
    ctx.beginPath(); ctx.ellipse(sx, sy - scale * 0.62, scale * 0.4, scale * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    const label = ent.archetypeOrItemId === 0 ? 'Starhaven Base' : ent.archetypeOrItemId === 2 ? 'Void Vault' : 'Nebula Outpost';
    this.drawPillLabel(ctx, sx, sy - scale * 1.62, label, '#9cf8ff', 'rgba(8, 16, 30, 0.88)');
    ctx.restore();
  }

  private drawChest(ctx: CanvasRenderingContext2D, sx: number, sy: number, scale: number, opened: boolean, near: boolean): void {
    const w = scale * 0.68;
    const h = scale * 0.42;
    ctx.fillStyle = '#1f2536'; ctx.fillRect(sx - w * 0.5, sy - h, w, h);
    ctx.strokeStyle = opened ? '#3d4a66' : '#5ee8ff'; ctx.lineWidth = 1.6;
    ctx.strokeRect(sx - w * 0.5, sy - h, w, h);
    if (opened) {
      ctx.fillStyle = '#2e3852'; ctx.fillRect(sx - w * 0.5, sy - h - 7, w, 7);
    } else {
      ctx.fillStyle = '#ffd254'; ctx.fillRect(sx - 3, sy - h * 0.55, 6, 5);
      if (near) this.drawPillLabel(ctx, sx, sy - h - 14, '2× Tap Open', '#fff2b0', 'rgba(12, 16, 30, 0.88)');
    }
  }

  private drawGroundDrop(ctx: CanvasRenderingContext2D, ent: ClientEntity, sx: number, sy: number, scale: number, nowMs: number): void {
    const bob = Math.sin(nowMs * 0.006 + ent.entityId) * 2.4;
    const sprite = this.assets.getDropSprite(ent.archetypeOrItemId);
    const size = scale * 0.56;
    if (isDrawableSprite(sprite)) {
      ctx.drawImage(sprite, Math.round(sx - size * 0.5), Math.round(sy - size + 3 + bob), Math.round(size), Math.round(size));
    }
    const itemDef = getItemDef(ent.archetypeOrItemId);
    this.drawPillLabel(ctx, sx, sy - size - 6 + bob, itemDef ? itemDef.name : 'Loot', getDropRarityColor(ent.archetypeOrItemId), 'rgba(8, 12, 22, 0.82)');
  }

  private drawPillLabel(ctx: CanvasRenderingContext2D, cx: number, y: number, text: string, color: string, bg: string): void {
    ctx.save();
    ctx.font = 'bold 10px system-ui, sans-serif';
    const pw = ctx.measureText(text).width + 10;
    ctx.fillStyle = bg; ctx.fillRect(Math.round(cx - pw * 0.5), Math.round(y - 12), Math.round(pw), 14);
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.fillText(text, Math.round(cx), Math.round(y - 2));
    ctx.restore();
  }

  private drawHpBar(ctx: CanvasRenderingContext2D, cx: number, y: number, width: number, hp: number, maxHp: number, fillColor: string): void {
    const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const w = Math.max(28, Math.round(width));
    const x = Math.round(cx - w * 0.5);
    ctx.fillStyle = '#0e1220'; ctx.fillRect(x - 1, y - 1, w + 2, 6);
    ctx.fillStyle = '#2d364d'; ctx.fillRect(x, y, w, 4);
    ctx.fillStyle = fillColor; ctx.fillRect(x, y, Math.round(w * ratio), 4);
  }
}
