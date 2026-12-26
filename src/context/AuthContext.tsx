import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider, PRIMARY_ADMIN_EMAIL } from '../lib/firebase';
import { checkAdminDocExists } from '../lib/firestoreService';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  checkingAdmin: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isPrimaryAdmin, setIsPrimaryAdmin] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);

      if (!nextUser) {
        setIsAdmin(false);
        setIsPrimaryAdmin(false);
        setCheckingAdmin(false);
        setAuthReady(true);
        return;
      }

      setCheckingAdmin(true);
      try {
        const verified = nextUser.emailVerified === true;
        const primary =
          verified &&
          nextUser.email?.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase();

        if (primary) {
          setIsPrimaryAdmin(true);
          setIsAdmin(true);
        } else if (verified) {
          const existsInAdmins = await checkAdminDocExists(nextUser.uid);
          setIsPrimaryAdmin(false);
          setIsAdmin(existsInAdmins);
        } else {
          setIsPrimaryAdmin(false);
          setIsAdmin(false);
        }
      } catch {
        setIsPrimaryAdmin(false);
        setIsAdmin(false);
      } finally {
        setCheckingAdmin(false);
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'تعذر تسجيل الدخول.';
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code ?? '')
          : '';
      if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setAuthError(
          `هذا النطاق (${host}) غير مضاف بعد في قائمة النطاقات المصرّح بها داخل Firebase Authentication. أضف "${host}" من: Firebase Console ← Authentication ← Settings ← Authorized domains.`
        );
      } else if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        setAuthError('تم إغلاق نافذة تسجيل الدخول قبل الإكمال.');
      } else if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        setAuthError('تم حظر النافذة المنبثقة. يرجى السماح بالنوافذ المنبثقة ثم المحاولة مرة أخرى.');
      } else if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
        setAuthError('تعذر الاتصال بخدمة تسجيل الدخول. تحقق من اتصال الإنترنت وحاول مرة أخرى.');
      } else {
        setAuthError(
          `حدث خطأ أثناء تسجيل الدخول بحساب Google${code ? ` (${code})` : ''}. يرجى المحاولة مجدداً.`
        );
      }
    }
  };

  const logout = async () => {
    setAuthError(null);
    await signOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        isPrimaryAdmin,
        checkingAdmin,
        authError,
        signInWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
