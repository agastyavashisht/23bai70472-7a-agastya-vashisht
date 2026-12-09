import { createContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase/firebase';
export const AuthContext = createContext();
export function AuthProvider({ children }) {
  const [state,setState] = useState({ currentUser:null, role:null, approved:null, loading:true });
  useEffect(() => {
    let stopProfile;
    const stopAuth = onAuthStateChanged(auth,user=>{
      stopProfile?.();
      if(!user){setState({currentUser:null,role:null,approved:null,loading:false});return;}
      setState({currentUser:user,role:null,approved:null,loading:true});
      stopProfile=onSnapshot(doc(db,'users',user.uid),snap=>{
        const profile=snap.data();
        setState({currentUser:user,role:profile?.role||null,approved:profile?.approved===true,loading:false});
      },()=>setState({currentUser:user,role:null,approved:false,loading:false}));
    });
    return ()=>{stopAuth();stopProfile?.();};
  },[]);
  // Keep auth pages mounted during sign-in so their approval and verification flow can finish.
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}
