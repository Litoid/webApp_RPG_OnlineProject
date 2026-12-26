// made by alienGraphs | server/src/index.ts
import { GhostParkCoordinator } from '@rpg/ghost';
import { createWorldRuntime } from './net/WorldRuntime.js';

const runtime = createWorldRuntime(new GhostParkCoordinator());
let shuttingDown = false;

async function handleSignal(): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  await runtime.shutdown();
  process.exit(0);
}

process.on('SIGTERM', () => {
  void handleSignal();
});

process.on('SIGINT', () => {
  void handleSignal();
});

const port = await runtime.start();
console.log(`Starfields Online server listening on :${port}`);
