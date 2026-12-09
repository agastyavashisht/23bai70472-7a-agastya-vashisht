import { useContext, useState } from 'react';
import { signOut } from 'firebase/auth';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { FiBookOpen, FiMoon, FiSun, FiLogOut } from 'react-icons/fi';
import { auth } from '../firebase/firebase';
import { AuthContext } from '../context/AuthContext';
import { ThemeContext } from '../context/ThemeContext';

export default function Navbar() {
  const { role } = useContext(AuthContext);
  const { darkMode, toggleDarkMode } = useContext(ThemeContext);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const home = ['admin','teacher','student'].includes(role) ? '/' + role : '/';
  async function logout() {
    setBusy(true); setError('');
    try { await signOut(auth); navigate('/'); }
    catch { setError('Sign out failed. Please retry.'); }
    finally { setBusy(false); }
  }
  return <header className="cq-nav">
    <div className="cq-nav-inner">
      <Link className="cq-brand" to={home}><span className="cq-mark"><FiBookOpen /></span>CloudQuiz<span className="cq-brand-dot">.</span></Link>
      <nav className="cq-nav-links" aria-label="Main navigation">
        {role && <NavLink to={home} end>Dashboard</NavLink>}
        {role === 'teacher' && <NavLink to="/teacher/ai-generator">Quiz generator</NavLink>}
      </nav>
      <div className="cq-nav-actions">
        {role && <span className="cq-role">{role}</span>}
        <button className="cq-icon-button" onClick={toggleDarkMode} aria-label={darkMode ? 'Use light theme' : 'Use dark theme'}>{darkMode ? <FiSun/> : <FiMoon/>}</button>
        <button className="cq-icon-button" onClick={logout} disabled={busy} aria-label="Sign out" title="Sign out"><FiLogOut/><span className="cq-logout-label">{busy ? 'Signing out' : 'Sign out'}</span></button>
      </div>
    </div>
    {error && <p className="cq-nav-error" role="alert">{error}</p>}
  </header>;
}
