import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { UserProfile } from '../types/kitech';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  needsEmailVerification: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (fullName: string, phone: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  updateUserProfile: (updates: { fullName: string; phone: string }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const ensureUserProfile = async (firebaseUser: User, extra?: { fullName?: string; phone?: string }) => {
    if (!firebaseUser.emailVerified) return;
    const path = `users/${firebaseUser.uid}`;
    try {
      const ref = doc(db, 'users', firebaseUser.uid);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        const newProfile: UserProfile = {
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          fullName: extra?.fullName || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'KitechPOS User',
          phone: extra?.phone || '',
          defaultBusinessId: '',
          photoUrl: firebaseUser.photoURL || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(ref, newProfile);
        setProfile(newProfile);
      } else {
        setProfile(snap.data() as UserProfile);
      }

      const emailLower = (firebaseUser.email || '').toLowerCase();
      if (emailLower === 'kitechworksys@gmail.com' || emailLower === 'eedrisoyeniyi@gmail.com') {
        const adminRef = doc(db, 'admins', firebaseUser.uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid: firebaseUser.uid,
            email: emailLower,
            createdAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser && firebaseUser.emailVerified) {
        await ensureUserProfile(firebaseUser);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    await ensureUserProfile(cred.user);
  };

  const signInWithEmail = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    if (cred.user.emailVerified) {
      await ensureUserProfile(cred.user);
    }
  };

  const signUpWithEmail = async (fullName: string, phone: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: fullName.trim() });
    await sendEmailVerification(cred.user);
    // Keep pending name/phone in sessionStorage briefly until verified
    sessionStorage.setItem('kitech_pending_name', fullName.trim());
    sessionStorage.setItem('kitech_pending_phone', phone.trim());
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerificationEmail = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const refreshVerificationStatus = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    await auth.currentUser.getIdToken(true);
    const current = auth.currentUser;
    setUser({ ...current } as User);
    if (current.emailVerified) {
      const pendingName = sessionStorage.getItem('kitech_pending_name') || undefined;
      const pendingPhone = sessionStorage.getItem('kitech_pending_phone') || undefined;
      await ensureUserProfile(current, { fullName: pendingName, phone: pendingPhone });
      sessionStorage.removeItem('kitech_pending_name');
      sessionStorage.removeItem('kitech_pending_phone');
      return true;
    }
    return false;
  };

  const updateUserProfile = async (updates: { fullName: string; phone: string }) => {
    if (!auth.currentUser) return;
    const path = `users/${auth.currentUser.uid}`;
    try {
      await updateProfile(auth.currentUser, { displayName: updates.fullName.trim() });
      await updateDoc(doc(db, 'users', auth.currentUser.uid), {
        fullName: updates.fullName.trim(),
        phone: updates.phone.trim(),
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) =>
        prev
          ? { ...prev, fullName: updates.fullName.trim(), phone: updates.phone.trim() }
          : prev
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
  };

  const needsEmailVerification = Boolean(user && !user.emailVerified);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        needsEmailVerification,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        resendVerificationEmail,
        refreshVerificationStatus,
        updateUserProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
