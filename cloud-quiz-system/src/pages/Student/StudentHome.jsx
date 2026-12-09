import { useNavigate } from 'react-router-dom';
import { FiBookOpen, FiArrowRight, FiCheckCircle, FiBarChart2, FiClock, FiTarget, FiAward } from 'react-icons/fi';

const milestones = [
  ['First step','Complete your first quiz',s=>s.totalQuizzes>=1],
  ['Bookworm','Complete 5 quizzes',s=>s.totalQuizzes>=5],
  ['Dedicated','Complete 10 quizzes',s=>s.totalQuizzes>=10],
  ['Perfectionist','Score 100% on a quiz',s=>Number(s.bestScore)>=100],
  ['High scorer','Average at least 80%',s=>Number(s.avgScore)>=80],
  ['Pass master','Pass 5 quizzes',s=>s.passedQuizzes>=5],
  ['On fire','3-day quiz streak',s=>s.streak>=3],
  ['Lightning','7-day quiz streak',s=>s.streak>=7],
];

export default function StudentHome({ stats, myAttempts, quizzes, subjects, pendingQuizzes, currentUser, setActiveTab }) {
  const navigate = useNavigate();
  const days = new Set(myAttempts.map(a=>new Date(a.submittedAt).toDateString()));
  let streak=0;
  for(let i=0;i<365;i++){const d=new Date();d.setDate(d.getDate()-i);if(days.has(d.toDateString()))streak++;else if(i>0)break;}
  const s={totalQuizzes:0,avgScore:0,bestScore:0,passedQuizzes:0,passRate:0,...stats,streak};
  const levels=[['Beginner',0],['Explorer',3],['Scholar',8],['Master',15],['Legend',25]];
  const level=[...levels].reverse().find(l=>s.totalQuizzes>=l[1])||levels[0],next=levels[levels.indexOf(level)+1];
  const progress=next?Math.round((s.totalQuizzes-level[1])/(next[1]-level[1])*100):100;
  const active=pendingQuizzes.filter(q=>!q.deadline||q.deadline>Date.now());
  const recent=[...myAttempts].sort((a,b)=>b.submittedAt-a.submittedAt).slice(0,5);
  return <div className="cq-home">
    <section className="cq-panel cq-home-intro"><div><span className="cq-eyebrow">YOUR LEARNING SPACE</span><h2>Welcome back.</h2><p>{currentUser?.email}</p><div className="cq-home-actions"><button className="cq-primary" onClick={()=>setActiveTab('subjects')}>Explore subjects <FiArrowRight/></button><button className="cq-secondary" onClick={()=>setActiveTab('tests')}>View quizzes</button></div></div><div className="cq-level"><span className="cq-eyebrow">CURRENT LEVEL</span><h3>{level[0]}</h3><progress value={progress} max="100" aria-label="Level progress"/><small>{next?next[1]-s.totalQuizzes+' quizzes to '+next[0]:'Highest level reached'}</small></div></section>
    <div className="cq-home-stats">{[[FiBookOpen,'Subjects',subjects.length],[FiCheckCircle,'Quizzes completed',s.totalQuizzes],[FiBarChart2,'Average score',s.avgScore+'%'],[FiTarget,'Pass rate',s.passRate+'%'],[FiAward,'Best score',s.bestScore+'%'],[FiClock,'Day streak',streak]].map(([Icon,label,value])=><article className="cq-panel cq-home-stat" key={label}><Icon/><span>{label}</span><strong>{value}</strong></article>)}</div>
    {active.length>0&&<section className="cq-panel cq-home-block cq-home-notice"><div><h3>{active.length} available {active.length===1?'quiz':'quizzes'}</h3><p>Practice your course material and see your progress.</p></div><button className="cq-primary" onClick={()=>setActiveTab('tests')}>Open quizzes <FiArrowRight/></button></section>}
    <section className="cq-panel cq-home-block"><div className="cq-home-section-head"><h3>Your subjects</h3><button className="cq-copy" onClick={()=>setActiveTab('subjects')}>View all <FiArrowRight/></button></div>{subjects.length===0?<p className="cq-muted">Your teacher has not added a subject yet.</p>:subjects.slice(0,5).map(sub=><button className="cq-home-row" key={sub.id} onClick={()=>navigate('/subject/'+sub.id)}><span className="cq-number"><FiBookOpen/></span><span><strong>{sub.name}</strong><small>{sub.description||'Explore syllabus and quizzes'}</small></span><FiArrowRight/></button>)}</section>
    <section className="cq-panel cq-home-block"><div className="cq-home-section-head"><h3>Recent activity</h3><button className="cq-copy" onClick={()=>setActiveTab('analytics')}>Analytics <FiArrowRight/></button></div>{recent.length===0?<p className="cq-muted">No attempts yet. Your results will appear here.</p>:recent.map(a=><div className="cq-home-row" key={a.id}><span className="cq-number"><FiCheckCircle/></span><span><strong>{quizzes.find(q=>q.id===a.quizId)?.title||'Quiz'}</strong><small>{new Date(a.submittedAt).toLocaleDateString()}</small></span><strong>{a.total?Math.round(a.score/a.total*100):0}%</strong></div>)}</section>
    <section className="cq-panel cq-home-block"><div className="cq-home-section-head"><h3>Achievements</h3><span className="cq-muted">{milestones.filter(m=>m[2](s)).length}/{milestones.length} unlocked</span></div><div className="cq-milestones">{milestones.map(([name,desc,check])=><div key={name} className={check(s)?'cq-milestone earned':'cq-milestone'}><FiAward/><strong>{name}</strong><small>{desc}</small><span>{check(s)?'Unlocked':'Locked'}</span></div>)}</div></section>
  </div>;
}
