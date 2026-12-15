import type { JSX } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { canAccess, featureForPath, getCurrentRole } from "../auth/roles";
import { hasValidSession } from "../auth/session";

export default function ProtectedRoute({
  children,
}: {
  children: JSX.Element;
}) {
  const location = useLocation();

  if (!hasValidSession()) {
    return <Navigate to="/login" replace />;
  }

  const role = getCurrentRole();
  if (!role) {
    return <Navigate to="/login" replace />;
  }

  const feature = featureForPath(location.pathname);
  if (feature && !canAccess(feature, role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
