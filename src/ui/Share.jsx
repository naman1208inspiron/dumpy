import { useEffect, useState } from 'react';
import { Dialog, Icon, call, files, num, size, thumb } from './lib.jsx';
import { A } from './rows.js';

// Sends photos, videos or finished posts to a chat on this laptop. `what` is { rows } from the library or { made: names }.
// The other program is opened with the files; the person picks the chat and presses send there.
export function Share({ what, onClose }) {
  const [apps, setApps] = useState(null), [busy, setBusy] = useState(''), [done, setDone] = useState(null), [bad, setBad] = useState(''), rows = what.rows || [], n = rows.length || what.made.length, bytes = rows.reduce((t, r) => t + r[A.size], 0);
  useEffect(() => { call('shareApps').then(setApps).catch(() => setApps({})); }, []);
  const go = async how => { setBusy(how); setBad(''); setDone(null); try { const r = await call('share', what.rows ? { ids: rows.map(r => r[A.id]) } : { made: what.made }, how); setDone({ how, ...r }); } catch { setBad('That did not work. Try Copy, then paste into the chat.'); } setBusy(''); };
  const name = done && { whatsapp: 'WhatsApp', telegram: 'Telegram' }[done.how], it = n === 1 ? 'it' : 'them';
  const say = !done ? '' : done.how === 'copy' ? `Copied. Press Ctrl V in any chat or folder to paste ${it}.` : done.next === 'paste' ? `${name} is opening${done.web ? ' in your browser' : ''}. Choose a chat there and press Ctrl V.` : done.how === 'telegram' ? 'Telegram is opening. Choose who to send to.' : done.how === 'more' ? 'Choose an app in the Windows window.' : '';
  const Big = ({ how, icon, title, hint }) => <button className="share-app" disabled={!!busy || !apps} data-focus={how === 'whatsapp' || undefined} onClick={() => go(how)}><Icon n={icon} s={30} /><b>{title}</b><small>{hint}</small></button>;
  return <Dialog title={rows.length ? `Share ${files(n)}` : n === 1 ? 'Saved. Share it?' : `Saved ${num(n)} pictures. Share them?`} onClose={onClose}>
    {rows.length > 0 && <div className="share-peek">{rows.slice(0, 6).map(r => <img key={r[A.id]} src={thumb(r[A.id])} alt="" draggable="false" />)}{n > 6 && <span>+{num(n - 6)}</span>}<small>{size(bytes)}</small></div>}
    <div className="share-apps"><Big how="whatsapp" icon="chat" title="WhatsApp" hint={apps && !apps.whatsapp ? 'In your browser' : 'Choose a chat and paste'} /><Big how="telegram" icon="plane" title="Telegram" hint={apps && !apps.telegram ? 'In your browser' : 'Choose a chat'} /></div>
    <div className="share-more"><button className="btn" disabled={!!busy} onClick={() => go('copy')}><Icon n="album" s={18} />Copy</button><button className="btn" disabled={!!busy} onClick={() => go('more')}><Icon n="share" s={18} />Other apps</button><button className="btn" disabled={!!busy} onClick={() => go('show')}><Icon n="folder" s={18} />Show in folder</button></div>
    <p className="share-say" role="status">{bad || say || (n > 100 ? 'Chats may only take part of a set this big. Up to 100 at a time works best.' : 'The full files are sent, with the date and place saved in them.')}</p></Dialog>;
}
