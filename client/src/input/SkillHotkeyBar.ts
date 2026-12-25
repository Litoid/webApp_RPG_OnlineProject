// made by alienGraphs | client/src/input/SkillHotkeyBar.ts
import { SKILL_SLOTS, type SkillId, type SkillSlotId } from '@rpg/shared';

export interface HotkeyCallbacks {
  onUseSkill: (slotId: SkillSlotId, skillId: SkillId) => void;
  onToggleInventory: () => void;
  onToggleMinimap: () => void;
  onSpellSlot?: (slotIndex: number) => void;
}

export class SkillHotkeyBar {
  private readonly callbacks: HotkeyCallbacks;
  private boundHandler: ((ev: KeyboardEvent) => void) | null = null;

  constructor(callbacks: HotkeyCallbacks) {
    this.callbacks = callbacks;
  }

  attach(): void {
    if (this.boundHandler) {
      return;
    }
    this.boundHandler = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (ev.key === 'F1' || ev.key === '1') {
        ev.preventDefault();
        if (this.callbacks.onSpellSlot) this.callbacks.onSpellSlot(0);
        else this.triggerSlot(0);
        return;
      }
      if (ev.key === 'F2' || ev.key === '2') {
        ev.preventDefault();
        if (this.callbacks.onSpellSlot) this.callbacks.onSpellSlot(1);
        else this.triggerSlot(1);
        return;
      }
      if (ev.key === 'F3' || ev.key === '3') {
        ev.preventDefault();
        if (this.callbacks.onSpellSlot) this.callbacks.onSpellSlot(2);
        else this.triggerSlot(2);
        return;
      }
      if (ev.key === 'F4' || ev.key === '4') {
        ev.preventDefault();
        if (this.callbacks.onSpellSlot) this.callbacks.onSpellSlot(3);
        return;
      }
      if ((ev.altKey && (ev.key === 'e' || ev.key === 'E')) || ev.key === 'i' || ev.key === 'I') {
        ev.preventDefault();
        this.callbacks.onToggleInventory();
        return;
      }
      if (ev.key === 'Tab' || ev.key === 'm' || ev.key === 'M') {
        ev.preventDefault();
        this.callbacks.onToggleMinimap();
      }
    };
    window.addEventListener('keydown', this.boundHandler);
  }

  detach(): void {
    if (this.boundHandler) {
      window.removeEventListener('keydown', this.boundHandler);
      this.boundHandler = null;
    }
  }

  triggerSlot(slotId: SkillSlotId): void {
    const spec = SKILL_SLOTS[slotId];
    this.callbacks.onUseSkill(spec.slotId, spec.skillId);
  }

  triggerInventory(): void {
    this.callbacks.onToggleInventory();
  }

  triggerMinimap(): void {
    this.callbacks.onToggleMinimap();
  }
}
