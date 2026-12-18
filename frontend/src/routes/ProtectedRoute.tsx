import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { UserRole } from '../types';
import { Button, ErrorState, LoadingState } from '../components/ui/DesignSystem';

export const ProtectedRoute: React.FC<{
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}> = ({ allowedRoles, children }) => {
  const { user, loading, profileError, refreshProfile, logout } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <LoadingState label="Verifying UdyogMitra session..." />
      </div>
    );
  }

  if (!user && profileError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
          <ErrorState message={profileError} onRetry={refreshProfile} />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={logout}>
              Sign Out
            </Button>
            <Button size="sm" onClick={refreshProfile}>
              Retry Connection
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={`/${user.role}`} replace />;
  }

  return <>{children}</>;
};
