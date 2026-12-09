import { useState, useEffect, useContext, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FiGrid, FiBookOpen, FiClipboard, FiBarChart2, FiTarget, FiUsers, FiMessageCircle, FiSearch, FiArrowUpRight, FiArrowRight, FiClock, FiCheck, FiRefreshCw, FiZap, FiChevronRight, FiActivity } from 'react-icons/fi';
import { AuthContext } from '../../context/AuthContext';
import { getAllQuizzes, getStudentAttempts } from '../../services/quizService';
import { getAllSubjects } from '../../services/subjectService';
import Navbar from '../../components/Navbar';
import Goals from './Goals';
import StudyGroups from './StudyGroups';
import AskTeacher from './AskTeacher';

const tabs=[['home','Overview',FiGrid],['subjects','Subjects',FiBookOpen],['tests','Quizzes',FiClipboard],['analytics','Analytics',FiBarChart2],['goals','Goals',FiTarget],['groups','Study groups',FiUsers],['messages','Ask teacher',FiMessageCircle]];
const pct=a=>a?.total>0?Math.round(a.score/a.total*100):0;
const date=x=>x?new Date(x).toLocaleDateString(undefined,{month:'short',day:'numeric'}):'—';
const tones=['violet','blue','orange','mint'];
function Empty({text}) {return <div className="rx-empty"><FiClipboard/><p>{text}</p></div>}
function Metric({label,value,Icon}) {return <div className="rx-metric"><div><Icon/><span>{label}</span></div><strong>{value}</strong></div>}
function SubjectRow({subject,index,onClick}) {return <button className="rx-list-row" onClick={onClick}><span className={'rx-tile '+tones[index%4]}><FiBookOpen/></span><span className="rx-row-text"><strong>{subject.name}</strong><small>{subject.description||'Syllabus, quizzes and AI tutor'}</small></span><FiChevronRight className="rx-faint"/></button>}
function QuizRow({quiz,attempt,onStart}){const expired=quiz.deadline&&Date.now()>quiz.deadline;return <div className="rx-list-row"><span className={'rx-tile '+(attempt?'mint':'orange')}><FiClipboard/></span><span className="rx-row-text"><strong>{quiz.title}</strong><small>{quiz.topic||'Quiz'} · {quiz.duration} min{quiz.deadline?' · Due '+date(quiz.deadline):''}</small></span>{attempt&&<span className="rx-result">{pct(attempt)}%</span>}<button className="rx-small-btn" disabled={expired} onClick={onStart}>{expired?'Expired':attempt?'Retake':'Start'} {!expired&&<FiArrowRight/>}</button></div>}
export default function StudentDashboard(){
  const {currentUser}=useContext(AuthContext);
  const navigate=useNavigate(),[params,setParams]=useSearchParams();
  const tab=tabs.some(t=>t[0]===params.get('view'))?params.get('view'):'home';
  const setTab=t=>setParams(t==='home'?{}:{view:t});
  const [quizzes,setQuizzes]=useState([]),[subjects,setSubjects]=useState([]),[attempts,setAttempts]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[search,setSearch]=useState('');
  async function load(){if(!currentUser?.uid)return;setLoading(true);setError('');try{const [q,s,a]=await Promise.all([getAllQuizzes(),getAllSubjects(),getStudentAttempts(currentUser.uid)]);setQuizzes(q);setSubjects(s);setAttempts(a);}catch(e){setError(e.message||'Unable to load your workspace');}finally{setLoading(false)}}
  useEffect(()=>{load()},[currentUser?.uid]);
  useEffect(()=>{setSearch('')},[tab]);
  const ordered=useMemo(()=>[...attempts].sort((a,b)=>b.submittedAt-a.submittedAt),[attempts]);
  const attempted=new Set(ordered.map(a=>a.quizId)),pending=quizzes.filter(q=>!attempted.has(q.id)),available=pending.filter(q=>!q.deadline||Date.now()<q.deadline);
  const scores=ordered.filter(a=>a.total>0).map(pct),avg=scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length):0,passed=scores.filter(n=>n>=50).length;
  const stats=scores.length?{totalQuizzes:scores.length,avgScore:avg,bestScore:Math.max(...scores),passedQuizzes:passed,passRate:Math.round(passed/scores.length*100)}:null;
  const matches=(...v)=>v.join(' ').toLowerCase().includes(search.trim().toLowerCase());
  const goSubject=s=>navigate('/subject/'+s.id);
  const start=q=>navigate('/quiz/'+q.id);
  const title=tabs.find(t=>t[0]===tab)?.[1];
  const userLabel=currentUser?.displayName||currentUser?.email?.split('@')[0]||'Student';
  return <><Navbar/><div className="rx-shell">
    <aside className="rx-sidebar"><div className="rx-workspace-label"><span className="rx-avatar">{userLabel.slice(0,1).toUpperCase()}</span><div><strong>Personal workspace</strong><small>Student</small></div></div><span className="rx-side-label">WORKSPACE</span><nav aria-label="Student navigation">{tabs.slice(0,4).map(([id,label,Icon])=><button className={'rx-nav-item '+(id===tab?'selected':'')} key={id} aria-current={id===tab?'page':undefined} onClick={()=>setTab(id)}><Icon/>{label}{id==='tests'&&available.length>0&&<span>{available.length}</span>}</button>)}</nav><span className="rx-side-label">LEARNING</span><nav>{tabs.slice(4).map(([id,label,Icon])=><button className={'rx-nav-item '+(id===tab?'selected':'')} key={id} aria-current={id===tab?'page':undefined} onClick={()=>setTab(id)}><Icon/>{label}</button>)}</nav><div className="rx-side-footer"><FiZap/> CloudQuiz workspace <span>v2</span></div></aside>
    <main className="rx-main"><div className="rx-crumb"><span>Workspace</span><FiChevronRight/><strong>{title}</strong><button onClick={load} disabled={loading} className="rx-quiet" aria-label="Refresh workspace"><FiRefreshCw/></button></div>
      <header className="rx-page-heading"><div><h1>{tab==='home'?'Overview':title}</h1><p>{tab==='home'?'Your learning activity, courses and next steps.':{subjects:'Browse your course material.',tests:'Manage your available and completed quizzes.',analytics:'Review performance across your attempts.',goals:'Set and track your learning goals.',groups:'Learn together.',messages:'Connect with your teachers.'}[tab]}</p></div>{['home','subjects','tests'].includes(tab)&&<button className="rx-action" onClick={()=>setTab(tab==='tests'?'subjects':'tests')}><FiZap/>{tab==='tests'?'Browse subjects':'Find a quiz'}<FiArrowRight/></button>}</header>
      {error&&<div className="rx-error" role="alert">{error}<button onClick={load}>Retry</button></div>}
      {loading&&['home','subjects','tests','analytics'].includes(tab)?<div className="rx-empty" role="status">Loading workspace…</div>:<>
      {tab==='home'&&<><div className="rx-metrics"><Metric label="Subjects" value={subjects.length} Icon={FiBookOpen}/><Metric label="Completed attempts" value={attempts.length} Icon={FiCheck}/><Metric label="Average score" value={scores.length?avg+'%':'—'} Icon={FiActivity}/><Metric label="Available quizzes" value={available.length} Icon={FiClipboard}/></div>
      <div className="rx-overview-grid"><section className="rx-panel"><div className="rx-panel-head"><div><h2>Performance</h2><p>Latest quiz attempts</p></div><button className="rx-quiet" onClick={()=>setTab('analytics')}>View analytics <FiArrowUpRight/></button></div>{scores.length?<div className="rx-chart"><div className="rx-chart-axis"><span>100%</span><span>50%</span><span>0%</span></div><div className="rx-chart-bars">{ordered.filter(a=>a.total>0).slice(0,8).reverse().map(a=><div key={a.id} title={pct(a)+'%'}><span>{pct(a)}%</span><i style={{height:Math.max(2,pct(a))+'%'}}/><small>{date(a.submittedAt)}</small></div>)}</div></div>:<Empty text="Complete a quiz to see your performance."/>}</section>
      <section className="rx-panel"><div className="rx-panel-head"><div><h2>Up next</h2><p>Available quizzes</p></div><button className="rx-quiet" onClick={()=>setTab('tests')}><FiArrowUpRight/></button></div>{available.length?available.slice(0,3).map(q=><QuizRow key={q.id} quiz={q} onStart={()=>start(q)}/>):<Empty text="You're all caught up."/>}</section></div>
      <section className="rx-panel"><div className="rx-panel-head"><div><h2>Your subjects</h2><p>Open a course to study or ask the AI tutor</p></div><button className="rx-quiet" onClick={()=>setTab('subjects')}>All subjects <FiArrowRight/></button></div>{subjects.length?subjects.slice(0,5).map((s,i)=><SubjectRow key={s.id} subject={s} index={i} onClick={()=>goSubject(s)}/>):<Empty text="No subjects have been added yet."/>}</section>
      <section className="rx-panel"><div className="rx-panel-head"><h2>Recent activity</h2></div>{ordered.length?ordered.slice(0,5).map(a=><div className="rx-list-row" key={a.id}><span className="rx-tile mint"><FiCheck/></span><span className="rx-row-text"><strong>{quizzes.find(q=>q.id===a.quizId)?.title||'Quiz'}</strong><small>{date(a.submittedAt)}</small></span><span className="rx-result">{pct(a)}%</span></div>):<Empty text="Your completed quizzes will appear here."/>}</section></>}
      {['subjects','tests'].includes(tab)&&<><label className="rx-search"><FiSearch/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={'Search '+title.toLowerCase()+'…'}/></label>{tab==='subjects'?<section className="rx-panel">{subjects.filter(s=>matches(s.name,s.description)).map((s,i)=><SubjectRow key={s.id} subject={s} index={i} onClick={()=>goSubject(s)}/>)}{!subjects.some(s=>matches(s.name,s.description))&&<Empty text="No matching subjects."/>}</section>:<>{[['Available & pending',pending],['Completed',quizzes.filter(q=>attempted.has(q.id))]].map(([label,list])=><section className="rx-panel" key={label}><div className="rx-panel-head"><h2>{label}</h2></div>{list.filter(q=>matches(q.title,q.topic)).map(q=><QuizRow key={q.id} quiz={q} attempt={ordered.find(a=>a.quizId===q.id)} onStart={()=>start(q)}/>)}{!list.some(q=>matches(q.title,q.topic))&&<Empty text="No matching quizzes."/>}</section>)}</>}</>}
      {tab==='analytics'&&<><div className="rx-metrics"><Metric label="Attempts" value={attempts.length} Icon={FiClipboard}/><Metric label="Average score" value={scores.length?avg+'%':'—'} Icon={FiActivity}/><Metric label="Best score" value={scores.length?Math.max(...scores)+'%':'—'} Icon={FiTarget}/><Metric label="Pass rate" value={stats?stats.passRate+'%':'—'} Icon={FiCheck}/></div><section className="rx-panel"><div className="rx-panel-head"><h2>Attempt history</h2></div>{ordered.length?ordered.map(a=><div className="rx-list-row" key={a.id}><span className="rx-tile mint"><FiCheck/></span><span className="rx-row-text"><strong>{quizzes.find(q=>q.id===a.quizId)?.title||'Quiz'}</strong><small>{date(a.submittedAt)}</small></span><span>{a.score}/{a.total}</span><span className="rx-result">{pct(a)}%</span></div>):<Empty text="No attempts yet."/>}</section></>}
      {tab==='goals'&&<Goals stats={stats} myAttempts={attempts}/>}
      {tab==='groups'&&<StudyGroups/>}
      {tab==='messages'&&<AskTeacher/>}
      </>}
      <footer className="rx-footer">CloudQuiz <span>Study smarter, one session at a time.</span></footer>
    </main></div></>;
}
