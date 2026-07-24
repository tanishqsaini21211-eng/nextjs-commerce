import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";

export default function ProtectedRoute({ roles, children }) {
  const { user } = useAuth();
  const location = useLocation();

  if (user === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8f8f6]">
        <div className="animate-pulse text-sm text-neutral-500">Loading Rachivo…</div>
      </div>
    );
  }
  if (user === false) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }
  if (roles && roles.length && !roles.includes(user.primary_role)) {
    const target = `/${user.primary_role}/dashboard`;
    return <Navigate to={target} replace />;
  }
  return children;
}
