import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FiArrowLeft, FiArrowRight, FiBookOpen, FiChevronDown, FiClock, FiMessageSquare, FiSend, FiFileText, FiRefreshCw, FiCopy } from 'react-icons/fi';
import { getSubjectDetail } from '../../services/subjectService';
import { askAITutor } from '../../services/aiService';
import Navbar from '../../components/Navbar';
import '../../styles/workspace.css';

const prompts = ['Explain this in simple terms', 'Give me key points to remember', 'What are common exam questions?', 'Give me a practical example'];

function StudyTutor({ subject, units }) {
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState([]);
  const [unitId, setUnitId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const pending = useRef(null);
  const log = useRef(null);
  const input = useRef(null);
  const selected = units.find(u => u.id === unitId);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [messages, loading, error]);
  async function ask(value, retry = false) {
    const text = value.trim();
    if (!text || pending.current) return;
    const prior = retry ? messages.slice(0, -1) : messages;
    if (!retry) { setMessages([...prior, { role: 'user', text }]); setQuery(''); }
    const controller = new AbortController();
    pending.current = controller; setLoading(true); setError('');
    try {
      const context = selected ? [selected.name, selected.content, ...(selected.topics || [])].filter(Boolean).join('\n') : subject.fullSyllabus || units.map(u => [u.name, u.content].filter(Boolean).join(': ')).join('\n\n');
      const result = await askAITutor({ question: 'Syllabus: ' + subject.name, explanation: String(context).slice(0, 12000), userQuery: text, mode: 'syllabus', history: prior.filter((m,i,a) => m.role === 'ai' || a[i+1]?.role === 'ai').map(m => ({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.text })).slice(-8), signal: controller.signal });
      if (!controller.signal.aborted) setMessages([...prior, { role: 'user', text }, { role: 'ai', text: result.response }]);
    } catch (err) { if (!controller.signal.aborted) setError(err.message === 'Failed to fetch' ? 'Could not connect to the server. Check your connection and retry.' : err.message || 'Tutor unavailable. Please retry.'); }
    finally { if (pending.current === controller) { pending.current = null; setLoading(false); } }
  }
  function reset(next = unitId) { pending.current?.abort(); pending.current = null; setLoading(false); setUnitId(next); setMessages([]); setError(''); setCopyStatus(''); setQuery(''); }
  return <section className="cq-panel cq-tutor">
    <div className="cq-tutor-head"><div><span className="cq-eyebrow">AI ASSISTANT</span><h2>Study tutor</h2><p>Understand the concepts, one question at a time.</p></div><button className="cq-secondary" onClick={() => reset()}><FiRefreshCw/> New chat</button></div>
    <div className="cq-context"><label htmlFor="cq-unit">Focus area</label><select id="cq-unit" value={unitId} onChange={e => reset(e.target.value)}><option value="">Entire syllabus</option>{units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
    <div className="cq-chat-log" ref={log} role="log" aria-live="polite">
      {!messages.length && <div className="cq-chat-empty"><span className="cq-empty-icon"><FiMessageSquare/></span><h3>What are you studying today?</h3><p>Ask about {selected?.name || subject.name}, or start with a suggestion.</p><div className="cq-prompts">{prompts.map(p => <button key={p} className="cq-secondary" onClick={() => { setQuery(p); input.current?.focus(); }}>{p}<FiArrowRight/></button>)}</div></div>}
      {messages.map((m,i) => <article className={'cq-message cq-' + m.role} key={i}><div className="cq-message-label">{m.role === 'ai' ? 'CloudQuiz tutor' : 'You'}</div><div className="cq-message-text">{m.text}</div>{m.role === 'ai' && <button className="cq-copy" aria-label="Copy answer" onClick={async () => { try { await navigator.clipboard.writeText(m.text); setCopyStatus('Answer copied'); } catch { setCopyStatus('Copy unavailable'); } }}><FiCopy/> Copy</button>}</article>)}
      {loading && <p className="cq-muted" role="status">Preparing your answer… <button className="cq-copy" onClick={() => { pending.current?.abort(); pending.current = null; setLoading(false); setError('Request cancelled. You can retry.'); }}>Cancel</button></p>}
      {error && <div className="cq-error" role="alert">{error} <button className="cq-secondary" onClick={() => ask(messages.at(-1)?.text || '', true)} disabled={loading}>Retry</button></div>}
      <span className="cq-sr-only" role="status">{copyStatus}</span>
    </div>
    <form className="cq-compose" onSubmit={e => { e.preventDefault(); ask(query); }}><div className="cq-input-row"><textarea ref={input} value={query} onChange={e => setQuery(e.target.value)} maxLength={2000} rows={2} placeholder="Ask a question about your syllabus…" aria-label="Question for study tutor" onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(query); } }}/><button className="cq-primary" type="submit" disabled={loading || !query.trim()} aria-label="Send question"><FiSend/> Send</button></div><small>AI can make mistakes. Check important answers against your course material.</small></form>
  </section>;
}

