import { Navigate, Outlet, useLocation } from 'react-router';
import { ROUTES } from './routes';

export function ProtectedRoute() {
  const token = localStorage.getItem('access_token');
  const location = useLocation();

  if (!token) {
    return <Navigate to={ROUTES.LOGIN} replace state={{ from: location.pathname + location.search }} />;
  }

  return <Outlet />;
}
