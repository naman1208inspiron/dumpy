const test = require('node:test'), assert = require('node:assert/strict');
const { Bridge, WpdAdapter } = require('../src/main/devices/wpd');
const fake = online => ['-e', `require('readline').createInterface({input:process.stdin}).on('line',l=>{const q=JSON.parse(l);if(q.cmd==='devices')console.log(JSON.stringify({id:q.id,ev:'done',devices:${online ? "[{id:'p'}]" : '[]'}}));if(q.cmd==='pull')setTimeout(()=>console.log(JSON.stringify({id:q.id,ev:'done',size:1})),1500)})`];
test('a hung call on an unplugged phone ends with DEVICE_GONE', async () => {
  const b = new Bridge(process.execPath, { args: fake(false), quietMs: 300 }); await assert.rejects(b.call('scan', { device: 'p' }), /DEVICE_GONE/); b.stop();
});
test('a slow call on a connected phone is left alone', async () => {
  const b = new Bridge(process.execPath, { args: fake(true), quietMs: 300 }); assert.equal((await b.call('pull', { device: 'p' })).size, 1); b.stop();
});
test('a group of deletions reports every file, also when the phone leaves', async () => {
  const src = last => ['-e', `require('readline').createInterface({input:process.stdin}).on('line',l=>{const q=JSON.parse(l),o=x=>console.log(JSON.stringify({id:q.id,...x}));if(q.cmd==='devices')o({ev:'done',devices:[]});if(q.cmd==='deleteMany'){q.files.slice(0,2).forEach((f,n)=>o({ev:'gone',n,status:f.uid}));${last}}})`], parts = [1, 2, 3].map(n => ({ path: `x\\${n}.jpg`, size: n, uid: n === 2 ? 'changed' : 'deleted', mtime: '' }));
  for (const [last, gone] of [["o({ev:'gone',n:2,status:'missing'});o({ev:'done'})", false], ["o({ev:'error',message:'DEVICE_GONE'})", true]]) {
    const b = new Bridge(process.execPath, { args: src(last), quietMs: 3000 }), got = [], a = new WpdAdapter(b, 'p').deleteBatch(parts, (p, s) => got.push([p.size, s]));
    if (gone) await assert.rejects(a, /DEVICE_GONE/); else await a; assert.deepEqual(got, [[1, 'deleted'], [2, 'changed'], ...(gone ? [] : [[3, 'missing']])]); b.stop();
  }
});
