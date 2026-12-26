// made by alienGraphs | shared/src/protocol/BinaryView.ts
export class BinaryView {
  private readonly view: DataView;
  private readonly bytes: Uint8Array;
  readonly byteLength: number;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.byteLength = bytes.byteLength;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  getU8(offset: number): number {
    return this.view.getUint8(offset);
  }

  setU8(offset: number, value: number): void {
    this.view.setUint8(offset, value & 0xff);
  }

  getU16(offset: number): number {
    return this.view.getUint16(offset, true);
  }

  setU16(offset: number, value: number): void {
    this.view.setUint16(offset, value & 0xffff, true);
  }

  getI16(offset: number): number {
    return this.view.getInt16(offset, true);
  }

  setI16(offset: number, value: number): void {
    this.view.setInt16(offset, value, true);
  }

  getU32(offset: number): number {
    return this.view.getUint32(offset, true);
  }

  setU32(offset: number, value: number): void {
    this.view.setUint32(offset, value >>> 0, true);
  }

  subarray(start: number, end?: number): Uint8Array {
    return this.bytes.subarray(start, end);
  }

  setBytes(offset: number, source: Uint8Array): void {
    this.bytes.set(source, offset);
  }
}

export function createBinaryView(bytes: Uint8Array): BinaryView {
  return new BinaryView(bytes);
}
