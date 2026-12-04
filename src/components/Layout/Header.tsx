import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { MotionGlyph, type GlyphName } from '../MotionGlyph';
// Theme props are still passed by older pages; Nocturne is dark only, so they are ignored.
interface HeaderProps { theme?:'light'|'dark'|'system'; onSetTheme?:(theme:'light'|'dark'|'system')=>void; title?:string; }
const routeGlyphs: Record<string, GlyphName> = { home:'home', 'new sample':'new', queue:'queue', history:'history', 'live sheet':'live', logbook:'logbook', incubations:'incubation', reports:'reports', settings:'settings', calendar:'calendar', 'shared boards':'boards', 'shared drawings':'whiteboard' };
export default function Header({title}:HeaderProps) {
  const online=useOnlineStatus();
  const glyph=routeGlyphs[(title||'Home').toLowerCase()];
  return <header className="lab-header"><div className="lab-header-title"><span className="rail-orb topbar-orb" aria-hidden="true"/><span className="topbar-glyph" aria-hidden="true">{glyph&&<MotionGlyph name={glyph}/>}</span><h2>{title||'Home'}</h2></div><div className="lab-header-tools"><span role="status" className={`lab-network ${online?'':'offline'}`}>{online?'Online':'Offline'}</span><Link to="/new" className="topbar-primary"><Plus size={16} aria-hidden="true"/>New sample</Link></div></header>;
}
