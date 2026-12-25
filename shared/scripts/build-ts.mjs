import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';

const WORKSPACE_NAMES = ['shared', 'ghost', 'server', 'client'];

function collectTsFiles(dir, out) {
  if (!existsSync(dir)) {
    return;
  }
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      collectTsFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
      out.push(full);
    }
  }
}

function rewriteTsImportSpecifiers(code) {
  return code
    .replace(/(from\s+['"][^'"]+)\.ts(['"])/g, '$1.js$2')
    .replace(/(import\s+['"][^'"]+)\.ts(['"])/g, '$1.js$2');
}

function ensureWorkspaceSymlinks(repoRoot) {
  const scopeDir = join(repoRoot, 'node_modules', '@rpg');
  mkdirSync(scopeDir, { recursive: true });
  for (const name of WORKSPACE_NAMES) {
    const pkgDir = join(repoRoot, name);
    if (!existsSync(join(pkgDir, 'package.json'))) {
      continue;
    }
    const linkPath = join(scopeDir, name);
    const target = join('..', '..', name);
    if (existsSync(linkPath)) {
      try {
        const stat = lstatSync(linkPath);
        if (stat.isSymbolicLink()) {
          continue;
        }
      } catch {
        rmSync(linkPath, { recursive: true, force: true });
      }
    } else {
      try {
        lstatSync(linkPath);
        rmSync(linkPath, { recursive: true, force: true });
      } catch {
      }
    }
    symlinkSync(target, linkPath, 'dir');
  }
}

function copyClientAssets(repoRoot, clientDir, distDir) {
  const indexHtml = join(clientDir, 'index.html');
  if (existsSync(indexHtml)) {
    cpSync(indexHtml, join(distDir, 'index.html'));
  }
  const publicDir = join(clientDir, 'public');
  if (existsSync(publicDir)) {
    cpSync(publicDir, distDir, { recursive: true });
  }
  const uiSrcDir = join(clientDir, 'src', 'ui');
  if (existsSync(uiSrcDir)) {
    const uiDistDir = join(distDir, 'ui');
    mkdirSync(uiDistDir, { recursive: true });
    for (const entry of readdirSync(uiSrcDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.css')) {
        cpSync(join(uiSrcDir, entry.name), join(uiDistDir, entry.name));
      }
    }
  }
  const sharedDist = join(repoRoot, 'shared', 'dist');
  if (existsSync(sharedDist)) {
    const vendorShared = join(distDir, 'vendor', '@rpg', 'shared');
    mkdirSync(vendorShared, { recursive: true });
    cpSync(sharedDist, vendorShared, { recursive: true });
  }
  const ghostDist = join(repoRoot, 'ghost', 'dist');
  if (existsSync(ghostDist)) {
    const vendorGhost = join(distDir, 'vendor', '@rpg', 'ghost');
    mkdirSync(vendorGhost, { recursive: true });
    cpSync(ghostDist, vendorGhost, { recursive: true });
  }
}

const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const targetArg = args.find((arg) => !arg.startsWith('--'));
if (!targetArg) {
  console.error('Usage: node shared/scripts/build-ts.mjs <workspaceDir> [--check]');
  process.exit(1);
}

const workspaceDir = resolve(process.cwd(), targetArg);
const repoRoot = resolve(dirname(new URL(import.meta.url).pathname), '..', '..');
const srcDir = join(workspaceDir, 'src');
const distDir = join(workspaceDir, 'dist');

if (!checkOnly) {
  ensureWorkspaceSymlinks(repoRoot);
}

const files = [];
collectTsFiles(srcDir, files);

for (const file of files) {
  const source = readFileSync(file, 'utf8');
  const stripped = stripTypeScriptTypes(source, { mode: 'strip' });
  const emitted = rewriteTsImportSpecifiers(stripped);
  if (!checkOnly) {
    const rel = relative(srcDir, file);
    const outFile = join(distDir, rel.slice(0, -3) + '.js');
    mkdirSync(dirname(outFile), { recursive: true });
    writeFileSync(outFile, emitted, 'utf8');
  }
}

if (!checkOnly && basename(workspaceDir) === 'client') {
  copyClientAssets(repoRoot, workspaceDir, distDir);
}

console.log(
  `${checkOnly ? 'CHECKED' : 'BUILT'} ${basename(workspaceDir)} (${files.length} files)`,
);
