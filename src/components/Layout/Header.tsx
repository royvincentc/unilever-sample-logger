import { Wifi, WifiOff } from 'lucide-react';
import { motion } from 'framer-motion';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { spring } from '../../design/motion';
// Theme props are still passed by older pages; Nocturne is dark only, so they are ignored.
interface HeaderProps { theme?:'light'|'dark'|'system'; onSetTheme?:(theme:'light'|'dark'|'system')=>void; title?:string; }
export default function Header({title}:HeaderProps) {
  const online=useOnlineStatus();
  return <header className="lab-header"><div className="lab-header-title"><img src="/unilever-logo.png" alt="Unilever"/><div><h2>{title||'Dashboard'}</h2></div></div><div className="lab-header-tools"><span className={`lab-network ${online?'':'offline'}`}><motion.span key={String(online)} className="lab-network-icon" initial={{scale:.6,opacity:0}} animate={{scale:1,opacity:1}} transition={spring.snap}>{online?<Wifi size={14}/>:<WifiOff size={14}/>}</motion.span><span>{online?'Connected':'Offline'}</span></span></div></header>;
}
