import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/context/AuthContext";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { ArrowRight, MapPin, IndianRupee } from "lucide-react";
import { scopeLabel, BUDGET_LABEL } from "@/lib/projectSchema";
import { toast } from "sonner";

const PROPOSAL_STATUS_TONE = {
  submitted: "bg-neutral-100 text-neutral-700 border-neutral-300",
  under_review: "bg-amber-50 text-amber-800 border-amber-300",
  shortlisted: "bg-blue-50 text-blue-800 border-blue-300",
  accepted: "bg-emerald-50 text-emerald-800 border-emerald-300",
  rejected: "bg-red-50 text-red-800 border-red-300",
  withdrawn: "bg-neutral-200 text-neutral-600 border-neutral-300",
};

function formatAmount(p) {
  if (p.proposed_amount != null) return `₹${p.proposed_amount.toLocaleString("en-IN")}`;
  if (p.proposed_amount_min != null || p.proposed_amount_max != null) {
    return `₹${(p.proposed_amount_min ?? 0).toLocaleString("en-IN")} – ₹${(p.proposed_amount_max ?? 0).toLocaleString("en-IN")}`;
  }
  return "Price on request";
}

export default function MyProposals() {
  const { user } = useAuth();
  const role = user?.primary_role;
  const [items, setItems] = useState(null);

  const load = async () => {
    const { data } = await api.get("/proposals/mine");
    setItems(data.proposals);
  };
  useEffect(() => { load(); }, []);

  const withdraw = async (id) => {
    if (!window.confirm("Withdraw this proposal?")) return;
    try {
      await api.post(`/proposals/${id}/withdraw`);
      toast.success("Proposal withdrawn");
      load();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Could not withdraw");
    }
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-5xl" data-testid="my-proposals-page">
        <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">{role} · Proposals</p>
        <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
          {role === "designer" ? "My Proposals" : "My Quotations"}
        </h1>
        <p className="mt-1 text-sm text-neutral-500">Everything you&apos;ve submitted, with live status.</p>

        {items === null ? (
          <p className="mt-8 text-sm text-neutral-500">Loading…</p>
        ) : items.length === 0 ? (
          <div className="mt-8 rounded-lg border border-dashed border-[#e5e5e0] bg-white p-12 text-center" data-testid="proposals-empty">
            <p className="font-display text-lg font-extrabold">No proposals yet.</p>
            <p className="mt-1 text-sm text-neutral-500">Browse the marketplace to find your first project.</p>
            <Link to={`/${role}/dashboard/discover`}>
              <Button className="mt-6 bg-[#c65d47] text-white hover:bg-[#a94a37]" data-testid="proposals-discover-cta">
                Find Projects <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
        ) : (
          <div className="mt-8 space-y-4">
            {items.map((p) => (
              <div key={p.id} className="rounded-lg border border-[#e5e5e0] bg-white p-6" data-testid={`proposal-row-${p.id}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest ${PROPOSAL_STATUS_TONE[p.status] || ""}`}>
                      {p.status.replace(/_/g, " ")}
                    </span>
                    <h3 className="font-display mt-2 truncate text-lg font-extrabold">{p.project?.title || "Untitled project"}</h3>
                    <p className="mt-1 text-xs text-neutral-500">{scopeLabel(p.project?.scope)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-lg font-extrabold" data-testid={`proposal-amount-${p.id}`}>{formatAmount(p)}</p>
                    <p className="text-xs text-neutral-500">{p.estimated_timeline}</p>
                  </div>
                </div>
                <p className="mt-3 line-clamp-2 text-sm text-neutral-700">{p.message}</p>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#efece6] pt-4 text-xs text-neutral-500">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {p.project?.city || "—"}</span>
                    <span className="inline-flex items-center gap-1"><IndianRupee className="h-3.5 w-3.5" /> {BUDGET_LABEL[p.project?.budget_range] || "—"}</span>
                    <span>Submitted {new Date(p.created_at).toLocaleDateString()}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/${role}/dashboard/discover/${p.project_id}`}
                      className="text-sm font-semibold text-[#111] hover:text-[#c65d47]"
                      data-testid={`proposal-view-project-${p.id}`}
                    >
                      View project
                    </Link>
                    {p.status === "accepted" && (
                      <Link
                        to={`/${role}/dashboard/workspace/${p.project_id}`}
                        data-testid={`proposal-open-workspace-${p.id}`}
                      >
                        <Button size="sm" className="bg-[#c65d47] text-white hover:bg-[#a94a37]">
                          Open Workspace
                        </Button>
                      </Link>
                    )}
                    {(p.status === "submitted" || p.status === "under_review" || p.status === "shortlisted") && (
                      <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => withdraw(p.id)} data-testid={`proposal-withdraw-${p.id}`}>
                        Withdraw
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
