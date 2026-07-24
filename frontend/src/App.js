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
import ProjectMarketplace from "@/pages/marketplace/ProjectMarketplace";
import MarketplaceProjectDetail from "@/pages/marketplace/MarketplaceProjectDetail";
import MyProposals from "@/pages/marketplace/MyProposals";
import Workspace from "@/pages/workspace/Workspace";
import Notifications from "@/pages/notifications/Notifications";
import PortfolioManager from "@/pages/portfolio/PortfolioManager";
import Verifications from "@/pages/verifications/Verifications";
import PublicPro from "@/pages/pros/PublicPro";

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
            ["/customer/dashboard/messages", "Messages", "Chat with designers and contractors soon."],
            ["/customer/dashboard/saved", "Saved Professionals", "Bookmark designers and contractors soon."],
            ["/customer/dashboard/reviews", "Reviews", "Leave and read reviews soon."],
            ["/designer/dashboard/active", "Active Projects", "Manage active engagements soon."],
            ["/designer/dashboard/portfolio", "Portfolio", "Portfolio uploads arrive in a future phase."],
            ["/designer/dashboard/messages", "Messages", "Chat with customers soon."],
            ["/contractor/dashboard/active", "Active Projects", "Manage active work soon."],
            ["/contractor/dashboard/portfolio", "Portfolio", "Portfolio uploads arrive in a future phase."],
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
          {/* Customer proposals is a redirect to My Projects list — proposals are read inline on the project page */}
          <Route path="/customer/dashboard/proposals" element={<Navigate to="/customer/dashboard/projects" replace />} />

          {/* Phase 3 · Professional marketplace */}
          <Route path="/designer/dashboard/discover" element={<ProtectedRoute roles={["designer"]}><ProjectMarketplace /></ProtectedRoute>} />
          <Route path="/designer/dashboard/discover/:id" element={<ProtectedRoute roles={["designer"]}><MarketplaceProjectDetail /></ProtectedRoute>} />
          <Route path="/designer/dashboard/proposals" element={<ProtectedRoute roles={["designer"]}><MyProposals /></ProtectedRoute>} />
          <Route path="/contractor/dashboard/discover" element={<ProtectedRoute roles={["contractor"]}><ProjectMarketplace /></ProtectedRoute>} />
          <Route path="/contractor/dashboard/discover/:id" element={<ProtectedRoute roles={["contractor"]}><MarketplaceProjectDetail /></ProtectedRoute>} />
          <Route path="/contractor/dashboard/quotations" element={<ProtectedRoute roles={["contractor"]}><MyProposals /></ProtectedRoute>} />

          {/* Phase 4 · Workspace + notifications */}
          <Route path="/customer/dashboard/workspace/:id" element={<ProtectedRoute roles={["customer"]}><Workspace /></ProtectedRoute>} />
          <Route path="/designer/dashboard/workspace/:id" element={<ProtectedRoute roles={["designer"]}><Workspace /></ProtectedRoute>} />
          <Route path="/contractor/dashboard/workspace/:id" element={<ProtectedRoute roles={["contractor"]}><Workspace /></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />

          {/* Phase 5 · Trust: portfolio, verifications, public profile, reviews */}
          <Route path="/designer/dashboard/portfolio" element={<ProtectedRoute roles={["designer"]}><PortfolioManager /></ProtectedRoute>} />
          <Route path="/contractor/dashboard/portfolio" element={<ProtectedRoute roles={["contractor"]}><PortfolioManager /></ProtectedRoute>} />
          <Route path="/designer/dashboard/verifications" element={<ProtectedRoute roles={["designer"]}><Verifications /></ProtectedRoute>} />
          <Route path="/contractor/dashboard/verifications" element={<ProtectedRoute roles={["contractor"]}><Verifications /></ProtectedRoute>} />
          <Route path="/pros/:id" element={<PublicPro />} />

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
