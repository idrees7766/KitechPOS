import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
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
import { doc, getDoc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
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

const SUPER_ADMIN_EMAILS = new Set(['kitechworksys@gmail.com', 'eedrisoyeniyi@gmail.com']);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const inflightProfileSync = useRef<Map<string, Promise<void>>>(new Map());

  const ensureUserProfile = async (
    firebaseUser: User,
    extra?: { fullName?: string; phone?: string }
  ) => {
    if (!firebaseUser.emailVerified) return;

    const existingPromise = inflightProfileSync.current.get(firebaseUser.uid);
    if (existingPromise) {
      await existingPromise;
      return;
    }

    const syncTask = (async () => {
      const path = `users/${firebaseUser.uid}`;
      try {
        const ref = doc(db, 'users', firebaseUser.uid);
        const snap = await getDoc(ref);

        const pendingName = sessionStorage.getItem('kitech_pending_name') || '';
        const pendingPhone = sessionStorage.getItem('kitech_pending_phone') || '';

        if (!snap.exists()) {
          const cleanName =
            (
              extra?.fullName ||
              pendingName ||
              firebaseUser.displayName ||
              firebaseUser.email?.split('@')[0] ||
              'KitechPOS User'
            )
              .trim()
              .slice(0, 120) || 'KitechPOS User';

          const cleanEmail = (firebaseUser.email || '').trim().slice(0, 160);
          const cleanPhone = (extra?.phone || pendingPhone || '').trim().slice(0, 40);
          const cleanPhotoUrl = (firebaseUser.photoURL || '').slice(0, 500);

          const newProfile: UserProfile = {
            uid: firebaseUser.uid,
            email: cleanEmail,
            fullName: cleanName,
            phone: cleanPhone,
            defaultBusinessId: '',
            photoUrl: cleanPhotoUrl,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(ref, newProfile);
        }

        sessionStorage.removeItem('kitech_pending_name');
        sessionStorage.removeItem('kitech_pending_phone');

        const emailLower = (firebaseUser.email || '').trim().toLowerCase();
        if (SUPER_ADMIN_EMAILS.has(emailLower)) {
          const adminRef = doc(db, 'admins', firebaseUser.uid);
          const adminSnap = await getDoc(adminRef);
          if (!adminSnap.exists()) {
            await setDoc(adminRef, {
              uid: firebaseUser.uid,
              email: emailLower.slice(0, 160),
              createdAt: serverTimestamp(),
            });
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    })();

    inflightProfileSync.current.set(firebaseUser.uid, syncTask);
    try {
      await syncTask;
    } finally {
      inflightProfileSync.current.delete(firebaseUser.uid);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setEmailVerified(Boolean(firebaseUser?.emailVerified));
      if (!firebaseUser || !firebaseUser.emailVerified) {
        setProfile(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Subscribe to the authenticated & verified user's /users/{uid} Firestore document
  useEffect(() => {
    if (!user || !emailVerified) {
      setProfile(null);
      return;
    }

    const userPath = `users/${user.uid}`;
    void ensureUserProfile(user);

    const unsubscribe = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, userPath);
      }
    );

    return () => unsubscribe();
  }, [user?.uid, emailVerified]);

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    setUser(cred.user);
    setEmailVerified(Boolean(cred.user.emailVerified));
    await ensureUserProfile(cred.user);
  };

  const signInWithEmail = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    setUser(cred.user);
    setEmailVerified(Boolean(cred.user.emailVerified));
    if (cred.user.emailVerified) {
      await ensureUserProfile(cred.user);
    }
  };

  const signUpWithEmail = async (fullName: string, phone: string, email: string, password: string) => {
    const cleanName = fullName.trim().slice(0, 120);
    const cleanPhone = phone.trim().slice(0, 40);
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: cleanName });
    sessionStorage.setItem('kitech_pending_name', cleanName);
    sessionStorage.setItem('kitech_pending_phone', cleanPhone);
    await sendEmailVerification(cred.user);
    setUser(cred.user);
    setEmailVerified(Boolean(cred.user.emailVerified));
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
    setUser(current);
    setEmailVerified(Boolean(current.emailVerified));
    if (current.emailVerified) {
      const pendingName = sessionStorage.getItem('kitech_pending_name') || undefined;
      const pendingPhone = sessionStorage.getItem('kitech_pending_phone') || undefined;
      await ensureUserProfile(current, { fullName: pendingName, phone: pendingPhone });
      return true;
    }
    return false;
  };

  const updateUserProfile = async (updates: { fullName: string; phone: string }) => {
    if (!auth.currentUser) return;
    const cleanName = updates.fullName.trim().slice(0, 120);
    if (!cleanName) return;
    const cleanPhone = updates.phone.trim().slice(0, 40);
    const path = `users/${auth.currentUser.uid}`;
    try {
      await updateProfile(auth.currentUser, { displayName: cleanName });
      const userRef = doc(db, 'users', auth.currentUser.uid);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        await updateDoc(userRef, {
          fullName: cleanName,
          phone: cleanPhone,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(userRef, {
          uid: auth.currentUser.uid,
          email: (auth.currentUser.email || '').trim().slice(0, 160),
          fullName: cleanName,
          phone: cleanPhone,
          defaultBusinessId: '',
          photoUrl: (auth.currentUser.photoURL || '').slice(0, 500),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
    setEmailVerified(false);
  };

  const needsEmailVerification = Boolean(user && !emailVerified);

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
