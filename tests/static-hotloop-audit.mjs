// made by alienGraphs | Static hot-loop, header, modularity, and security audit
import fs from 'node:fs';
import path from 'node:path';

// ===== CONFIGURATION =====
const ROOT = process.cwd();
const errors = [];

const LINE_LIMIT = 400;
const LINE_CHECK_DIRS = [
  'shared/src',
  'ghost/src',
  'server/src',
  'client/src',
  'infra',
  'tests',
];
const HEADER_CHECK_ROOTS = ['shared/src', 'ghost/src', 'server/src', 'client/src', 'tests'];
const ENUM_CHECK_DIRS = ['shared/src', 'ghost/src', 'server/src', 'client/src'];
const HOTLOOP_CHECK_DIRS = ['server/src/world', 'shared/src/math'];
const HOTLOOP_CHECK_FILES = [
  'shared/src/protocol/Codecs.ts',
  'shared/src/protocol/S2CCodecs.ts',
  'shared/src/protocol/Phase3Codecs.ts',
  'shared/src/protocol/Phase4Codecs.ts',
];
const HOTLOOP_BANNED = [
  'JSON.parse',
  'JSON.stringify',
  'Object.keys',
  'Object.values',
  'Object.entries',
  '.find(',
  'Map<string',
  'Record<string',
];
const CLIENT_BANNED = [
  'firebase/firestore',
  'setDoc',
  'updateDoc',
  'addDoc',
  'writeBatch',
];

const FOR_IN_RE = new RegExp('\\bfor\\s*\\([^)]*\\bin\\b');
const ENUM_RE = new RegExp('(^|\\s)enum\\s+[A-Za-z0-9_]+', 'm');

// ===== FILE WALKER =====
function walkFiles(relDir) {
  const full = path.join(ROOT, relDir);
  if (!fs.existsSync(full)) {
    return [];
  }
  const out = [];
  const entries = fs.readdirSync(full, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'vendor') {
      continue;
    }
    const relChild = path.join(relDir, entry.name).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      out.push(...walkFiles(relChild));
    } else {
      out.push(relChild);
    }
  }
  return out;
}

// ===== LINE LIMIT & CRLF CHECK =====
for (const dir of LINE_CHECK_DIRS) {
  for (const rel of walkFiles(dir)) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (content.includes('\r\n')) {
      errors.push(`CRLF_FOUND: ${rel} contains Windows CRLF line endings`);
    }
    const lines = content.split('\n');
    if (lines.length > LINE_LIMIT) {
      errors.push(`LINE_LIMIT: ${rel} has ${lines.length} lines (max ${LINE_LIMIT})`);
    }
  }
}

// ===== ALIENGRAPHS HEADER CHECK =====
for (const root of HEADER_CHECK_ROOTS) {
  for (const rel of walkFiles(root)) {
    const ext = path.extname(rel);
    if (ext !== '.ts' && ext !== '.js' && ext !== '.mjs' && ext !== '.css') {
      continue;
    }
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const firstLine = (content.split('\n')[0] ?? '').trim();
    if (ext === '.css') {
      if (!firstLine.startsWith('/* made by alienGraphs')) {
        errors.push(`HEADER_MISSING: ${rel} must start with "/* made by alienGraphs | ... */"`);
      }
    } else if (!firstLine.startsWith('// made by alienGraphs')) {
      errors.push(`HEADER_MISSING: ${rel} must start with "// made by alienGraphs | ..."`);
    }
  }
}

// ===== ENUM & DATAVIEW CHECKS =====
for (const dir of ENUM_CHECK_DIRS) {
  for (const rel of walkFiles(dir)) {
    if (!rel.endsWith('.ts')) {
      continue;
    }
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (ENUM_RE.test(content)) {
      errors.push(`ENUM_BANNED: ${rel} contains enum declaration`);
    }
  }
}

for (const root of ['shared/src', 'ghost/src', 'server/src', 'client/src']) {
  for (const rel of walkFiles(root)) {
    if (!rel.endsWith('.ts')) {
      continue;
    }
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (content.includes('new DataView(') && rel !== 'shared/src/protocol/BinaryView.ts') {
      errors.push(`DATAVIEW_BANNED: ${rel} calls new DataView( outside BinaryView.ts`);
    }
  }
}

// ===== HOT-LOOP & CLIENT FIRESTORE CHECKS =====
const hotloopFiles = [...HOTLOOP_CHECK_FILES];
for (const dir of HOTLOOP_CHECK_DIRS) {
  hotloopFiles.push(...walkFiles(dir).filter((f) => f.endsWith('.ts')));
}
for (const rel of hotloopFiles) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    continue;
  }
  const content = fs.readFileSync(full, 'utf8');
  for (const token of HOTLOOP_BANNED) {
    if (content.includes(token)) {
      errors.push(`HOTLOOP_BANNED: ${rel} contains ${token}`);
    }
  }
  if (FOR_IN_RE.test(content)) {
    errors.push(`HOTLOOP_BANNED: ${rel} contains for...in loop`);
  }
}

for (const rel of walkFiles('client/src')) {
  if (!rel.endsWith('.ts')) {
    continue;
  }
  const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  for (const token of CLIENT_BANNED) {
    if (content.includes(token)) {
      errors.push(`CLIENT_FIRESTORE_BANNED: ${rel} contains ${token}`);
    }
  }
}

// ===== INFRA INVARIANTS =====
const yamlPath = path.join(ROOT, 'infra/cloudrun.service.yaml');
const yamlText = fs.readFileSync(yamlPath, 'utf8');
const requiredYaml = [
  'minScale: "0"',
  'maxScale: "1"',
  'containerConcurrency: 1000',
  'timeoutSeconds: 3600',
  'cpu-throttling: "true"',
];
for (const req of requiredYaml) {
  if (!yamlText.includes(req)) {
    errors.push(`CLOUDRUN_YAML: missing "${req}"`);
  }
}

const rulesPath = path.join(ROOT, 'infra/firestore.rules');
const rulesText = fs.readFileSync(rulesPath, 'utf8');
for (const matchPath of ['/characters/{uid}', '/drops/{dropId}', '/{document=**}']) {
  if (!rulesText.includes(matchPath)) {
    errors.push(`FIRESTORE_RULES: missing match block ${matchPath}`);
  }
}
if (!rulesText.includes('allow write: if false;')) {
  errors.push('FIRESTORE_RULES: missing allow write: if false;');
}

if (errors.length > 0) {
  for (const err of errors) {
    console.error(err);
  }
  process.exit(1);
}

console.log('STATIC_HOTLOOP_AUDIT: PASS (0 violations)');
