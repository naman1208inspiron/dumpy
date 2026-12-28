// Opens Photo Vault with a pretend phone and its own separate library, so nothing real is touched.
const { spawnSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), electron = require('electron');
const here = path.resolve(__dirname, '..'), s = path.join(here, 'sample'), make = path.join(__dirname, 'make-sample.js');
if (!fs.existsSync(path.join(s, 'phone'))) { console.log('Making a sample phone...'); spawnSync(process.execPath, [make], { stdio: 'inherit' }); }
spawnSync(electron, [here, ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, PHOTO_VAULT_HOME: path.join(s, 'home'), PHOTO_VAULT_ROOT: path.join(s, 'library'), PHOTO_VAULT_SAMPLE: path.join(s, 'phone') } });
