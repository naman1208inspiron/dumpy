import fs from 'node:fs';
// The names in an APK exactly as Android sees them, read from the zip's own index.
export function names(apk) { const b = fs.readFileSync(apk), e = b.lastIndexOf(Buffer.from([80, 75, 5, 6])), out = []; let p = b.readUInt32LE(e + 16), n = b.readUInt16LE(e + 10); while (n--) { const l = b.readUInt16LE(p + 28); out.push(b.toString('utf8', p + 46, p + 46 + l)); p += 46 + l + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32); } return out; }
// Stops the build when the app could not open one of its own files.
export function inside(apk, wanted) { const all = new Set(names(apk)), bad = [...all].filter(n => n.includes('\\')), gone = wanted.filter(n => !all.has(n)); if (bad.length || gone.length || !all.has('classes.dex')) throw new Error(`The phone app would open to a black screen: ${bad.length} names with backslashes, ${gone.length} files missing (${bad[0] || gone[0] || 'classes.dex'})`); return all.size; }
