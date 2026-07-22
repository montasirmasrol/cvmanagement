import { Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function RequireAuth({ children, roles }: { children: React.ReactNode; roles?: Array<"CANDIDATE" | "RECRUITER" | "ADMIN"> }) {
  const { user, loading, hasRole } = useAuth();
  if (loading) return <div className="container py-4">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles?.length && !hasRole(...roles)) return <div className="container py-4"><h2>Forbidden</h2><p>You do not have permission.</p></div>;
  return <>{children}</>;
}