export default function SubjectDetail() {
  const { subjectId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('loading');
  const [retry, setRetry] = useState(0);
  const [tab, setTab] = useState('syllabus');
  useEffect(() => {
    let active = true;
    setStatus('loading'); setData(null); setTab('syllabus');
    getSubjectDetail(subjectId).then(d => { if (active) { setData(d); setStatus('ready'); } }).catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [subjectId, retry]);
  const { subject, units = [], quizzes = [] } = data || {};
  return <><Navbar/><main className="cq-workspace rx-course">
    <button className="cq-back" onClick={() => navigate('/student?view=subjects')}><FiArrowLeft/> All subjects</button>
    {status === 'loading' ? <div className="cq-panel cq-state" role="status">Loading subject…</div> : status === 'error' ? <div className="cq-panel cq-state" role="alert"><h2>Could not load this subject</h2><button className="cq-primary" onClick={() => setRetry(v => v + 1)}>Try again</button></div> : !subject ? <div className="cq-panel cq-state"><h2>Subject not found</h2></div> : <>
      <header className="cq-subject-head"><span className="cq-eyebrow">WORKSPACE / SUBJECTS</span><h1>{subject.name}</h1>{subject.description && <p>{subject.description}</p>}<div className="cq-meta"><span><FiBookOpen/> {units.length} {units.length === 1 ? 'unit' : 'units'}</span><span><FiFileText/> {quizzes.length} {quizzes.length === 1 ? 'quiz' : 'quizzes'}</span></div></header>
      <nav className="cq-tabs" aria-label="Course sections">{[['syllabus','Syllabus',FiBookOpen],['quizzes','Quizzes ('+quizzes.length+')',FiFileText],['tutor','Study tutor',FiMessageSquare]].map(([id,label,Icon]) => <button key={id} aria-pressed={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}><Icon/>{label}</button>)}</nav>
      {tab === 'syllabus' && <section className="cq-stack">{subject.fullSyllabus && <article className="cq-panel cq-content"><h2>Course overview</h2><p className="cq-pre">{subject.fullSyllabus}</p></article>}{!units.length && <div className="cq-panel cq-state">No units added yet.</div>}{units.map((u,i) => <details className="cq-panel cq-unit" key={u.id}><summary><span className="cq-number">{String(u.order || i+1).padStart(2,'0')}</span><span><strong>{u.name}</strong><small>{u.topics?.length || 0} topics</small></span><FiChevronDown/></summary><div className="cq-unit-body"><div className="cq-tags">{u.topics?.map((t,j) => <span key={j}>{t}</span>)}</div><p className="cq-pre">{u.content}</p></div></details>)}</section>}
      {tab === 'quizzes' && <section className="cq-stack">{!quizzes.length ? <div className="cq-panel cq-state"><span className="cq-empty-icon"><FiFileText/></span><h2>No quizzes yet</h2><p>Published quizzes from your teacher will appear here.</p><button className="cq-secondary" onClick={() => setTab('tutor')}>Study with the tutor <FiArrowRight/></button></div> : quizzes.map(q => <article className="cq-panel cq-quiz" key={q.id}><div><h2>{q.title}</h2><div className="cq-meta"><span>{q.topic}</span><span><FiClock/> {q.duration} min</span>{q.aiGenerated && <span>AI assisted</span>}</div></div><button className="cq-primary" disabled={Boolean(q.deadline && Date.now() > q.deadline)} onClick={() => navigate('/quiz/'+q.id)}>{q.deadline && Date.now() > q.deadline ? "Expired" : "Start quiz"} <FiArrowRight/></button></article>)}</section>}
      <div hidden={tab !== 'tutor'}><StudyTutor key={subjectId} subject={subject} units={units}/></div>
    </>}
  </main></>;
}
