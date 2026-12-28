import { A } from '../../src/ui/Gallery.jsx';
import { Icon, clock } from '../../src/ui/lib.jsx';

/** A small picture in a group that may be deleted: a tap changes its mind, the corner opens it whole. */
export const Tile = ({ r, onLook, children }) => <div className="tile">{children}<button className="see" aria-label={`See ${r[A.name]} full screen`} onClick={onLook}><Icon n={r[A.video] ? 'play' : 'expand'} s={14} fill={!!r[A.video]} />{r[A.video] ? clock(r[A.dur]) : ''}</button></div>;
