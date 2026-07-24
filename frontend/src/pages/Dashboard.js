import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/context/AuthContext";
import api from "@/lib/api";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { ArrowRight, PlusCircle, ChevronRight } from "lucide-react";

const SUMMARY_MAP = {
  customer: [
    { key: "total_projects", label: "Total Projects" },
    { key: "active_projects", label: "Published Projects" },
    { key: "draft_projects", label: "Drafts" },
    { key: "proposals_received", label: "Proposals Received" },
  ],
  designer: [
    { key: "available_projects", label: "Available Projects" },
    { key: "submitted_proposals", label: "Submitted Proposals" },
    { key: "active_projects", label: "Active Projects" },
    { key: "profile_views", label: "Profile Views" },
  ],
  contractor: [
    { key: "matching_projects", label: "Matching Projects" },
    { key: "submitted_quotations", label: "Submitted Quotations" },
    { key: "active_projects", label: "Active Projects" },
    { key: "profile_views", label: "Profile Views" },
  ],
};

const CTA_MAP = {
  customer: { label: "Create New Project", note: "Post an interior project — from one wall to a full villa.", to: "/customer/dashboard/projects/new" },
  designer: { label: "Find Projects", note: "Browse customer projects relevant to your design services.", to: "/designer/dashboard/discover" },
  contractor: { label: "Find Projects", note: "Browse customer projects relevant to your execution services.", to: "/contractor/dashboard/discover" },
};

export default function Dashboard() {
  const { user } = useAuth();
  const role = user?.primary_role;
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get("/dashboard/summary").then(({ data }) => setData(data));
  }, []);

  const cards = SUMMARY_MAP[role] || [];
  const cta = CTA_MAP[role] || { label: "Explore", note: "" };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl" data-testid={`${role}-dashboard`}>
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">
              {role} · Overview
            </p>
            <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
              Welcome back, {user?.full_name?.split(" ")[0] || "there"}.
            </h1>
            <p className="mt-1 text-sm text-neutral-500">
              Here&apos;s your Rachivo Phase 1 workspace.
            </p>
          </div>
          <Link to={cta.to || "/profile"} data-testid="dash-primary-cta">
            <Button className="h-11 rounded-md bg-[#c65d47] px-5 text-white hover:bg-[#a94a37]">
              {role === "customer" ? <PlusCircle className="mr-2 h-4 w-4" /> : null}
              {cta.label} <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </div>

        {/* Profile completion */}
        <div className="mt-6 rounded-lg border border-[#e5e5e0] bg-white p-6" data-testid="profile-completion-card">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-display text-sm font-bold uppercase tracking-widest text-neutral-800">
                Profile completion
              </p>
              <p className="mt-1 text-xs text-neutral-500">{cta.note}</p>
            </div>
            <p className="font-display text-3xl font-extrabold" data-testid="completion-percent">
              {data ? `${data.completion}%` : "…"}
            </p>
          </div>
          <div className="mt-4">
            <Progress value={data?.completion || 0} className="h-2 bg-[#efece6]" />
          </div>
          <Link
            to="/profile"
            className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#111] hover:text-[#c65d47]"
            data-testid="complete-profile-link"
          >
            Update your profile <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Summary cards */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c) => (
            <div
              key={c.key}
              className="rounded-lg border border-[#e5e5e0] bg-white p-5"
              data-testid={`summary-${c.key}`}
            >
              <p className="text-xs uppercase tracking-widest text-neutral-500">{c.label}</p>
              <p className="font-display mt-2 text-3xl font-extrabold">
                {data ? data.summary[c.key] ?? 0 : "…"}
              </p>
              <p className="mt-1 text-xs text-neutral-400">Live count</p>
            </div>
          ))}
        </div>

        {/* Two-column: recent activity + quick actions */}
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <div className="rounded-lg border border-[#e5e5e0] bg-white p-6 md:col-span-2" data-testid="recent-activity">
            <p className="font-display text-sm font-bold uppercase tracking-widest text-neutral-800">
              Recent activity
            </p>
            <ul className="mt-4 space-y-3">
              {(data?.recent_activity || []).map((r, i) => (
                <li key={`${r.kind}-${r.at || i}`} className="flex items-center justify-between border-b border-[#efece6] pb-3 last:border-none last:pb-0">
                  <div>
                    <p className="text-sm font-medium">{r.label}</p>
                    <p className="text-xs text-neutral-500">
                      {r.at ? new Date(r.at).toLocaleString() : ""}
                    </p>
                  </div>
                  <span className="rounded-full border border-[#e5e5e0] px-2 py-0.5 text-[10px] uppercase tracking-widest text-neutral-500">
                    {r.kind.replace(/_/g, " ")}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-[#e5e5e0] bg-[#1c2a3a] p-6 text-white">
            <p className="font-display text-xs uppercase tracking-widest text-white/60">Next up</p>
            <h3 className="font-display mt-2 text-2xl font-extrabold tracking-tight">
              Phase 2 preview
            </h3>
            <p className="mt-2 text-sm text-white/70">
              Project creation, professional discovery, and proposals will build on this
              foundation. For now, complete your profile so Rachivo can match you faster.
            </p>
            <Link to="/profile" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#c65d47] hover:underline">
              Go to profile <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
