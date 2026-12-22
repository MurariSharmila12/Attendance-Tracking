import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, ArrowRight, Eye, EyeOff, GraduationCap, Info, Lock, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../services/api';
import {
  getMissingFirebaseConfigKeys,
  isFirebaseConfigured,
  signInWithFirebaseGoogle,
} from '../../services/firebase';

const loginSchema = z.object({
  identifier: z.string().trim().min(2, 'Please enter your email or username'),
  password: z.string().min(4, 'Password must be at least 4 characters'),
  remember_me: z.boolean().default(false),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const GoogleLogo: React.FC = () => (
  <svg className="h-[17px] w-[17px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.3 0 6.08-1.09 8.105-2.96l-3.88-3.05c-1.09.74-2.48 1.18-4.225 1.18-3.25 0-6.01-2.19-6.995-5.14H1.01v3.14C3.035 21.19 7.21 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.005 14.03A7.22 7.22 0 0 1 4.62 12c0-.7.13-1.38.385-2.03V6.83H1.01A11.98 11.98 0 0 0 0 12c0 1.93.46 3.76 1.01 5.17l3.995-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.83c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.075 1.19 15.3 0 12 0 7.21 0 3.035 2.81 1.01 6.83l3.995 3.14C5.99 7.02 8.75 4.83 12 4.83Z"
    />
  </svg>
);

function mapFirebaseError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Login failed. Google sign-in was cancelled before completing authentication.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Login failed. Google sign-in popup was blocked by your browser.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Login failed. Google sign-in is not authorized on this temporary domain; please use Email/Password or Demo login.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Login failed. Network error while connecting to Google authentication.';
  }
  const msg = extractErrorMessage(err);
  if (!msg || msg.toLowerCase().includes('firebase:')) {
    return 'Login failed. Google authentication could not be completed.';
  }
  return msg.toLowerCase().startsWith('login failed') ? msg : `Login failed. ${msg}`;
}

