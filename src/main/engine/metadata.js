const fsp = require('node:fs/promises');
const path = require('node:path');
const exifr = require('exifr');
const sharp = require('sharp');
const { fmt } = require('./dates');

sharp.cache(false);
const VIDEO = new Set(['.mp4', '.mov', '.m4v', '.3gp', '.mkv', '.webm', '.avi']);
const PHOTO = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.heic', '.heif', '.avif', '.dng', '.tif', '.tiff']);
const ext = n => path.extname(n).toLowerCase();
const kindOf = n => VIDEO.has(ext(n)) ? 'video' : PHOTO.has(ext(n)) ? 'photo' : null;
const isHeic = n => ['.heic', '.heif'].includes(ext(n));

// Reads capture time, length and frame size straight from the MP4/MOV header.
async function readMp4(file) {
  const out = {};
  const fh = await fsp.open(file, 'r');
  try {
    const { size } = await fh.stat();
    const read = async (pos, len) => { const b = Buffer.alloc(len); const { bytesRead } = await fh.read(b, 0, len, pos); return b.subarray(0, bytesRead); };
    const walk = async (pos, end, depth) => {
      for (let guard = 0; pos + 8 <= end && guard < 500; guard++) {
        const h = await read(pos, 16); if (h.length < 8) return;
        let len = h.readUInt32BE(0), head = 8; const type = h.toString('latin1', 4, 8);
        if (len === 1 && h.length === 16) { len = Number(h.readBigUInt64BE(8)); head = 16; } else if (len === 0) len = end - pos;
        if (len < head) return;
        if (type === 'moov' || type === 'trak') await walk(pos + head, Math.min(end, pos + len), depth + 1);
        else if (type === 'mvhd') {
          const b = await read(pos + head, 36); const v1 = b[0] === 1;
          const created = v1 ? Number(b.readBigUInt64BE(4)) : b.readUInt32BE(4);
          const scale = b.readUInt32BE(v1 ? 20 : 12), dur = v1 ? Number(b.readBigUInt64BE(24)) : b.readUInt32BE(16);
          if (scale) out.duration = dur / scale;
          const ms = (created - 2082844800) * 1000; // MP4 counts seconds from 1904, in UTC
          if (ms > Date.UTC(1995, 0, 1)) out.taken = fmt(new Date(ms));
        } else if (type === 'tkhd') {
          const b = await read(pos + head, 96); const o = b[0] === 1 ? 52 : 40;
          if (b.length >= o + 44) {
            const w = b.readUInt32BE(o + 36) / 65536, hh = b.readUInt32BE(o + 40) / 65536;
            const turned = b.readInt32BE(o) === 0 && b.readInt32BE(o + 4) !== 0;
            if (w && hh && !out.width) { out.width = Math.round(turned ? hh : w); out.height = Math.round(turned ? w : hh); }
          }
        }
        pos += len;
      }
    };
    await walk(0, size, 0);
  } catch { /* unreadable header: fall back to filename and file date */ } finally { await fh.close(); }
  return out;
}

async function readHead(file, max = 64 << 20) {
  const fh = await fsp.open(file, 'r');
  try { const { size } = await fh.stat(); const b = Buffer.alloc(Math.min(size, max)); await fh.read(b, 0, b.length, 0); return b; } finally { await fh.close(); }
}

async function readMeta(file, name) {
  if (kindOf(name) === 'video') return readMp4(file);
  const out = {};
  try {
    // Pass bytes, not a path: exifr leaves its own file handles open.
    const x = await exifr.parse(await readHead(file), { tiff: true, exif: true, gps: true, reviveValues: false, translateValues: false,
      pick: ['DateTimeOriginal', 'CreateDate', 'Make', 'Model', 'Orientation', 'ExifImageWidth', 'ExifImageHeight', 'GPSLatitude', 'GPSLongitude', 'GPSLatitudeRef', 'GPSLongitudeRef'] });
    if (x) {
      out.taken = x.DateTimeOriginal || x.CreateDate;
      out.camera = [x.Make, x.Model].filter(Boolean).map(s => String(s).trim()).filter((s, i, a) => i || !a[1] || !a[1].toLowerCase().startsWith(s.toLowerCase())).join(' ') || null;
      if (Number.isFinite(x.latitude) && Number.isFinite(x.longitude)) { out.lat = x.latitude; out.lon = x.longitude; }
      if (x.ExifImageWidth && x.ExifImageHeight) {
        const turned = x.Orientation >= 5 && !isHeic(name);
        out.width = turned ? x.ExifImageHeight : x.ExifImageWidth; out.height = turned ? x.ExifImageWidth : x.ExifImageHeight;
      }
    }
  } catch { /* no EXIF */ }
  if (!isHeic(name)) try {
    const m = await sharp(file).metadata();
    const turned = m.orientation >= 5;
    out.width = turned ? m.height : m.width; out.height = turned ? m.width : m.height;
  } catch { /* sharp cannot read it; thumbnailer falls back to Windows */ }
  return out;
}
module.exports = { readMeta, readMp4, kindOf, isHeic, ext };
