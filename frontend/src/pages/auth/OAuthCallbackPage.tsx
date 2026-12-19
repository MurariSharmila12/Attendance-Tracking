import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../../components/common/BrandLogo';
import {
  api,
  STORAGE_ACCESS_KEY,
  STORAGE_REFRESH_KEY,
  STORAGE_USER_KEY,
} from '../../services/api';
import { UserProfile } from '../../types';

export const OAuthCallbackPage: React.FC = () => {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, '');
    const params = new URLSearchParams(hash);
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');

    if (!accessToken || !refreshToken) {
      setError('Missing OAuth session tokens. Please sign in again.');
      return;
    }

    localStorage.setItem(STORAGE_ACCESS_KEY, accessToken);
    localStorage.setItem(STORAGE_REFRESH_KEY, refreshToken);

    api
      .get<UserProfile>('/auth/me')
      .then((res) => {
        const profile = res.data;
        localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(profile));
        const dest =
          profile.role === 'admin'
            ? '/admin/dashboard'
            : profile.role === 'trainer'
              ? '/trainer/dashboard'
              : '/learner/dashboard';
        window.location.replace(dest);
      })
      .catch(() => {
        setError('Unable to verify your OAuth session.');
        navigate('/login', { replace: true });
      });
  }, [navigate]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F5F7FB] gap-4 px-4 text-center">
      <BrandLogo variant="loading" />
      {error ? (
        <div className="space-y-2">
          <p className="text-sm text-[#DC2626] font-medium">{error}</p>
          <Link to="/login" className="text-xs font-semibold text-[#1D2B7B] hover:underline">
            Return to Sign In
          </Link>
        </div>
      ) : (
        <p className="text-sm text-[#64748B] font-medium">Completing sign in...</p>
      )}
    </div>
  );
};
