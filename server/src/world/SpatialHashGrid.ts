// made by alienGraphs | server/src/world/SpatialHashGrid.ts
import {
  AOI_BUCKET_COUNT,
  AOI_GRID_SIZE,
  tileToAoiBucketIndex,
  tileToAoiCellX,
  tileToAoiCellY,
} from '@rpg/shared';

export class SpatialHashGrid {
  private readonly buckets: Int16Array;
  private readonly nextNode: Int16Array;
  private readonly nodeHandles: Int32Array;
  private nodeCount: number;

  constructor(maxNodes: number = 1024) {
    this.buckets = new Int16Array(AOI_BUCKET_COUNT);
    this.nextNode = new Int16Array(maxNodes);
    this.nodeHandles = new Int32Array(maxNodes);
    this.nodeCount = 0;
    this.buckets.fill(-1);
  }

  clear(): void {
    this.buckets.fill(-1);
    this.nodeCount = 0;
  }

  insert(poolHandle: number, tx: number, ty: number): void {
    if (this.nodeCount >= this.nextNode.length) {
      return;
    }
    const bucketIdx = tileToAoiBucketIndex(tx, ty);
    const nodeIdx = this.nodeCount;
    this.nodeCount += 1;
    this.nodeHandles[nodeIdx] = poolHandle;
    this.nextNode[nodeIdx] = this.buckets[bucketIdx] ?? -1;
    this.buckets[bucketIdx] = nodeIdx;
  }

  query3x3(tx: number, ty: number, outHandles: Int32Array): number {
    const cx = tileToAoiCellX(tx);
    const cy = tileToAoiCellY(ty);
    const minX = cx > 0 ? cx - 1 : 0;
    const maxX = cx < AOI_GRID_SIZE - 1 ? cx + 1 : AOI_GRID_SIZE - 1;
    const minY = cy > 0 ? cy - 1 : 0;
    const maxY = cy < AOI_GRID_SIZE - 1 ? cy + 1 : AOI_GRID_SIZE - 1;
    let outCount = 0;

    for (let y = minY; y <= maxY; y++) {
      const rowBase = y * AOI_GRID_SIZE;
      for (let x = minX; x <= maxX; x++) {
        let nodeIdx = this.buckets[rowBase + x] ?? -1;
        while (nodeIdx !== -1 && outCount < outHandles.length) {
          outHandles[outCount] = this.nodeHandles[nodeIdx] ?? 0;
          outCount += 1;
          nodeIdx = this.nextNode[nodeIdx] ?? -1;
        }
      }
    }
    return outCount;
  }
}
