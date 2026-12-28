import { useEffect, useRef, useState } from 'react';
import { read } from '../../src/ui/qr.js';

/** The camera, looking for the code on the laptop's screen. Pictures are read here and never kept. */
export function Scan({ onCode, onBack }) {
  const v = useRef(), [bad, setBad] = useState(''), done = useRef(false);
  useEffect(() => {
    let on = true, stream, t; const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    const look = () => { if (!on) return; const e = v.current; if (e?.videoWidth) { const s = Math.min(e.videoWidth, e.videoHeight), w = c.width = c.height = Math.min(520, s); g.drawImage(e, (e.videoWidth - s) / 2, (e.videoHeight - s) / 2, s, s, 0, 0, w, w); const d = g.getImageData(0, 0, w, w).data, a = new Uint8Array(w * w); for (let i = 0; i < a.length; i++) a[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10; const code = read(a, w, w); if (code && !done.current) { done.current = true; navigator.vibrate?.(30); return onCode(code); } } t = setTimeout(look, 90); };
    (async () => { try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } }); if (!on) return stream.getTracks().forEach(x => x.stop()); v.current.srcObject = stream; await v.current.play(); look(); } catch (e) { if (on) setBad(e.name === 'NotAllowedError' ? 'The camera is not allowed. You can type the code instead.' : 'The camera did not open. You can type the code instead.'); } })();
    return () => { on = false; clearTimeout(t); stream?.getTracks().forEach(x => x.stop()); };
  }, []);
  return <div className="scan"><video ref={v} muted playsInline /><i aria-hidden="true" /><p role="status">{bad || 'Point the camera at the square on your laptop'}</p><button className="big" onClick={onBack}>{bad ? 'Show the code to type' : 'Type the code instead'}</button></div>;
}
