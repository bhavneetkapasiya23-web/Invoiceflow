import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { GlassBackdrop, GlassSkeleton } from './glass';

export function ProtectedRoute() {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="relative flex min-h-screen items-center justify-center p-6">
        <GlassBackdrop />
        <div className="glass-surface w-full max-w-sm rounded-glass p-6 space-y-4">
          <div className="flex items-center gap-3">
            <GlassSkeleton className="h-10 w-10 rounded-glass-sm" />
            <div className="flex-1 space-y-2">
              <GlassSkeleton className="h-4 w-32" />
              <GlassSkeleton className="h-3 w-24" />
            </div>
          </div>
          <GlassSkeleton className="h-3 w-full" />
          <GlassSkeleton className="h-3 w-4/5" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}
