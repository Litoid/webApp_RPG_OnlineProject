// made by alienGraphs | server/src/net/Rfc6455Server.ts
import crypto from 'node:crypto';
import type http from 'node:http';
import type { Duplex } from 'node:stream';

const WS_MAGIC_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const OPCODE_CONT = 0x0;
const OPCODE_TEXT = 0x1;
const OPCODE_BINARY = 0x2;
const OPCODE_CLOSE = 0x8;
const OPCODE_PING = 0x9;
const OPCODE_PONG = 0xa;

export interface WsConnection {
  readonly id: number;
  isOpen(): boolean;
  sendBinary(payload: Uint8Array): void;
  close(code: number, reason?: string): void;
  onMessage(handler: (data: Uint8Array) => void): void;
  onClose(handler: (code: number) => void): void;
}

class Rfc6455Connection implements WsConnection {
  readonly id: number;
  private readonly socket: Duplex;
  private readonly maxPayload: number;
  private closed: boolean;
  private rxBuffer: Buffer;
  private fragChunks: Buffer[];
  private fragOpcode: number;
  private fragBytes: number;
  private messageHandler: ((data: Uint8Array) => void) | null;
  private closeHandler: ((code: number) => void) | null;

  constructor(id: number, socket: Duplex, maxPayload: number) {
    this.id = id;
    this.socket = socket;
    this.maxPayload = maxPayload;
    this.closed = false;
    this.rxBuffer = Buffer.alloc(0);
    this.fragChunks = [];
    this.fragOpcode = 0;
    this.fragBytes = 0;
    this.messageHandler = null;
    this.closeHandler = null;

    this.socket.on('data', (chunk: Buffer) => this.handleData(chunk));
    this.socket.on('close', () => this.emitClosed(1006));
    this.socket.on('error', () => this.emitClosed(1006));
  }

  isOpen(): boolean {
    return !this.closed && !this.socket.destroyed;
  }

  onMessage(handler: (data: Uint8Array) => void): void {
    this.messageHandler = handler;
  }

  onClose(handler: (code: number) => void): void {
    this.closeHandler = handler;
  }

  sendBinary(payload: Uint8Array): void {
    if (!this.isOpen()) {
      return;
    }
    this.writeFrame(OPCODE_BINARY, payload);
  }

  close(code: number = 1000, reason: string = ''): void {
    if (this.closed) {
      return;
    }
    const reasonBuf = reason.length > 0 ? Buffer.from(reason, 'utf8') : Buffer.alloc(0);
    const body = Buffer.allocUnsafe(2 + reasonBuf.length);
    body.writeUInt16BE(code, 0);
    if (reasonBuf.length > 0) {
      reasonBuf.copy(body, 2);
    }
    if (!this.socket.destroyed) {
      try {
        this.writeFrame(OPCODE_CLOSE, body);
      } catch {
        void 0;
      }
      this.socket.end();
      setTimeout(() => {
        if (!this.socket.destroyed) {
          this.socket.destroy();
        }
      }, 50).unref();
    }
    this.emitClosed(code);
  }

  private writeFrame(opcode: number, payload: Uint8Array): void {
    const len = payload.byteLength;
    let headerLen = 2;
    if (len >= 126 && len < 65536) {
      headerLen = 4;
    } else if (len >= 65536) {
      headerLen = 10;
    }
    const frame = Buffer.allocUnsafe(headerLen + len);
    frame[0] = 0x80 | (opcode & 0x0f);
    if (len < 126) {
      frame[1] = len;
    } else if (len < 65536) {
      frame[1] = 126;
      frame.writeUInt16BE(len, 2);
    } else {
      frame[1] = 127;
      frame.writeUInt32BE(Math.floor(len / 0x100000000), 2);
      frame.writeUInt32BE(len >>> 0, 6);
    }
    if (len > 0) {
      Buffer.from(payload.buffer, payload.byteOffset, payload.byteLength).copy(frame, headerLen);
    }
    this.socket.write(frame);
  }

