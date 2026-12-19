import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { api, extractErrorMessage } from '../../services/api';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ message: string; dev_note?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setResult(res.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      heading="Forgot Password"
      subheading="Enter your registered email to receive reset instructions"
    >
      {result ? (
        <div className="space-y-4">
          <div className="rounded-[10px] border border-emerald-200 bg-emerald-50 p-4 text-[13.5px] text-emerald-900 flex gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-[#16A34A]" />
            <div>
              <p>{result.message}</p>
              {result.dev_note && <p className="mt-2 text-xs text-emerald-800">{result.dev_note}</p>}
            </div>
          </div>
          <Link
            to="/reset-password"
            className="flex items-center justify-center w-full h-[44px] rounded-[10px] bg-[#1D2B7B] hover:bg-[#162361] text-[14px] font-semibold text-white transition-colors"
          >
            Enter Reset Token
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {error && (
            <div className="rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-[#DC2626]">
              {error}
            </div>
          )}
          <div>
            <label htmlFor="reset-email" className="block text-[13px] font-medium text-[#14244A] mb-[5px]">
              Registered Email
            </label>
            <div className="relative">
              <Mail className="h-[16px] w-[16px] text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="reset-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your registered email"
                className="w-full h-[43px] pl-10 pr-3.5 rounded-[10px] border border-[#D5DFED] bg-[#FCFDFE] focus:bg-white text-[14px] text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1D2B7B] focus:ring-2 focus:ring-[#1D2B7B]/15"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full h-[45px] rounded-[10px] bg-[#1D2B7B] hover:bg-[#162361] active:bg-[#111C50] text-white text-[14.5px] font-semibold shadow-[0_4px_12px_-2px_rgba(29,43,123,0.28)] transition-all disabled:opacity-60"
          >
            {loading ? 'Sending instructions...' : 'Send Reset Instructions'}
          </button>
        </form>
      )}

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
