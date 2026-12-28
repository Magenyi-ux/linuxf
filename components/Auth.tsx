import React, { useState } from 'react';
import { Mail, Lock, User, ArrowRight, ArrowLeft, Eye, EyeOff, Gift } from 'lucide-react';
import type { UserProfile } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { trackEvent } from '../services/analytics';
import { FIXED_REFERRAL_CODE, getStoredReferralKey } from '../services/referralService';

interface AuthProps {
  onAuthComplete: (profile: UserProfile) => void;
  onBack: () => void;
}

const friendlyAuthError = (error: unknown): string => {
  const message = error instanceof Error ? error.message : 'Authentication failed. Please try again.';
  if (message.toLowerCase().includes('invalid login credentials')) return 'The email or password is incorrect.';
  if (message.toLowerCase().includes('user already registered')) return 'An account with this email already exists. Try signing in.';
  if (message.toLowerCase().includes('email not confirmed')) return 'Please confirm your email address before signing in.';
  return message;
};

export const Auth: React.FC<AuthProps> = ({ onAuthComplete, onBack }) => {
  const { user, profile, signIn, signUp, sendPasswordResetEmail } = useAuth();
  const [mode, setMode] = useState<'SIGN_IN' | 'SIGN_UP'>('SIGN_IN');
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({ name: '', email: '', password: '' });
  const [referralKey, setReferralKey] = useState(() => getStoredReferralKey() || '');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);

    try {
      if (mode === 'SIGN_UP') {
        const trimmedReferralKey = referralKey.trim().toLowerCase();
        if (trimmedReferralKey && trimmedReferralKey !== FIXED_REFERRAL_CODE) {
          throw new Error(`The only valid referral code is ${FIXED_REFERRAL_CODE}.`);
        }
        if (trimmedReferralKey) {
          localStorage.setItem('spherelearn_referral_key', FIXED_REFERRAL_CODE);
          localStorage.setItem('spherelearn_referral_captured_at', String(Date.now()));
        }
        if (formData.password.length < 8) {
          throw new Error('Use a password with at least 8 characters.');
        }
        const result = await signUp(formData.name, formData.email, formData.password);
        trackEvent('sign_up', { method: 'email_password' });
        if (result.needsEmailConfirmation) {
          setNotice('Account created. Check your email to confirm the account, then sign in.');
          setMode('SIGN_IN');
          setFormData((previous) => ({ ...previous, password: '' }));
          return;
        }
        if (result.profile) onAuthComplete(result.profile);
        return;
      }

      const signedInProfile = await signIn(formData.email, formData.password);
      trackEvent('sign_in', { method: 'email_password' });
      onAuthComplete(signedInProfile);
    } catch (authError) {
      setError(friendlyAuthError(authError));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-fade-in max-w-md mx-auto py-12">
      <button
        onClick={onBack}
        className="mb-8 flex items-center gap-2 text-sm font-bold text-gray-400 hover:text-primary-600 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Home
      </button>

      <div className="bg-white p-8 md:p-10 rounded-[40px] border border-gray-100 shadow-2xl shadow-gray-200/50">
        <div className="flex flex-col items-center text-center mb-10">
          <div className="bg-primary-600 p-4 rounded-3xl mb-6 shadow-xl shadow-primary-500/20">
            <img src="/examply-logo.svg" alt="Examply" className="w-10 h-10 object-contain" />
          </div>
          <h2 className="text-3xl font-black text-gray-900 mb-2">
            {mode === 'SIGN_IN' ? 'Welcome Back!' : 'Join Examply'}
          </h2>
          <p className="text-gray-500 font-medium">
            {mode === 'SIGN_IN' ? 'Sign in to sync your progress across devices.' : 'Create an account to save your progress securely.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {error && <div className="p-4 bg-red-50 border border-red-100 rounded-2xl text-red-600 text-xs font-bold">{error}</div>}
          {notice && <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-700 text-xs font-bold">{notice}</div>}

          {mode === 'SIGN_UP' && (
            <div className="relative">
              <div className="absolute inset-y-0 left-5 flex items-center pointer-events-none"><User className="w-5 h-5 text-gray-400" /></div>
              <input
                type="text"
                required
                autoComplete="name"
                placeholder="Full Name"
                className="w-full pl-14 pr-6 py-4 bg-gray-50 border border-transparent rounded-2xl focus:bg-white focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all font-medium text-gray-900"
                value={formData.name}
                onChange={(event) => setFormData({ ...formData, name: event.target.value })}
              />
            </div>
          )}

          {mode === 'SIGN_UP' && (
            <div className="relative">
              <div className="absolute inset-y-0 left-5 flex items-center pointer-events-none"><Gift className="w-5 h-5 text-gray-400" /></div>
              <input
                type="text"
                autoComplete="off"
                placeholder="Referral code (sis234 only)"
                className="w-full pl-14 pr-6 py-4 bg-gray-50 border border-transparent rounded-2xl focus:bg-white focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all font-medium text-gray-900"
                value={referralKey}
                onChange={(event) => setReferralKey(event.target.value)}
              />
              <p className="mt-2 px-2 text-[11px] font-medium text-gray-400">Use sis234 if you were invited by SphereLearn.</p>
            </div>
          )}

          <div className="relative">
            <div className="absolute inset-y-0 left-5 flex items-center pointer-events-none"><Mail className="w-5 h-5 text-gray-400" /></div>
            <input
              type="email"
              required
              autoComplete="email"
              placeholder="Email Address"
              className="w-full pl-14 pr-6 py-4 bg-gray-50 border border-transparent rounded-2xl focus:bg-white focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all font-medium text-gray-900"
              value={formData.email}
              onChange={(event) => setFormData({ ...formData, email: event.target.value })}
            />
          </div>

          <div className="relative">
            <div className="absolute inset-y-0 left-5 flex items-center pointer-events-none"><Lock className="w-5 h-5 text-gray-400" /></div>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              autoComplete={mode === 'SIGN_IN' ? 'current-password' : 'new-password'}
              placeholder="Password"
              className="w-full pl-14 pr-14 py-4 bg-gray-50 border border-transparent rounded-2xl focus:bg-white focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all font-medium text-gray-900"
              value={formData.password}
              onChange={(event) => setFormData({ ...formData, password: event.target.value })}
            />
            <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-5 flex items-center text-gray-400 hover:text-gray-600" aria-label="Toggle password visibility">
              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>

          {mode === 'SIGN_IN' && (
            <div className="flex justify-end -mt-2">
              <button
                type="button"
                disabled={resetLoading || loading || !formData.email.trim()}
                onClick={async () => {
                  setError('');
                  setNotice('');
                  setResetLoading(true);
                  try {
                    await sendPasswordResetEmail(formData.email);
                    setNotice('Password reset email sent. Open the email and follow the link to change your password.');
                  } catch (resetError) {
                    setError(friendlyAuthError(resetError));
                  } finally {
                    setResetLoading(false);
                  }
                }}
                className="text-sm font-bold text-primary-600 hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {resetLoading ? 'Sending reset email...' : 'Forgot password?'}
              </button>
            </div>
          )}

          <button type="submit" disabled={loading} className="w-full py-4 bg-primary-600 text-white font-black rounded-2xl hover:bg-primary-700 shadow-xl shadow-primary-500/30 transition-all flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed group">
            {loading ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <>{mode === 'SIGN_IN' ? 'SIGN IN' : 'CREATE ACCOUNT'}<ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" /></>}
          </button>

          {mode === 'SIGN_UP' && (
            <p className="text-center text-xs leading-5 text-gray-500">
              By creating an account, you agree to SphereLearn’s{' '}
              <a
                href="https://spherelearn.name.ng/legal/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-primary-600 underline underline-offset-2 hover:text-primary-700"
              >
                Terms and Conditions
              </a>.
            </p>
          )}
        </form>

        <div className="mt-10 text-center">
          <p className="text-gray-500 font-medium">
            {mode === 'SIGN_IN' ? "Don't have an account?" : 'Already have an account?'}{' '}
            <button onClick={() => { setMode(mode === 'SIGN_IN' ? 'SIGN_UP' : 'SIGN_IN'); setError(''); setNotice(''); }} className="text-primary-600 font-black hover:underline">
              {mode === 'SIGN_IN' ? 'Sign Up' : 'Sign In'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};