  private emitClosed(code: number): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    const handler = this.closeHandler;
    this.closeHandler = null;
    this.messageHandler = null;
    if (handler !== null) {
      handler(code);
    }
  }

  private handleData(chunk: Buffer): void {
    if (this.closed) {
      return;
    }
    this.rxBuffer = this.rxBuffer.length === 0 ? chunk : Buffer.concat([this.rxBuffer, chunk]);
    while (!this.closed && this.rxBuffer.length >= 2) {
      const b0 = this.rxBuffer[0] ?? 0;
      const b1 = this.rxBuffer[1] ?? 0;
      const fin = (b0 & 0x80) !== 0;
      const rsv = b0 & 0x70;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (rsv !== 0) {
        this.close(1002, 'RSV_UNSUPPORTED');
        return;
      }

      if (payloadLen === 126) {
        if (this.rxBuffer.length < 4) {
          return;
        }
        payloadLen = this.rxBuffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.rxBuffer.length < 10) {
          return;
        }
        const high = this.rxBuffer.readUInt32BE(2);
        const low = this.rxBuffer.readUInt32BE(6);
        if (high !== 0 || low > this.maxPayload) {
          this.close(1009, 'PAYLOAD_TOO_LARGE');
          return;
        }
        payloadLen = low;
        offset = 10;
      }

      if (payloadLen > this.maxPayload) {
        this.close(1009, 'PAYLOAD_TOO_LARGE');
        return;
      }

      const maskOffset = offset;
      if (masked) {
        offset += 4;
      }
      if (this.rxBuffer.length < offset + payloadLen) {
        return;
      }

      const payload = Buffer.allocUnsafe(payloadLen);
      if (payloadLen > 0) {
        this.rxBuffer.copy(payload, 0, offset, offset + payloadLen);
        if (masked) {
          const m0 = this.rxBuffer[maskOffset] ?? 0;
          const m1 = this.rxBuffer[maskOffset + 1] ?? 0;
          const m2 = this.rxBuffer[maskOffset + 2] ?? 0;
          const m3 = this.rxBuffer[maskOffset + 3] ?? 0;
          for (let i = 0; i < payloadLen; i++) {
            const mod = i & 3;
            const maskByte = mod === 0 ? m0 : mod === 1 ? m1 : mod === 2 ? m2 : m3;
            payload[i] = (payload[i] ?? 0) ^ maskByte;
          }
        }
      }

      this.rxBuffer = this.rxBuffer.subarray(offset + payloadLen);
      this.processFrame(fin, opcode, payload);
    }
  }

  private processFrame(fin: boolean, opcode: number, payload: Buffer): void {
    if (opcode === OPCODE_PING) {
      if (this.isOpen()) {
        this.writeFrame(OPCODE_PONG, payload);
      }
      return;
    }
    if (opcode === OPCODE_PONG) {
      return;
    }
    if (opcode === OPCODE_CLOSE) {
      const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1000;
      this.close(code);
      return;
    }
    if (opcode === OPCODE_TEXT) {
      this.close(1003, 'BINARY_ONLY');
      return;
    }

    if (opcode === OPCODE_BINARY) {
      if (fin && this.fragChunks.length === 0) {
        this.emitMessage(payload);
        return;
      }
      this.fragOpcode = opcode;
      this.fragChunks = [payload];
      this.fragBytes = payload.length;
      if (this.fragBytes > this.maxPayload) {
        this.close(1009, 'PAYLOAD_TOO_LARGE');
      }
      return;
    }

    if (opcode === OPCODE_CONT && this.fragOpcode === OPCODE_BINARY) {
      this.fragBytes += payload.length;
      if (this.fragBytes > this.maxPayload) {
        this.close(1009, 'PAYLOAD_TOO_LARGE');
        return;
      }
      this.fragChunks.push(payload);
      if (fin) {
        const joined = Buffer.concat(this.fragChunks, this.fragBytes);
        this.fragChunks = [];
        this.fragOpcode = 0;
        this.fragBytes = 0;
        this.emitMessage(joined);
      }
      return;
    }

    this.close(1002, 'BAD_OPCODE');
  }

  private emitMessage(data: Buffer): void {
    if (this.messageHandler !== null) {
      const view = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      this.messageHandler(view);
    }
  }
}

export class Rfc6455Server {
  private readonly maxPayload: number;
  private readonly wsPath: string;
  private readonly connections: Set<WsConnection>;
  private nextId: number;
  private connectionHandler: ((conn: WsConnection) => void) | null;

  constructor(maxPayload: number = 4096, wsPath: string = '/ws') {
    this.maxPayload = maxPayload;
    this.wsPath = wsPath;
    this.connections = new Set<WsConnection>();
    this.nextId = 1;
    this.connectionHandler = null;
  }

  onConnection(handler: (conn: WsConnection) => void): void {
    this.connectionHandler = handler;
  }

  getConnectionCount(): number {
    return this.connections.size;
  }

  attach(server: http.Server): void {
    server.on('upgrade', (req, socket, head) => {
      this.handleUpgrade(req, socket, head);
    });
  }

  closeAll(code: number, reason: string = ''): void {
    const snapshot = Array.from(this.connections);
    for (let i = 0; i < snapshot.length; i++) {
      snapshot[i]?.close(code, reason);
    }
  }

  private handleUpgrade(req: http.IncomingMessage, socket: Duplex, head: Buffer): void {
    const urlStr = req.url ?? '/';
    const pathOnly = urlStr.split('?')[0] ?? '/';
    if (pathOnly !== this.wsPath) {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const upgrade = req.headers.upgrade;
    const key = req.headers['sec-websocket-key'];
    if (
      typeof upgrade !== 'string' ||
      upgrade.toLowerCase() !== 'websocket' ||
      typeof key !== 'string' ||
      key.length === 0
    ) {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const accept = crypto
      .createHash('sha1')
      .update(key + WS_MAGIC_GUID)
      .digest('base64');

    const responseHeaders = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '\r\n',
    ].join('\r\n');

    socket.write(responseHeaders);
    const id = this.nextId;
    this.nextId += 1;
    const conn = new Rfc6455Connection(id, socket, this.maxPayload);
    this.connections.add(conn);
    conn.onClose(() => {
      this.connections.delete(conn);
    });
    if (this.connectionHandler !== null) {
      this.connectionHandler(conn);
    }
    if (head && head.length > 0) {
      socket.emit('data', head);
    }
  }
}
