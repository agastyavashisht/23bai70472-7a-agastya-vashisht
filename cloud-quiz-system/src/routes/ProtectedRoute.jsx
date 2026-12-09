import { useContext } from 'react';
import { Navigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { AuthContext } from '../context/AuthContext';
import { auth } from '../firebase/firebase';
export default function ProtectedRoute({ children, allowedRole }) {
  const { currentUser, role, approved, loading } = useContext(AuthContext);
  if (loading) return <main className="cq-workspace"><section className="cq-panel cq-state" role="status">Loading workspace…</section></main>;
  if (!currentUser || (allowedRole && role !== allowedRole)) return <Navigate to="/" replace/>;
  if (approved !== true) return <main className="cq-workspace"><section className="cq-panel cq-state"><h2>Approval pending</h2><p>Your administrator must approve your account before you can access this workspace.</p><button className="cq-primary" onClick={async()=>{await signOut(auth);}}>Sign out</button></section></main>;
  return children;
}
