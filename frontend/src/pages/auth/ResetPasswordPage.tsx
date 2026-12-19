import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, Lock } from 'lucide-react';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { useToast } from '../../components/common/ToastProvider';
import { api, extractErrorMessage } from '../../services/api';

export const ResetPasswordPage: React.FC = () => {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const { showToast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token, new_password: newPassword });
      showToast('Password has been reset successfully. Please sign in.', 'success');
      navigate('/login');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      heading="Reset Password"
      subheading="Enter your reset token and choose a new password"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {error && (
          <div className="rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-[#DC2626]">
            {error}
          </div>
        )}
        <div>
          <label className="block text-[13px] font-medium text-[#14244A] mb-[5px]">Reset Token</label>
          <div className="relative">
            <KeyRound className="h-[16px] w-[16px] text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste reset token"
              className="w-full h-[43px] pl-10 pr-3.5 rounded-[10px] border border-[#D5DFED] bg-[#FCFDFE] focus:bg-white text-[14px] text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D2B7B] focus:ring-2 focus:ring-[#1D2B7B]/15"
            />
          </div>
        </div>
        <div>
          <label className="block text-[13px] font-medium text-[#14244A] mb-[5px]">New Password</label>
          <div className="relative">
            <Lock className="h-[16px] w-[16px] text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full h-[43px] pl-10 pr-3.5 rounded-[10px] border border-[#D5DFED] bg-[#FCFDFE] focus:bg-white text-[14px] text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D2B7B] focus:ring-2 focus:ring-[#1D2B7B]/15"
            />
          </div>
        </div>
        <div>
          <label className="block text-[13px] font-medium text-[#14244A] mb-[5px]">Confirm New Password</label>
          <div className="relative">
            <Lock className="h-[16px] w-[16px] text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="w-full h-[43px] pl-10 pr-3.5 rounded-[10px] border border-[#D5DFED] bg-[#FCFDFE] focus:bg-white text-[14px] text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D2B7B] focus:ring-2 focus:ring-[#1D2B7B]/15"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full h-[45px] rounded-[10px] bg-[#1D2B7B] hover:bg-[#162361] active:bg-[#111C50] text-white text-[14.5px] font-semibold shadow-[0_4px_12px_-2px_rgba(29,43,123,0.28)] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {loading ? 'Updating...' : 'Reset Password'}
        </button>
      </form>

      <div className="mt-4 text-center">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#1D2B7B] hover:text-[#13B5B1] hover:underline transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Sign In
        </Link>
      </div>
    </AuthLayout>
  );
};
