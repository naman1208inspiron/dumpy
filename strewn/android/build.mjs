// Builds the APK with the plain SDK tools: aapt2, javac, d8, apksigner. No Gradle, nothing downloaded.
import { execFileSync } from 'node:child_process'; import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), sdk = process.env.ANDROID_HOME || path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk'), tools = path.join(sdk, 'build-tools', '36.0.0'), android = path.join(sdk, 'platforms', 'android-36', 'android.jar');
for (const f of [tools, android]) if (!fs.existsSync(f)) { console.error(`Missing ${f}. Install it with Android Studio's SDK Manager.`); process.exit(1); }
const out = path.join(here, 'build'), sign = path.join(here, 'signing'), run = (c, a, o = {}) => execFileSync(c, a, { stdio: ['ignore', 'inherit', 'inherit'], ...o }), jar = (j, main, a, o) => run('java', ['-cp', path.join(tools, 'lib', j), main, ...a], o);
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : path.join(d, e.name));
for (const d of ['gen', 'classes', 'dex', 'assets']) { fs.rmSync(path.join(out, d), { recursive: true, force: true }); fs.mkdirSync(path.join(out, d), { recursive: true }); }
fs.cpSync(path.join(here, '..', 'web'), path.join(out, 'assets', 'web'), { recursive: true, filter: f => !/(sw\.js|webmanifest)$/.test(f) });
run(path.join(tools, 'aapt2'), ['compile', '--dir', path.join(here, 'res'), '-o', path.join(out, 'res.zip')]);
run(path.join(tools, 'aapt2'), ['link', '-I', android, '--manifest', path.join(here, 'AndroidManifest.xml'), '--java', path.join(out, 'gen'), '-o', path.join(out, 'base.apk'), path.join(out, 'res.zip')]);
run('javac', ['-encoding', 'UTF-8', '-Xlint:all,-serial,-fallthrough,-deprecation,-options', '-source', '8', '-target', '8', '-bootclasspath', android, '-classpath', path.join(tools, 'core-lambda-stubs.jar'), '-d', path.join(out, 'classes'), ...walk(path.join(here, 'src')), ...walk(path.join(out, 'gen'))]);
jar('d8.jar', 'com.android.tools.r8.D8', ['--release', '--min-api', '30', '--lib', android, '--output', path.join(out, 'dex'), ...walk(path.join(out, 'classes'))]);
run(path.join(tools, 'aapt'), ['add', path.join(out, 'base.apk'), 'classes.dex'], { cwd: path.join(out, 'dex'), stdio: 'ignore' });
// Added by name with forward slashes: aapt2 on Windows writes backslashes, which Android cannot open.
const files = walk(path.join(out, 'assets')).map(f => 'assets/' + path.relative(path.join(out, 'assets'), f).replaceAll('\\', '/')); run(path.join(tools, 'aapt'), ['add', path.join(out, 'base.apk'), ...files], { cwd: out, stdio: 'ignore' });
const inside = execFileSync(path.join(tools, 'aapt'), ['list', path.join(out, 'base.apk')], { encoding: 'utf8' }).split(/\r?\n/); for (const f of files) if (!inside.includes(f)) throw new Error('Missing in the APK: ' + f);
run(path.join(tools, 'zipalign'), ['-f', '4', path.join(out, 'base.apk'), path.join(out, 'aligned.apk')]);
// Updates install over the old app only when signed with the same key, so keep the signing folder safe.
const store = path.join(sign, 'strewn.p12'), pass = path.join(sign, 'password.txt');
if (!fs.existsSync(store)) { fs.mkdirSync(sign, { recursive: true }); fs.writeFileSync(pass, crypto.randomBytes(18).toString('hex')); run('keytool', ['-genkeypair', '-keystore', store, '-storetype', 'PKCS12', '-storepass:file', pass, '-alias', 'app', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '12000', '-dname', 'CN=Strewn'], { stdio: 'ignore' }); }
const apk = path.join(out, 'Strewn.apk'); jar('apksigner.jar', 'com.android.apksigner.ApkSignerTool', ['sign', '--ks', store, '--ks-pass', `file:${pass}`, '--out', apk, path.join(out, 'aligned.apk')]);
jar('apksigner.jar', 'com.android.apksigner.ApkSignerTool', ['verify', '--verbose', apk], { stdio: ['ignore', 'ignore', 'inherit'] }); console.log(`${apk} ${(fs.statSync(apk).size / 1024).toFixed(0)} KB`);
