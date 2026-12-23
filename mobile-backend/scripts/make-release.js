// npm run release  ->  builds dist, then makes  release/mobile-api-dist-<date>.zip
// The zip holds ONLY: dist/  package.json  package-lock.json   (never .env, logs or .cache)
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.resolve(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));
const pad = (n) => String(n).padStart(2, '0');
const now = new Date();
const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;

if (!fs.existsSync(path.join(root, 'dist', 'main.js'))) {
  console.error('dist/main.js not found - run "npm run build" first.');
  process.exit(1);
}
// the running API shows this in /api/health, so you can see which build is live
fs.writeFileSync(path.join(root, 'dist', 'build-info.json'), JSON.stringify({ version: pkg.version, builtAt: now.toISOString() }, null, 2));

// ---- list the files to pack ----
const files = [];
const walk = (dir) => {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    fs.statSync(full).isDirectory() ? walk(full) : files.push(full);
  }
};
walk(path.join(root, 'dist'));
for (const f of ['package.json', 'package-lock.json']) if (fs.existsSync(path.join(root, f))) files.push(path.join(root, f));

// ---- minimal zip writer (deflate, forward slashes, opens with Windows Expand-Archive / 7-Zip / unzip) ----
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const dos = (d) => ({
  time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
  date: (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()),
});

const parts = [];
const central = [];
let offset = 0;
for (const file of files) {
  const name = path.relative(root, file).split(path.sep).join('/');
  const nameBuf = Buffer.from(name, 'utf8');
  const data = fs.readFileSync(file);
  const comp = zlib.deflateRawSync(data, { level: 9 });
  const crc = crc32(data);
  const { time, date } = dos(fs.statSync(file).mtime);

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
  local.writeUInt16LE(time, 10); local.writeUInt16LE(date, 12); local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
  parts.push(local, nameBuf, comp);

  const cd = Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0x0800, 8); cd.writeUInt16LE(8, 10);
  cd.writeUInt16LE(time, 12); cd.writeUInt16LE(date, 14); cd.writeUInt32LE(crc, 16);
  cd.writeUInt32LE(comp.length, 20); cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(nameBuf.length, 28);
  cd.writeUInt32LE(offset, 42);
  central.push(cd, nameBuf);
  offset += local.length + nameBuf.length + comp.length;
}
const cdBuf = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cdBuf.length, 12); end.writeUInt32LE(offset, 16);

fs.mkdirSync(path.join(root, 'release'), { recursive: true });
const out = path.join(root, 'release', `mobile-api-dist-${stamp}.zip`);
fs.writeFileSync(out, Buffer.concat([...parts, cdBuf, end]));
console.log(`\nRelease ready: ${path.relative(root, out)}  (${files.length} files, version ${pkg.version})`);
console.log('Send this zip to the server (Slack) and run update-dist.bat there.');
