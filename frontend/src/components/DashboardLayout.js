import React, { useEffect, useState } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import {
  LayoutDashboard, FolderKanban, Users, Inbox, MessageSquare,
  Bookmark, Star, UserRound, Settings, LogOut, Menu, X, Compass,
  ClipboardList, Briefcase, ImageIcon, FileSpreadsheet, Bell, ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import api from "@/lib/api";

const ICONS = {
  overview: LayoutDashboard,
  projects: FolderKanban,
  find: Users,
  proposals: Inbox,
  messages: MessageSquare,
  saved: Bookmark,
  reviews: Star,
  profile: UserRound,
  settings: Settings,
  discover: Compass,
  myProposals: ClipboardList,
  activeProjects: Briefcase,
  portfolio: ImageIcon,
  quotations: FileSpreadsheet,
};

function navFor(role) {
  const base = `/${role}/dashboard`;
  const shared = [
    { to: `/notifications`, label: "Notifications", icon: Bell, testid: "side-notifications", badge: true },
    { to: `/profile`, label: "Profile", icon: ICONS.profile, testid: "side-profile" },
    { to: `/settings`, label: "Settings", icon: ICONS.settings, testid: "side-settings" },
  ];
  if (role === "customer")
    return [
      { to: base, label: "Overview", icon: ICONS.overview, end: true, testid: "side-overview" },
      { to: `${base}/projects`, label: "My Projects", icon: ICONS.projects, testid: "side-projects" },
      { to: `/professionals`, label: "Find Professionals", icon: ICONS.find, testid: "side-find" },
      { to: `${base}/proposals`, label: "My Proposals", icon: ICONS.proposals, testid: "side-proposals" },
      { to: `${base}/messages`, label: "Messages", icon: ICONS.messages, testid: "side-messages" },
      { to: `${base}/saved`, label: "Saved Professionals", icon: ICONS.saved, testid: "side-saved" },
      { to: `${base}/reviews`, label: "Reviews", icon: ICONS.reviews, testid: "side-reviews" },
      ...shared,
    ];
  if (role === "designer")
    return [
      { to: base, label: "Overview", icon: ICONS.overview, end: true, testid: "side-overview" },
      { to: `${base}/discover`, label: "Discover Projects", icon: ICONS.discover, testid: "side-discover" },
      { to: `${base}/proposals`, label: "My Proposals", icon: ICONS.myProposals, testid: "side-my-proposals" },
      { to: `${base}/active`, label: "Active Projects", icon: ICONS.activeProjects, testid: "side-active" },
      { to: `${base}/portfolio`, label: "Portfolio", icon: ICONS.portfolio, testid: "side-portfolio" },
      { to: `${base}/verifications`, label: "Verifications", icon: ShieldCheck, testid: "side-verifications" },
      { to: `${base}/messages`, label: "Messages", icon: ICONS.messages, testid: "side-messages" },
      ...shared,
    ];
  return [
    { to: base, label: "Overview", icon: ICONS.overview, end: true, testid: "side-overview" },
    { to: `${base}/discover`, label: "Discover Projects", icon: ICONS.discover, testid: "side-discover" },
    { to: `${base}/quotations`, label: "My Quotations", icon: ICONS.quotations, testid: "side-quotations" },
    { to: `${base}/active`, label: "Active Projects", icon: ICONS.activeProjects, testid: "side-active" },
    { to: `${base}/portfolio`, label: "Portfolio", icon: ICONS.portfolio, testid: "side-portfolio" },
    { to: `${base}/verifications`, label: "Verifications", icon: ShieldCheck, testid: "side-verifications" },
    { to: `${base}/messages`, label: "Messages", icon: ICONS.messages, testid: "side-messages" },
    ...shared,
  ];
}

export default function DashboardLayout({ children }) {
  const { user, logout } = useAuth();
  const role = user?.primary_role || "customer";
  const items = navFor(role);
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const fetchUnread = async () => {
      try {
        const { data } = await api.get("/notifications", { params: { only_unread: true } });
        if (!cancelled) setUnread(data.unread_count || 0);
      } catch (fetchErr) {
        // Non-critical: unread badge poll — log at debug so it doesn't spam the console
        if (process.env.NODE_ENV !== "production") console.debug("Unread poll failed:", fetchErr?.message);
      }
    };
    fetchUnread();
    const t = setInterval(fetchUnread, 30000);
    return () => { cancelled = true; clearInterval(t); };
  }, [user, loc.pathname]);

  const initials = (user?.full_name || "R")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const roleLabel = { customer: "Customer", designer: "Designer", contractor: "Contractor", admin: "Admin" }[role];

  return (
    <div className="min-h-screen bg-[#f8f8f6]">
      {/* Top bar (mobile) */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-[#e5e5e0] bg-[#f8f8f6]/95 px-4 py-3 md:hidden">
        <Link to="/" className="flex items-center gap-2">
          <span className="inline-block h-3 w-3 rounded-sm bg-[#c65d47]" />
          <span className="font-display text-lg font-extrabold">RACHIVO</span>
        </Link>
        <button
          data-testid="dash-mobile-toggle"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#e5e5e0]"
          aria-label="Toggle sidebar"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      <div className="mx-auto flex max-w-[1400px]">
        {/* Sidebar */}
        <aside
          className={`${open ? "block" : "hidden"} fixed inset-y-0 left-0 z-40 w-72 shrink-0 border-r border-[#e5e5e0] bg-[#f8f8f6] md:sticky md:top-0 md:block md:h-screen`}
          data-testid="dashboard-sidebar"
        >
          <div className="flex h-16 items-center gap-2 border-b border-[#e5e5e0] px-6">
            <Link to="/" className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-sm bg-[#c65d47]" />
              <span className="font-display text-lg font-extrabold tracking-tight">RACHIVO</span>
            </Link>
          </div>
          <div className="px-4 py-4">
            <div className="flex items-center gap-3 rounded-lg border border-[#e5e5e0] bg-white p-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1c2a3a] font-display text-sm font-bold text-white">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{user?.full_name}</p>
                <p className="truncate text-xs text-neutral-500">{roleLabel} · {user?.email}</p>
              </div>
            </div>
          </div>
          <nav className="space-y-1 px-3 pb-6">
            {items.map((it) => {
              const Icon = it.icon;
              return (
                <NavLink
                  key={it.to}
                  to={it.to}
                  end={it.end}
                  data-testid={it.testid}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) => `rv-side-link ${isActive ? "active" : ""}`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="flex-1">{it.label}</span>
                  {it.badge && unread > 0 && (
                    <span className="rounded-full bg-[#c65d47] px-1.5 py-0.5 text-[10px] font-bold text-white" data-testid="side-notif-badge">{unread}</span>
                  )}
                </NavLink>
              );
            })}
            <button
              data-testid="side-logout"
              onClick={async () => {
                await logout();
                nav("/");
              }}
              className="rv-side-link w-full text-left"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </button>
          </nav>
        </aside>

        {/* Main */}
        <main className="min-h-screen min-w-0 flex-1 overflow-x-hidden px-4 py-6 sm:px-6 lg:px-10" key={loc.pathname}>
          {children}
        </main>
      </div>
    </div>
  );
}
