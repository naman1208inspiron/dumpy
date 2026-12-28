import test from 'node:test'; import assert from 'node:assert/strict'; import { A } from '../src/ui/rows.js';
import { allTags, dateIn, guessDate, hasTag, suggest, tagsOf } from '../src/ui/tags.js';
const now = new Date(2026, 11, 25), row = (id, tags) => { const r = Array(20).fill(0); r[A.id] = id; r[A.thumb] = 1; r[A.tags] = tags; return r; };
test('a date is read from the usual ways to name a folder', () => {
  for (const [n, y, m] of [['2019', 2019, 0], ['Goa 2019', 2019, 0], ['2019-05 Goa', 2019, 5], ['2019_05_12 Goa', 2019, 5], ['20190512', 2019, 5], ['May 2019', 2019, 5], ['12 Sept 2018 wedding', 2018, 9], ['05-2019', 2019, 5], ['12.05.2019 Asha', 2019, 5], ['2019 Marching band', 2019, 0], ['Dad 1974', 1974, 0], ['2019 (2)', 2019, 0]]) assert.deepEqual(dateIn(n, now), { year: y, month: m }, n);
  for (const n of ['Goa', 'IMG 20', '1234567', '2999 plans', '100APPLE', '1080p', 'May', '']) assert.equal(dateIn(n, now), null, n);
});
test('folders inside each other are read together, the innermost year first', () => {
  const g = (...p) => { const d = guessDate(p, now); return d && [d.year, d.month]; };
  assert.deepEqual(g('Family', '2019', 'May'), [2019, 5]); assert.deepEqual(g('2019', '05'), [2019, 5]); assert.deepEqual(g('2010-2020', 'Goa 2016', 'Best'), [2016, 0]); assert.equal(g('Family', 'Goa'), null); assert.deepEqual(g('2019', 'Maya'), [2019, 0]);
});
test('tags leave out the names nobody chose, and are found from the start of a word', () => {
  const rows = [row(1, 'Pictures\nGoa 2019\n100APPLE'), row(2, 'Pictures\nGoa 2019'), row(3, 'Asha wedding'), row(4, '')], t = allTags(rows); assert.deepEqual(tagsOf(rows[0]), ['Goa 2019']); assert.deepEqual(t.map(x => [x.name, x.n]), [['Goa 2019', 2], ['Asha wedding', 1]]);
  assert.equal(suggest(t, 'wed')[0].name, 'Asha wedding'); assert.equal(suggest(t, '').length, 2); assert.equal(suggest(t, 'goa', ['goa 2019']).length, 0); assert.ok(hasTag(rows[1], 'goa 2019')); assert.ok(!hasTag(rows[1], 'goa')); assert.ok(!hasTag(rows[3], 'Goa 2019'));
});
