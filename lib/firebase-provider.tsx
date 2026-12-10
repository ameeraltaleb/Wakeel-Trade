'use client';

import React, {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import { PRIVATE_OWNER_EMAIL } from './types';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAuthorizedOwner: boolean;
  authError: string | null;
  signingIn: boolean;
  signInWithGoogle: () => Promise<void>;
  logOut: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  authReady: false,
  isAuthorizedOwner: false,
  authError: null,
  signingIn: false,
  signInWithGoogle: async () => {},
  logOut: async () => {},
  getIdToken: async () => null,
});

export function useFirebaseAuth() {
  return useContext(FirebaseContext);
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'حدث خطأ غير متوقع في الاتصال بقاعدة البيانات.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090D16] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#111827] border border-slate-800 rounded-lg p-6 space-y-4">
            <h2 className="text-lg font-semibold text-rose-400">
              تنبيه تقني في مزامنة البيانات
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              واجهت المنصة خطأ أثناء قراءة أو حفظ البيانات السحابية. يمكنك إعادة تحميل
              الجلسة للمتابعة بأمان.
            </p>
            <pre
              className="text-xs font-mono bg-[#090D16] border border-slate-800 p-3 rounded text-slate-400 overflow-x-auto"
              dir="ltr"
            >
              {this.state.message}
            </pre>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium bg-sky-600 hover:bg-sky-500 text-white rounded-md transition-colors cursor-pointer"
            >
              إعادة تحميل المنصة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const isAuthorizedOwner = Boolean(
    user?.email &&
      user.emailVerified &&
      user.email.trim().toLowerCase() === PRIVATE_OWNER_EMAIL.toLowerCase()
  );

  const signInWithGoogle = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'تعذر إتمام تسجيل الدخول بحساب Google.';
      setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  const logOut = async () => {
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تسجيل الخروج.';
      setAuthError(msg);
    }
  };

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (!auth.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }, []);

  return (
    <AppErrorBoundary>
      <FirebaseContext.Provider
        value={{
          user,
          authReady,
          isAuthorizedOwner,
          authError,
          signingIn,
          signInWithGoogle,
          logOut,
          getIdToken,
        }}
      >
        {children}
      </FirebaseContext.Provider>
    </AppErrorBoundary>
  );
}
