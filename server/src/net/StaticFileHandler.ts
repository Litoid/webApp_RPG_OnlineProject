// made by alienGraphs | server/src/net/StaticFileHandler.ts
import fs from 'node:fs';
import type http from 'node:http';
import path from 'node:path';

function getMimeType(ext: string): string {
  switch (ext) {
    case '.html':
      return 'text/html; charset=utf-8';
    case '.js':
    case '.mjs':
      return 'application/javascript; charset=utf-8';
    case '.css':
      return 'text/css; charset=utf-8';
    case '.json':
      return 'application/json; charset=utf-8';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.svg':
      return 'image/svg+xml';
    case '.ico':
      return 'image/x-icon';
    default:
      return 'application/octet-stream';
  }
}

export class StaticFileHandler {
  private readonly rootDir: string;
  private readonly firebaseConfigPath: string;

  constructor(clientDistDir: string) {
    this.rootDir = path.resolve(clientDistDir);
    this.firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  }

  handleRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
    const rawUrl = req.url ?? '/';
    const cleanPath = (rawUrl.split('?')[0] ?? '/').replace(/\/+/g, '/');

    if (cleanPath === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end('ok');
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('method not allowed');
      return;
    }

    if (cleanPath === '/firebase-applet-config.json') {
      if (!fs.existsSync(this.firebaseConfigPath) || fs.statSync(this.firebaseConfigPath).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end('{"error":"not_found"}');
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-cache',
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(this.firebaseConfigPath).pipe(res);
      return;
    }

    let relPath = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
    if (relPath.length === 0) {
      relPath = 'index.html';
    }

    let candidate = path.resolve(this.rootDir, relPath);
    if (!candidate.startsWith(this.rootDir + path.sep) && candidate !== this.rootDir) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('forbidden');
      return;
    }

    if (!fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) {
      const ext = path.extname(relPath);
      if (ext.length === 0) {
        candidate = path.join(this.rootDir, 'index.html');
      }
    }

    if (!fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('not found');
      return;
    }

    const ext = path.extname(candidate).toLowerCase();
    const isMutableAsset = ext === '.html' || ext === '.js' || ext === '.css';
    const cacheHeader = isMutableAsset ? 'no-cache' : 'public, max-age=31536000, immutable';
    res.writeHead(200, {
      'Content-Type': getMimeType(ext),
      'Cache-Control': cacheHeader,
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(candidate).pipe(res);
  }
}
