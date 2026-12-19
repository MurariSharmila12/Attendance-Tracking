import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { BrandLogo } from '../components/common/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';

export const ProtectedRoute: React.FC<{ allowedRoles?: UserRole[] }> = ({ allowedRoles }) => {
  const { user, isAuthenticated, isLoading, roleHomePath } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F5F8FC] flex flex-col items-center justify-center gap-3">
        <BrandLogo variant="loading" />
        <div className="h-6 w-6 rounded-full border-[3px] border-[#2563EB] border-t-transparent animate-spin" />
        <p className="text-xs font-medium text-[#64748B]">Verifying academic session...</p>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={roleHomePath(user.role)} replace />;
  }

  return <Outlet />;
};
