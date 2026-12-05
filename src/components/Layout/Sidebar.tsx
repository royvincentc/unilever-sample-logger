import { NavLink } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { spring } from '../../design/motion';
import type { LucideIcon } from 'lucide-react';
import { LayoutDashboard, PlusCircle, Clock, ListTodo, Settings, LogOut, FlaskConical, FileText, FileSpreadsheet, BookOpen, CalendarDays, ChevronLeft, ChevronRight, X, ShieldCheck } from 'lucide-react';
// Unlabelled last group is pushed to the bottom of the rail (see .rail-system in shell.css).
interface NavItem { to:string; icon:LucideIcon; label:string; cta?:boolean; }
const groups: { label?:string; items:NavItem[] }[] = [
  { label: 'Log', items: [{to:'/',icon:LayoutDashboard,label:'Home'},{to:'/new',icon:PlusCircle,label:'New sample',cta:true},{to:'/queue',icon:ListTodo,label:'Offline queue'}] },
  { label: 'Lab', items: [{to:'/incubation',icon:FlaskConical,label:'Incubations'},{to:'/calendar',icon:CalendarDays,label:'Calendar'},{to:'/history',icon:Clock,label:'History'}] },
  { label: 'Records', items: [{to:'/live',icon:FileSpreadsheet,label:'Live sheet'},{to:'/logbook',icon:BookOpen,label:'Logbook'},{to:'/results',icon:FileText,label:'Reports'}] },
  { label: 'Team', items: [{to:'/kanban',icon:ListTodo,label:'Shared boards'},{to:'/whiteboard',icon:FileText,label:'Whiteboard'}] },
  { label: undefined, items: [{to:'/settings',icon:Settings,label:'Settings'}] },
];
interface SidebarProps { onLogout:()=>void; queueCount:number; isCollapsed:boolean; onToggleCollapse:()=>void; isMobileOpen?:boolean; onMobileClose?:()=>void; }
export default function Sidebar({onLogout,queueCount,isCollapsed,onToggleCollapse,isMobileOpen,onMobileClose}:SidebarProps) {
  const [desktop, setDesktop] = useState(() => window.matchMedia('(min-width:1024px)').matches);
  const reduceMotion = useReducedMotion();
  const indicatorTransition = reduceMotion ? { duration: 0 } : spring.snap;
  useEffect(() => { const media=window.matchMedia('(min-width:1024px)'); const update=()=>setDesktop(media.matches); media.addEventListener('change',update); return ()=>media.removeEventListener('change',update); }, []);
  return <aside id="workspace-sidebar" inert={!desktop && !isMobileOpen ? true : undefined} className={`lab-sidebar ${isCollapsed ? 'collapsed' : ''} ${isMobileOpen ? 'mobile-open' : ''}`} aria-label="Workspace navigation" role={isMobileOpen ? 'dialog' : undefined} aria-modal={isMobileOpen || undefined}>
    <div className="lab-brand"><span className="rail-orb" aria-hidden="true" /><div><strong>Sample Logger</strong><span>Unilever QC micro</span></div></div>
    <button className="lab-sidebar-toggle" type="button" onClick={onToggleCollapse} aria-label={isCollapsed?'Expand sidebar':'Collapse sidebar'}>{isCollapsed?<ChevronRight size={16}/>:<ChevronLeft size={16}/>}</button>
    <button className="lab-mobile-close" type="button" onClick={onMobileClose} aria-label="Close navigation"><X size={20}/></button>
    <motion.nav layoutScroll aria-label="Main navigation">{groups.map(group=><div className={`lab-nav-group ${group.label ? '' : 'rail-system'}`} key={group.label ?? 'system'}>{group.label && <p>{group.label}</p>}{group.items.map(item=><NavLink to={item.to} end={item.to==='/'} key={item.to} onClick={()=>onMobileClose?.()} aria-label={item.label} title={isCollapsed?item.label:undefined} className={({isActive})=>`lab-nav-link ${isActive?'active':''} ${item.cta?'cta':''}`}>{({isActive})=><>{isActive && !item.cta && <motion.span layoutId="lab-nav-indicator" className="lab-nav-indicator" style={{borderRadius:10}} transition={indicatorTransition}/>}<item.icon size={19}/><span>{item.label}</span>{item.to==='/queue' && queueCount>0 && <motion.b key={queueCount} initial={{scale:.6}} animate={{scale:1}} transition={indicatorTransition}>{queueCount}</motion.b>}</>}</NavLink>)}</div>)}</motion.nav>
    <div className="lab-sidebar-footer"><div className="lab-workspace-badge"><ShieldCheck size={18}/><div><strong>QC microbiology</strong><span>Your connected workspace</span></div></div><button onClick={onLogout} className="lab-nav-link" type="button" aria-label="Sign out"><LogOut size={18}/><span>Sign out</span></button></div>
  </aside>;
}
