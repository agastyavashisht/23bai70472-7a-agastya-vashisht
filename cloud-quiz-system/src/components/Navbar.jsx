import { useContext, useEffect, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import { Link, useNavigate } from 'react-router-dom';
import { FiCommand, FiMoon, FiSun, FiLogOut, FiSearch, FiArrowRight, FiGrid, FiBookOpen, FiClipboard, FiBarChart2, FiTarget, FiUsers, FiMessageCircle, FiZap, FiX } from 'react-icons/fi';
import { auth } from '../firebase/firebase';
import { AuthContext } from '../context/AuthContext';
import { ThemeContext } from '../context/ThemeContext';
const student=[['Overview','/student',FiGrid],['Subjects','/student?view=subjects',FiBookOpen],['Quizzes','/student?view=tests',FiClipboard],['Analytics','/student?view=analytics',FiBarChart2],['Goals','/student?view=goals',FiTarget],['Study groups','/student?view=groups',FiUsers],['Ask teacher','/student?view=messages',FiMessageCircle]];
export default function Navbar(){
  const {role}=useContext(AuthContext),{darkMode,toggleDarkMode}=useContext(ThemeContext),navigate=useNavigate();
  const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[index,setIndex]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const input=useRef(null),trigger=useRef(null);
  const home=['student','teacher','admin'].includes(role)?'/'+role:'/';
  const items=role==='student'?student:role==='teacher'?[['Dashboard',home,FiGrid],['AI quiz generator','/teacher/ai-generator',FiZap],['Reports','/teacher/reports',FiBarChart2]]:[['Dashboard',home,FiGrid]];
  const results=items.filter(i=>i[0].toLowerCase().includes(query.toLowerCase()));
  function show(){setQuery('');setIndex(0);setOpen(true)}
  function close(){setOpen(false);trigger.current?.focus()}
  function choose(path){close();navigate(path)}
  useEffect(()=>{const onKey=e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setOpen(v=>!v);setQuery('');setIndex(0)}if(e.key==='Escape')setOpen(false)};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[]);
  useEffect(()=>{if(open)input.current?.focus()},[open]);
  async function logout(){setBusy(true);setError('');try{await signOut(auth);navigate('/')}catch{setError('Sign out failed. Please retry.')}finally{setBusy(false)}}
  return <header className="cq-nav rx-top"><div className="cq-nav-inner"><Link className="cq-brand" to={home}><span className="rx-brand-icon"><FiCommand/></span>CloudQuiz<span className="rx-brand-version">/ workspace</span></Link><button className="rx-launcher" ref={trigger} onClick={show}><FiSearch/><span>Search commands…</span><kbd>Ctrl K</kbd></button><div className="cq-nav-actions"><button className="cq-icon-button" aria-label={darkMode?'Light theme':'Dark theme'} onClick={toggleDarkMode}>{darkMode?<FiSun/>:<FiMoon/>}</button><button className="cq-icon-button" onClick={logout} disabled={busy} aria-label="Sign out"><FiLogOut/></button></div></div>{error&&<p className="cq-nav-error" role="alert">{error}</p>}
  {open&&<div className="rx-command-backdrop" onClick={close}><section className="rx-command" role="dialog" aria-modal="true" aria-label="Command palette" onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Tab'){e.preventDefault();input.current?.focus()}}}><div className="rx-command-input"><FiSearch/><input ref={input} placeholder="Search commands…" value={query} onChange={e=>{setQuery(e.target.value);setIndex(0)}} onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();setIndex(i=>Math.min(i+1,results.length-1))}if(e.key==='ArrowUp'){e.preventDefault();setIndex(i=>Math.max(i-1,0))}if(e.key==='Enter'&&results[index])choose(results[index][1]);if(e.key==='Escape')close()}}/><button onClick={close} aria-label="Close"><FiX/></button></div><div className="rx-command-list"><small>COMMANDS</small>{results.map(([label,path,Icon],i)=><button className={index===i?'active':''} key={path} onMouseEnter={()=>setIndex(i)} onClick={()=>choose(path)}><Icon/>{label}<FiArrowRight/></button>)}{!results.length&&<p>No matching commands.</p>}</div><footer><span>↑ ↓ Navigate</span><span>Enter Open</span><span>Esc Close</span></footer></section></div>}</header>;
}
