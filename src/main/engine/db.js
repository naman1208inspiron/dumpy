const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');

// Append-only list. Each entry upgrades the library by one version.
const MIGRATIONS = [`
CREATE TABLE profiles(id INTEGER PRIMARY KEY, name TEXT NOT NULL, folder TEXT NOT NULL UNIQUE);
INSERT INTO profiles VALUES(1,'Me','me');
CREATE TABLE sessions(id INTEGER PRIMARY KEY, profile_id INTEGER NOT NULL REFERENCES profiles(id), device TEXT, started_at TEXT, ended_at TEXT,
  status TEXT, copied INTEGER DEFAULT 0, duplicates INTEGER DEFAULT 0, failed INTEGER DEFAULT 0, bytes INTEGER DEFAULT 0);
CREATE TABLE media(id INTEGER PRIMARY KEY, profile_id INTEGER NOT NULL REFERENCES profiles(id), rel_path TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  kind TEXT NOT NULL, size INTEGER NOT NULL, hash TEXT NOT NULL, taken_at TEXT NOT NULL, date_source TEXT NOT NULL,
  width INTEGER, height INTEGER, duration REAL, lat REAL, lon REAL, camera TEXT, color TEXT, favorite INTEGER NOT NULL DEFAULT 0,
  live_of INTEGER REFERENCES media(id) ON DELETE SET NULL, thumb INTEGER NOT NULL DEFAULT 0,
  session_id INTEGER REFERENCES sessions(id), imported_at TEXT NOT NULL, trashed_at TEXT, phone_deleted_at TEXT, UNIQUE(profile_id,hash));
CREATE INDEX media_time ON media(profile_id, taken_at);
CREATE INDEX media_live ON media(live_of);
CREATE TABLE phone_items(profile_id INTEGER NOT NULL REFERENCES profiles(id), device TEXT NOT NULL, path TEXT NOT NULL, size INTEGER NOT NULL, mtime TEXT NOT NULL,
  media_id INTEGER REFERENCES media(id) ON DELETE SET NULL, deleted_at TEXT, PRIMARY KEY(profile_id, device, path));
CREATE INDEX phone_media ON phone_items(media_id);
CREATE TABLE albums(id INTEGER PRIMARY KEY, profile_id INTEGER NOT NULL REFERENCES profiles(id), name TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE album_media(album_id INTEGER REFERENCES albums(id) ON DELETE CASCADE, media_id INTEGER REFERENCES media(id) ON DELETE CASCADE, PRIMARY KEY(album_id, media_id));
CREATE TABLE cleanups(id INTEGER PRIMARY KEY, profile_id INTEGER NOT NULL, device TEXT, at TEXT, files INTEGER, bytes INTEGER);
CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT);
`,
// `shared` is 1 or 0 once a person has said whether their photos join everyone's, and empty until then.
// Several people on one laptop, and what each phone's automatic backup should do. Times are milliseconds.
`
ALTER TABLE profiles ADD COLUMN color TEXT;
ALTER TABLE profiles ADD COLUMN shared INTEGER;
UPDATE profiles SET shared=1;
CREATE TABLE phones(device TEXT PRIMARY KEY, profile_id INTEGER NOT NULL DEFAULT 1 REFERENCES profiles(id), name TEXT, os TEXT, plan TEXT,
  last_ok INTEGER, last_try INTEGER, error TEXT, copied INTEGER NOT NULL DEFAULT 0, waiting INTEGER, mark TEXT, seen INTEGER, warned INTEGER);
INSERT INTO phones(device) SELECT DISTINCT device FROM phone_items;
`,
// `proof` describes the laptop file (size, times, number on the disk) at the moment its whole content was last read and matched.
`
ALTER TABLE media ADD COLUMN proof TEXT;
ALTER TABLE media ADD COLUMN proved_at INTEGER;
`,
// 1 for a photo that stays in Photos but is never shown by itself: not on the globe, in stories, videos or the year.
`
ALTER TABLE media ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
`];

function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;');
  let v = db.prepare('PRAGMA user_version').get().user_version;
  if (v > MIGRATIONS.length) { db.close(); throw new Error('This library was made by a newer version of Dumpy.'); }
  // An existing library is copied before its first change, so an upgrade can always be undone.
  if (v > 0 && v < MIGRATIONS.length) { const keep = file.replace(/\.db$/, '') + `-before-v${MIGRATIONS.length}.db`; if (!fs.existsSync(keep)) db.prepare('VACUUM INTO ?').run(keep); }
  for (; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try { db.exec(MIGRATIONS[v]); db.exec(`PRAGMA user_version=${v + 1}`); db.exec('COMMIT'); }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  const cache = new Map();
  const st = sql => { let s = cache.get(sql); if (!s) cache.set(sql, s = db.prepare(sql)); return s; };
  return {
    raw: db,
    get: (sql, ...a) => st(sql).get(...a),
    all: (sql, ...a) => st(sql).all(...a),
    run: (sql, ...a) => st(sql).run(...a),
    tx(fn) { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } },
    close: () => db.close(),
  };
}
module.exports = { openDb, MIGRATIONS };
