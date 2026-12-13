#!/usr/bin/env node
/**
 * Jikeyan Scholar — store packaging.
 *
 * Builds two clean, deterministic ZIP archives without external tooling:
 *   - jikeyan-scholar-extension-1.0.0-chrome-edge.zip
 *   - jikeyan-scholar-extension-1.0.0-firefox.zip
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

function zipEntry(name, data) {
  const nameBuf = Buffer.from(name, 'utf8');
  const crc = crc32(data);
  let method = 8;
  let compressed = zlib.deflateRawSync(data, { level: 9 });
  if (compressed.length >= data.length) {
    method = 0;
    compressed = data;
  }

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6);
  local.writeUInt16LE(method, 8);
  local.writeUInt16LE(DOS_TIME, 10);
  local.writeUInt16LE(DOS_DATE, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  local.writeUInt16LE(0, 28);

  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(method, 10);
  central.writeUInt16LE(DOS_TIME, 12);
  central.writeUInt16LE(DOS_DATE, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(compressed.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt16LE(0, 30);
  central.writeUInt16LE(0, 32);
  central.writeUInt16LE(0, 34);
  central.writeUInt16LE(0, 36);
  central.writeUInt32LE((0o100644 << 16) >>> 0, 38);
  central.writeUInt32LE(0, 42);

  return {
    name: nameBuf,
    local: Buffer.concat([local, nameBuf, compressed]),
    central: Buffer.concat([central, nameBuf]),
    compressedLength: compressed.length
  };
}

/** Creates a ZIP buffer from [{ name, data }] entries. */
export function createZip(files) {
  const entries = files.map((file) => zipEntry(file.name, Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data)));
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const entry of entries) {
    localParts.push(entry.local);
    const central = Buffer.from(entry.central);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central);
    offset += entry.local.length;
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

export function readZipEntries(buffer) {
  const eocdIndex = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocdIndex < 0) throw new Error('Not a ZIP archive');
  const count = buffer.readUInt16LE(eocdIndex + 10);
  let pointer = buffer.readUInt32LE(eocdIndex + 16);
  const entries = [];
  for (let i = 0; i < count; i += 1) {
    if (buffer.readUInt32LE(pointer) !== 0x02014b50) throw new Error('Corrupt central directory');
    const method = buffer.readUInt16LE(pointer + 10);
    const crc = buffer.readUInt32LE(pointer + 16);
    const compressedSize = buffer.readUInt32LE(pointer + 20);
    const size = buffer.readUInt32LE(pointer + 24);
    const nameLength = buffer.readUInt16LE(pointer + 28);
    const extraLength = buffer.readUInt16LE(pointer + 30);
    const commentLength = buffer.readUInt16LE(pointer + 32);
    const localOffset = buffer.readUInt32LE(pointer + 42);
    const name = buffer.toString('utf8', pointer + 46, pointer + 46 + nameLength);

    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
    const data = method === 0 ? compressed : zlib.inflateRawSync(compressed);

    if (data.length !== size) throw new Error(`Size mismatch for ${name}`);
    if (crc32(data) !== crc) throw new Error(`CRC mismatch for ${name}`);

    entries.push({ name, size, compressedSize, method, data });
    pointer += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else out.push(full);
  }
  return out;
}

function commonFiles() {
  const files = [];
  for (const icon of walk(path.join(ROOT, 'icons'))) {
    files.push({ name: `icons/${path.relative(path.join(ROOT, 'icons'), icon)}`, data: fs.readFileSync(icon) });
  }
  for (const source of walk(path.join(ROOT, 'src'))) {
    files.push({ name: `src/${path.relative(path.join(ROOT, 'src'), source)}`, data: fs.readFileSync(source) });
  }
  for (const doc of ['LICENSE', 'PRIVACY.md']) {
    const file = path.join(ROOT, doc);
    if (fs.existsSync(file)) files.push({ name: doc, data: fs.readFileSync(file) });
  }
  return files;
}

function sortEntries(files) {
  const priority = (name) => (name === 'manifest.json' ? 0 : name.startsWith('icons/') ? 1 : name.startsWith('src/') ? 2 : 3);
  return files
    .map((file) => ({ ...file, name: file.name.split(path.sep).join('/') }))
    .sort((a, b) => priority(a.name) - priority(b.name) || a.name.localeCompare(b.name));
}

export function buildPackage(browser = 'chrome', outDir = path.join(ROOT, 'dist')) {
  const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  const isFirefox = browser === 'firefox';
  const manifestSource = isFirefox ? 'manifest.firefox.json' : 'manifest.json';
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, manifestSource), 'utf8'));

  const files = sortEntries([
    { name: 'manifest.json', data: Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`) },
    ...commonFiles()
  ]);

  const zip = createZip(files);
  fs.mkdirSync(outDir, { recursive: true });
  const suffix = isFirefox ? 'firefox' : 'chrome-edge';
  const file = path.join(outDir, `jikeyan-scholar-extension-${version}-${suffix}.zip`);
  fs.writeFileSync(file, zip);
  return { browser, file, bytes: zip.length, entries: files.length, version };
}

export function buildAll(outDir = path.join(ROOT, 'dist')) {
  return [buildPackage('chrome', outDir), buildPackage('firefox', outDir)];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const builds = buildAll();
  for (const build of builds) {
    const entries = readZipEntries(fs.readFileSync(build.file));
    const total = entries.reduce((sum, entry) => sum + entry.size, 0);
    process.stdout.write(
      `${path.relative(ROOT, build.file)} — ${entries.length} files, ${(build.bytes / 1024).toFixed(1)} KiB zip, ${(total / 1024).toFixed(1)} KiB unpacked\n`
    );
  }
}
