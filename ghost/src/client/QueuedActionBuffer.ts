// made by alienGraphs | ghost/src/client/QueuedActionBuffer.ts
import {
  QUEUED_ACTION_KIND,
  SKILL_TARGET_MODE,
  getSkillById,
  type QueuedPlayerAction,
} from '@rpg/shared';

export class QueuedActionBuffer {
  private readonly slot: QueuedPlayerAction;
  private readonly consumed: QueuedPlayerAction;

  constructor() {
    this.slot = {
      kind: QUEUED_ACTION_KIND.NONE,
      tx: 0,
      ty: 0,
      slotId: 0,
      skillId: 1,
      targetEntityId: 0,
    };
    this.consumed = {
      kind: QUEUED_ACTION_KIND.NONE,
      tx: 0,
      ty: 0,
      slotId: 0,
      skillId: 1,
      targetEntityId: 0,
    };
  }

  public latch(action: Readonly<QueuedPlayerAction>): void {
    this.slot.kind = action.kind;
    this.slot.tx = action.tx;
    this.slot.ty = action.ty;
    this.slot.slotId = action.slotId;
    this.slot.skillId = action.skillId;
    this.slot.targetEntityId = action.targetEntityId;
  }

  public hasPending(): boolean {
    return this.slot.kind !== QUEUED_ACTION_KIND.NONE;
  }

  public peek(): Readonly<QueuedPlayerAction> | null {
    return this.slot.kind === QUEUED_ACTION_KIND.NONE ? null : this.slot;
  }

  public clear(): void {
    this.slot.kind = QUEUED_ACTION_KIND.NONE;
    this.slot.tx = 0;
    this.slot.ty = 0;
    this.slot.slotId = 0;
    this.slot.skillId = 1;
    this.slot.targetEntityId = 0;
  }

  public consumeValidated(
    entityExists: (entityId: number) => boolean,
  ): QueuedPlayerAction | null {
    if (this.slot.kind === QUEUED_ACTION_KIND.NONE) {
      return null;
    }

    if (this.slot.kind === QUEUED_ACTION_KIND.PICKUP) {
      if (!entityExists(this.slot.targetEntityId)) {
        this.clear();
        return null;
      }
    } else if (this.slot.kind === QUEUED_ACTION_KIND.SKILL) {
      const skill = getSkillById(this.slot.skillId);
      if (skill === undefined) {
        this.clear();
        return null;
      }
      if (
        skill.targetMode === SKILL_TARGET_MODE.ENTITY &&
        !entityExists(this.slot.targetEntityId)
      ) {
        this.clear();
        return null;
      }
    }

    this.consumed.kind = this.slot.kind;
    this.consumed.tx = this.slot.tx;
    this.consumed.ty = this.slot.ty;
    this.consumed.slotId = this.slot.slotId;
    this.consumed.skillId = this.slot.skillId;
    this.consumed.targetEntityId = this.slot.targetEntityId;
    this.clear();
    return this.consumed;
  }
}
