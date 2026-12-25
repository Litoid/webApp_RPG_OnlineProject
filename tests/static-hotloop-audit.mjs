import fs from 'node:fs';
import path from 'node:path';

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
const COMMENT_CHECK_ROOTS = ['shared', 'ghost', 'server', 'client', 'tests'];
const COMMENT_EXTS = new Set(['.ts', '.js', '.mjs', '.css', '.html']);
const ENUM_CHECK_DIRS = ['shared/src', 'ghost/src', 'server/src', 'client/src'];
const HOTLOOP_CHECK_DIRS = ['server/src/world', 'shared/src/math'];
const HOTLOOP_CHECK_FILES = [
  'shared/src/protocol/Codecs.ts',
  'shared/src/protocol/S2CCodecs.ts',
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

const SLASH_SLASH = '/' + '/';
const SLASH_STAR = '/' + '*';
const STAR_SLASH = '*' + '/';
const HTML_COMMENT = '<' + '!--';
const FOR_IN_RE = new RegExp('\\bfor\\s*\\([^)]*\\bin\\b');
const ENUM_RE = new RegExp('(^|\\s)enum\\s+[A-Za-z0-9_]+', 'm');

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

function hasDisallowedSlashSlash(line) {
  const idx = line.indexOf(SLASH_SLASH);
  if (idx === -1) {
    return false;
  }
  if (idx > 0 && line[idx - 1] === ':') {
    return false;
  }
  const before = line.slice(0, idx);
  if (before.includes('replace(') || before.includes('RegExp(')) {
    return false;
  }
  return true;
}

for (const dir of LINE_CHECK_DIRS) {
  for (const rel of walkFiles(dir)) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const lines = content.split(/\r?\n/);
    if (lines.length > LINE_LIMIT) {
      errors.push(`LINE_LIMIT: ${rel} has ${lines.length} lines (max ${LINE_LIMIT})`);
    }
  }
}

for (const root of COMMENT_CHECK_ROOTS) {
  for (const rel of walkFiles(root)) {
    const ext = path.extname(rel);
    if (!COMMENT_EXTS.has(ext)) {
      continue;
    }
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (content.includes(SLASH_STAR) || content.includes(STAR_SLASH)) {
      errors.push(`COMMENT_BLOCK: ${rel} contains block comment marker`);
    }
    if (content.includes(HTML_COMMENT)) {
      errors.push(`COMMENT_HTML: ${rel} contains HTML comment marker`);
    }
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (hasDisallowedSlashSlash(lines[i])) {
        errors.push(`COMMENT_LINE: ${rel}:${i + 1} contains line comment marker`);
        break;
      }
    }
  }
}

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
