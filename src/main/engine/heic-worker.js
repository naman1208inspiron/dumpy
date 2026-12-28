// HEIC decoding is slow and CPU-bound, so it runs away from the main thread.
const { parentPort } = require('node:worker_threads');
const fs = require('node:fs');
const decode = require('heic-decode');
const sharp = require('sharp');
parentPort.on('message', async ({ id, src, dest }) => {
  try {
    const { width, height, data } = await decode({ buffer: fs.readFileSync(src) });
    await sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width, height, channels: 4 } })
      .resize(3000, 3000, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toFile(dest);
    parentPort.postMessage({ id, width, height });
  } catch (e) { parentPort.postMessage({ id, error: String(e && e.message || e) }); }
});
