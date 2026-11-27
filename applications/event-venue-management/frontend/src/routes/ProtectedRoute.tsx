import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Wordmark } from '../components/Wordmark';
import { useAuth } from '../providers/AuthProvider';

function SessionLoader() {
  return (
    <div className="grid min-h-screen place-items-center bg-canvas">
      <div className="flex flex-col items-center gap-5">
        <Wordmark />
        <div className="h-px w-24 overflow-hidden bg-line">
          <div className="h-full w-1/2 animate-[loading-slide_1.1s_ease-in-out_infinite] bg-ink" />
        </div>
        <p className="text-[11px] uppercase tracking-[0.14em] text-faint">Preparing your workspace</p>
      </div>
    </div>
  );
}

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (isLoading) return <SessionLoader />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

export function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useAuth();
  if (isLoading) return <SessionLoader />;
  if (isAuthenticated) return <Navigate to="/" replace />;
  return <>{children}</>;
}
