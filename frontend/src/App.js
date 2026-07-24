import React from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";

import Landing from "@/pages/Landing";
import Services from "@/pages/Services";
import Professionals from "@/pages/Professionals";
import HowItWorks from "@/pages/HowItWorks";
import ForProfessionals from "@/pages/ForProfessionals";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import ForgotPassword from "@/pages/ForgotPassword";
import ResetPassword from "@/pages/ResetPassword";
import Dashboard from "@/pages/Dashboard";
import Profile from "@/pages/Profile";
import Settings from "@/pages/Settings";
import Placeholder from "@/pages/Placeholder";
import MyProjects from "@/pages/projects/MyProjects";
import ProjectWizard from "@/pages/projects/ProjectWizard";
import ProjectDetail from "@/pages/projects/ProjectDetail";

function RoleDashboardRoute({ role }) {
  return (
    <ProtectedRoute roles={[role]}>
      <Dashboard />
    </ProtectedRoute>
  );
}

function DashboardRedirect() {
  const { user } = useAuth();
  if (user === null) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={`/${user.primary_role}/dashboard`} replace />;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" richColors />
        <Routes>
          {/* Public */}
          <Route path="/" element={<Landing />} />
          <Route path="/services" element={<Services />} />
          <Route path="/professionals" element={<Professionals />} />
          <Route path="/how-it-works" element={<HowItWorks />} />
          <Route path="/for-professionals" element={<ForProfessionals />} />

          {/* Auth */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* Role dashboards */}
          <Route path="/customer/dashboard" element={<RoleDashboardRoute role="customer" />} />
          <Route path="/designer/dashboard" element={<RoleDashboardRoute role="designer" />} />
          <Route path="/contractor/dashboard" element={<RoleDashboardRoute role="contractor" />} />

          {/* Placeholder sub-routes (Phase 2+) */}
          {[
            ["/customer/dashboard/proposals", "Proposals Received", "Compare and select professional proposals soon."],
            ["/customer/dashboard/messages", "Messages", "Chat with designers and contractors soon."],
            ["/customer/dashboard/saved", "Saved Professionals", "Bookmark designers and contractors soon."],
            ["/customer/dashboard/reviews", "Reviews", "Leave and read reviews soon."],
            ["/designer/dashboard/discover", "Discover Projects", "Browse relevant customer projects soon."],
            ["/designer/dashboard/proposals", "My Proposals", "Submit and track proposals soon."],
            ["/designer/dashboard/active", "Active Projects", "Manage active engagements soon."],
            ["/designer/dashboard/portfolio", "Portfolio", "Portfolio uploads arrive in Phase 2."],
            ["/designer/dashboard/messages", "Messages", "Chat with customers soon."],
            ["/contractor/dashboard/discover", "Discover Projects", "Browse matching projects soon."],
            ["/contractor/dashboard/quotations", "My Quotations", "Submit and track quotations soon."],
            ["/contractor/dashboard/active", "Active Projects", "Manage active work soon."],
            ["/contractor/dashboard/portfolio", "Portfolio", "Portfolio uploads arrive in Phase 2."],
            ["/contractor/dashboard/messages", "Messages", "Chat with customers soon."],
          ].map(([path, title, note]) => (
            <Route
              key={path}
              path={path}
              element={
                <ProtectedRoute>
                  <Placeholder title={title} note={note} />
                </ProtectedRoute>
              }
            />
          ))}

          {/* Phase 2 · Customer projects */}
          <Route path="/customer/dashboard/projects" element={<ProtectedRoute roles={["customer"]}><MyProjects /></ProtectedRoute>} />
          <Route path="/customer/dashboard/projects/new" element={<ProtectedRoute roles={["customer"]}><ProjectWizard /></ProtectedRoute>} />
          <Route path="/customer/dashboard/projects/:id/edit" element={<ProtectedRoute roles={["customer"]}><ProjectWizard /></ProtectedRoute>} />
          <Route path="/customer/dashboard/projects/:id" element={<ProtectedRoute roles={["customer"]}><ProjectDetail /></ProtectedRoute>} />

          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute>
                <Settings />
              </ProtectedRoute>
            }
          />
          <Route path="/dashboard" element={<DashboardRedirect />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