export const LoginPage: React.FC = () => {
  const { login, loginDemo, loginWithFirebaseGoogle, isAuthenticated, user, roleHomePath } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(searchParams.get('oauth_error'));
  const [firebaseNotice, setFirebaseNotice] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [demoRoleLoading, setDemoRoleLoading] = useState<'admin' | 'trainer' | 'learner' | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '', remember_me: false },
  });

  if (isAuthenticated && user) {
    return <Navigate to={roleHomePath(user.role)} replace />;
  }

  const busy = isSubmitting || googleLoading || demoRoleLoading !== null;

  const handleDemoLogin = async (role: 'admin' | 'trainer' | 'learner') => {
    if (busy) return;
    setServerError(null);
    setFirebaseNotice(null);
    setDemoRoleLoading(role);
    try {
      const profile = await loginDemo(role);
      navigate(roleHomePath(profile.role), { replace: true });
    } catch (err) {
      setServerError(extractErrorMessage(err));
    } finally {
      setDemoRoleLoading(null);
    }
  };

  const onSubmit = async (values: LoginFormValues) => {
    if (busy) return;
    setServerError(null);
    setFirebaseNotice(null);
    try {
      const profile = await login(values.identifier, values.password, values.remember_me);
      navigate(roleHomePath(profile.role), { replace: true });
    } catch (err) {
      const msg = extractErrorMessage(err);
      setServerError(msg.toLowerCase().startsWith('login failed') ? msg : `Login failed. ${msg}`);
    }
  };

  const handleGoogleSignIn = async () => {
    if (busy) return;
    setServerError(null);
    setFirebaseNotice(null);

    if (!isFirebaseConfigured()) {
      const missing = getMissingFirebaseConfigKeys().join(', ');
      setFirebaseNotice(
        `Firebase Google Sign-In requires ${missing} in frontend/.env.`
      );
      return;
    }

    setGoogleLoading(true);
    try {
      const idToken = await signInWithFirebaseGoogle();
      const profile = await loginWithFirebaseGoogle(idToken);
      navigate(roleHomePath(profile.role), { replace: true });
    } catch (err) {
      setServerError(mapFirebaseError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <AuthLayout
      variant="split"
      heading="Welcome Back!"
      subheading="Sign in to access your attendance dashboard."
    >
      {serverError && (
        <div
          className="mb-3 flex items-start gap-2 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-[#DC2626]"
          role="alert"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{serverError}</span>
        </div>
      )}

      {firebaseNotice && (
        <div
          className="mb-3 flex items-start gap-2 rounded-[10px] border border-blue-200 bg-blue-50 px-3 py-2 text-[12px] text-[#14244A]"
          role="status"
        >
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#087F9B]" />
          <span>{firebaseNotice}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-2.5" noValidate>
        <div>
          <label htmlFor="identifier" className="block text-[12.5px] font-medium text-[#14244A] mb-1">
            Email or Username
          </label>
          <div className="relative">
            <Mail className="h-[15px] w-[15px] text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="identifier"
              type="text"
              autoComplete="username"
              placeholder="Enter your email or username."
              {...register('identifier')}
              className="w-full h-[40px] pl-10 pr-3.5 rounded-[10px] border border-[#D5DFED] bg-[#FCFDFE] focus:bg-white text-[13.5px] text-[#172033] placeholder:text-[#94A3B8] transition-colors focus:outline-none focus:border-[#1D2B7B] focus:ring-2 focus:ring-[#1D2B7B]/15"
            />
          </div>
          {errors.identifier && (
            <p className="mt-1 text-xs text-[#DC2626]" role="alert">
              {errors.identifier.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="password" className="block text-[12.5px] font-medium text-[#14244A] mb-1">
            Password
          </label>
          <div className="relative">
            <Lock className="h-[15px] w-[15px] text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password."
              {...register('password')}
              className="w-full h-[40px] pl-10 pr-10 rounded-[10px] border border-[#D5DFED] bg-[#FCFDFE] focus:bg-white text-[13.5px] text-[#172033] placeholder:text-[#94A3B8] transition-colors focus:outline-none focus:border-[#1D2B7B] focus:ring-2 focus:ring-[#1D2B7B]/15"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#14244A] focus:outline-none focus:text-[#1D2B7B]"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-[15px] w-[15px]" /> : <Eye className="h-[15px] w-[15px]" />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-xs text-[#DC2626]" role="alert">
              {errors.password.message}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5 pb-0.5">
          <label className="inline-flex items-center gap-2 text-[12.5px] text-[#64748B] cursor-pointer select-none">
            <input
              type="checkbox"
              {...register('remember_me')}
              className="h-3.5 w-3.5 rounded border-[#D5DFED] accent-[#1D2B7B] text-[#1D2B7B] focus:ring-[#1D2B7B]/30"
            />
            <span>Remember me</span>
          </label>
          <Link
            to="/forgot-password"
            className="text-[12.5px] font-medium text-[#1D2B7B] hover:text-[#087F9B] hover:underline transition-colors"
          >
            Forgot Password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full h-[42px] rounded-[10px] bg-[#1D2B7B] hover:bg-[#162361] active:bg-[#111C50] text-white text-[14px] font-semibold shadow-[0_4px_12px_-2px_rgba(29,43,123,0.28)] hover:shadow-[0_6px_16px_-2px_rgba(29,43,123,0.34)] transition-all focus:outline-none focus:ring-2 focus:ring-[#1D2B7B]/40 disabled:opacity-60 flex items-center justify-center gap-2"
        >
          {isSubmitting ? (
            <>
              <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
              Signing in...
            </>
          ) : (
            <>
              Sign In
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      <div className="my-3 flex items-center gap-3">
        <div className="h-px flex-1 bg-[#E2E8F0]" />
        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#64748B]">
          OR CONTINUE WITH
        </span>
        <div className="h-px flex-1 bg-[#E2E8F0]" />
      </div>

      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={busy}
        className="w-full h-[40px] rounded-[10px] border border-[#D5DFED] bg-white hover:bg-[#F8FAFC] text-[#172033] text-[13px] font-medium transition-colors flex items-center justify-center gap-2.5 focus:outline-none focus:ring-2 focus:ring-[#1D2B7B]/20 disabled:opacity-60"
      >
        {googleLoading ? (
          <>
            <span className="h-4 w-4 rounded-full border-2 border-[#1D2B7B] border-t-transparent animate-spin" />
            <span>Connecting to Google...</span>
          </>
        ) : (
          <>
            <GoogleLogo />
            <span>Continue with Google</span>
          </>
        )}
      </button>

      <div className="mt-3.5 pt-3 border-t border-[#E2E8F0]">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] text-center mb-2">
          Explore Demo Version
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleDemoLogin('admin')}
            className="inline-flex items-center justify-center gap-1.5 rounded-[9px] border border-[#D5DFED] bg-[#F8FAFC] hover:bg-[#EFF6FF] hover:border-[#1D2B7B]/40 px-2 py-2 text-[11.5px] font-semibold text-[#14244A] transition disabled:opacity-60"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#1D2B7B] shrink-0" />
            <span>{demoRoleLoading === 'admin' ? 'Loading...' : 'Explore as Administrator'}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleDemoLogin('trainer')}
            className="inline-flex items-center justify-center gap-1.5 rounded-[9px] border border-[#D5DFED] bg-[#F8FAFC] hover:bg-[#EFF6FF] hover:border-[#087F9B]/40 px-2 py-2 text-[11.5px] font-semibold text-[#14244A] transition disabled:opacity-60"
          >
            <UserCheck className="h-3.5 w-3.5 text-[#087F9B] shrink-0" />
            <span>{demoRoleLoading === 'trainer' ? 'Loading...' : 'Explore as Trainer'}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleDemoLogin('learner')}
            className="inline-flex items-center justify-center gap-1.5 rounded-[9px] border border-[#D5DFED] bg-[#F8FAFC] hover:bg-[#EFF6FF] hover:border-[#11A9A6]/40 px-2 py-2 text-[11.5px] font-semibold text-[#14244A] transition disabled:opacity-60"
          >
            <GraduationCap className="h-3.5 w-3.5 text-[#11A9A6] shrink-0" />
            <span>{demoRoleLoading === 'learner' ? 'Loading...' : 'Explore as Learner'}</span>
          </button>
        </div>
      </div>
    </AuthLayout>
  );
};
