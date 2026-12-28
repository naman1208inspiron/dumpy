import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
const web = new URL('../web/', import.meta.url), read = f => fs.readFileSync(new URL(f, web), 'utf8');
test('every file kept for offline use exists, and no script or style is forgotten', () => {
  const kept = [...read('sw.js').match(/FILES = \[([^\]]+)/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]); for (const f of kept) if (f !== './') assert.ok(fs.existsSync(new URL(f, web)), f);
  for (const f of fs.readdirSync(new URL('js/', web))) assert.ok(kept.includes('js/' + f), f);
});
test('the app never refers to an outside address', () => { for (const f of ['index.html', 'app.css', ...fs.readdirSync(new URL('js/', web)).map(f => 'js/' + f)]) assert.doesNotMatch(read(f).replaceAll('http://www.w3.org', ''), /https?:\/\/[a-z]/, f); });
test('the Android app asks for no internet access', () => assert.doesNotMatch(fs.readFileSync(new URL('../android/AndroidManifest.xml', import.meta.url), 'utf8'), /permission\.INTERNET/));
