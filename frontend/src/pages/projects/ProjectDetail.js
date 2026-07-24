import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import DashboardLayout from "@/components/DashboardLayout";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Send, Archive, Pencil, FileText, ImageIcon, MapPin, Calendar, IndianRupee, BadgeCheck, Star, MessageSquare, Check, X, Sparkles } from "lucide-react";
import { scopeLabel, STATUS_LABEL, STATUS_TONE, BUDGET_LABEL } from "@/lib/projectSchema";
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

export default function ProjectDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [proposals, setProposals] = useState(null);
  const nav = useNavigate();

  const load = async () => {
    try {
      const { data } = await api.get(`/projects/${id}`);
      setData(data);
    } catch {
      toast.error("Project not found");
      nav("/customer/dashboard/projects");
    }
  };
  const loadProposals = async () => {
    try {
      const { data } = await api.get(`/projects/${id}/proposals`);
      setProposals(data.proposals);
    } catch { setProposals([]); }
  };
  useEffect(() => { load(); loadProposals(); }, [id]);

  const action = async (pid, verb) => {
    try {
      await api.post(`/proposals/${pid}/${verb}`);
      toast.success(`Proposal ${verb === "shortlist" ? "shortlisted" : verb + "ed"}`);
      await Promise.all([load(), loadProposals()]);
    } catch (e) {
      toast.error(e.response?.data?.detail || "Action failed");
    }
  };

  if (!data) {
    return <DashboardLayout><p className="text-sm text-neutral-500">Loading…</p></DashboardLayout>;
  }
  const p = data.project;
  const files = data.files || [];

  const publish = async () => {
    try {
      await api.post(`/projects/${id}/publish`);
      toast.success("Project published");
      load();
    } catch (e) { toast.error(e.response?.data?.detail || "Could not publish"); }
  };
  const archive = async () => {
    if (!window.confirm("Archive this project?")) return;
    await api.post(`/projects/${id}/archive`);
    toast.success("Project archived");
    load();
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-4xl" data-testid="project-detail-page">
        <Link to="/customer/dashboard/projects" className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-500 hover:text-[#c65d47]">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to projects
        </Link>
        <div className="mt-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div className="min-w-0">
            <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest ${STATUS_TONE[p.status] || ""}`}>
              {STATUS_LABEL[p.status] || p.status}
            </span>
            <h1 data-testid="detail-title" className="font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{p.title}</h1>
            <p className="mt-1 text-sm text-neutral-500">{scopeLabel(p.scope)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {p.selected_professional_id && (
              <Button
                className="bg-[#c65d47] text-white hover:bg-[#a94a37]"
                onClick={() => nav(`/customer/dashboard/workspace/${id}`)}
                data-testid="detail-open-workspace"
              >
                Open Workspace <Sparkles className="ml-1 h-3.5 w-3.5" />
              </Button>
            )}
            {p.status === "draft" && (
              <>
                <Button variant="outline" onClick={() => nav(`/customer/dashboard/projects/${id}/edit`)} data-testid="detail-edit"><Pencil className="mr-1 h-3.5 w-3.5" /> Edit</Button>
                <Button className="bg-[#c65d47] text-white hover:bg-[#a94a37]" onClick={publish} data-testid="detail-publish"><Send className="mr-1 h-3.5 w-3.5" /> Publish</Button>
              </>
            )}
            {p.status !== "draft" && p.status !== "cancelled" && (
              <Button variant="ghost" onClick={archive} data-testid="detail-archive"><Archive className="mr-1 h-3.5 w-3.5" /> Archive</Button>
            )}
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <div className="rounded-lg border border-[#e5e5e0] bg-white p-4">
            <p className="text-xs uppercase tracking-widest text-neutral-500">Location</p>
            <p className="mt-1 text-sm font-medium">{[p.city, p.state].filter(Boolean).join(", ") || "—"}</p>
            {p.locality && <p className="text-xs text-neutral-500">{p.locality}</p>}
          </div>
          <div className="rounded-lg border border-[#e5e5e0] bg-white p-4">
            <p className="text-xs uppercase tracking-widest text-neutral-500">Budget</p>
            <p className="mt-1 text-sm font-medium">{BUDGET_LABEL[p.budget_range] || "—"}{p.budget_range === "custom" && p.custom_budget ? ` · ₹${p.custom_budget}` : ""}</p>
          </div>
          <div className="rounded-lg border border-[#e5e5e0] bg-white p-4">
            <p className="text-xs uppercase tracking-widest text-neutral-500">Timeline</p>
            <p className="mt-1 text-sm font-medium">{p.expected_timeline || "Flexible"}</p>
            {p.preferred_start_date && <p className="text-xs text-neutral-500">Start: {p.preferred_start_date}</p>}
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-[#e5e5e0] bg-white p-6">
          <p className="font-display text-sm font-bold uppercase tracking-widest">Services</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(p.services || []).length ? p.services.map((s) => (
              <span key={s} className="rounded-full border border-[#e5e5e0] bg-[#f8f8f6] px-2.5 py-0.5 text-xs">{s}</span>
            )) : <p className="text-sm text-neutral-500">No services selected.</p>}
          </div>
        </div>

        {p.description && (
          <div className="mt-4 rounded-lg border border-[#e5e5e0] bg-white p-6">
            <p className="font-display text-sm font-bold uppercase tracking-widest">Description</p>
            <p className="mt-2 whitespace-pre-line text-sm text-neutral-700">{p.description}</p>
          </div>
        )}

        {(p.dimensions && !p.dimensions.unknown && (p.dimensions.wall_length || p.dimensions.ceiling_area || p.dimensions.room_length || p.dimensions.estimated_area)) ? (
          <div className="mt-4 rounded-lg border border-[#e5e5e0] bg-white p-6">
            <p className="font-display text-sm font-bold uppercase tracking-widest">Dimensions ({p.dimensions.unit})</p>
            <ul className="mt-2 space-y-1 text-sm text-neutral-700">
              {p.dimensions.wall_length ? <li>Wall: {p.dimensions.wall_length} × {p.dimensions.wall_height || "?"}</li> : null}
              {p.dimensions.ceiling_area ? <li>Ceiling area: {p.dimensions.ceiling_area}</li> : null}
              {p.dimensions.room_length ? <li>Room: {p.dimensions.room_length} × {p.dimensions.room_width || "?"}</li> : null}
              {p.dimensions.estimated_area ? <li>Approx area: {p.dimensions.estimated_area}</li> : null}
              {p.dimensions.note ? <li className="text-neutral-500">Note: {p.dimensions.note}</li> : null}
            </ul>
          </div>
        ) : null}

        {p.preferences && (p.preferences.style || p.preferences.materials || p.preferences.quality || p.preferences.timeline_preference || p.preferences.other) && (
          <div className="mt-4 rounded-lg border border-[#e5e5e0] bg-white p-6">
            <p className="font-display text-sm font-bold uppercase tracking-widest">Preferences</p>
            <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
              {p.preferences.style && <div><dt className="text-xs text-neutral-500">Style</dt><dd>{p.preferences.style}</dd></div>}
              {p.preferences.materials && <div><dt className="text-xs text-neutral-500">Materials</dt><dd>{p.preferences.materials}</dd></div>}
              {p.preferences.quality && <div><dt className="text-xs text-neutral-500">Quality</dt><dd className="capitalize">{p.preferences.quality}</dd></div>}
              {p.preferences.timeline_preference && <div><dt className="text-xs text-neutral-500">Timeline</dt><dd className="capitalize">{p.preferences.timeline_preference}</dd></div>}
              {p.preferences.other && <div className="sm:col-span-2"><dt className="text-xs text-neutral-500">Other</dt><dd>{p.preferences.other}</dd></div>}
            </dl>
          </div>
        )}

        <div className="mt-4 rounded-lg border border-[#e5e5e0] bg-white p-6">
          <p className="font-display text-sm font-bold uppercase tracking-widest">References ({files.length})</p>
          {files.length ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {files.map((f) => (
                <div key={f.id} className="rounded-md border border-[#e5e5e0] bg-white p-2" data-testid={`detail-file-${f.id}`}>
                  {f.data_url ? (
                    <img src={f.data_url} alt={f.file_name} className="aspect-video w-full rounded object-cover" />
                  ) : (
                    <div className="flex aspect-video items-center justify-center rounded bg-[#f8f8f6]">
                      {(f.file_type || "").startsWith("image/") ? <ImageIcon className="h-8 w-8 text-neutral-400" /> : <FileText className="h-8 w-8 text-neutral-400" />}
                    </div>
                  )}
                  <p className="mt-2 truncate text-xs font-semibold">{f.file_name}</p>
                  <p className="text-[10px] text-neutral-500">{Math.round((f.file_size || 0) / 1024)} KB</p>
                </div>
              ))}
            </div>
          ) : <p className="mt-2 text-sm text-neutral-500">No reference files uploaded.</p>}
        </div>

        <div className="mt-6 flex items-center justify-between text-xs text-neutral-500">
          <span>Created {new Date(p.created_at).toLocaleString()}</span>
          {p.published_at && <span>Published {new Date(p.published_at).toLocaleString()}</span>}
        </div>

        {/* Proposals section */}
        <div className="mt-8 rounded-lg border border-[#e5e5e0] bg-white p-6" data-testid="detail-proposals-section">
          <div className="flex items-center justify-between">
            <p className="font-display text-sm font-bold uppercase tracking-widest">Proposals ({proposals?.length ?? "…"})</p>
            {p.selected_proposal_id && (
              <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-emerald-800">
                Professional selected
              </span>
            )}
          </div>

          {proposals === null && <p className="mt-4 text-sm text-neutral-500">Loading proposals…</p>}
          {proposals && proposals.length === 0 && (
            <div className="mt-4 rounded-md border border-dashed border-[#e5e5e0] bg-[#f8f8f6] p-6 text-center" data-testid="proposals-empty">
              <p className="font-display text-base font-bold">No proposals yet.</p>
              <p className="mt-1 text-xs text-neutral-500">
                {p.status === "draft"
                  ? "Publish this project to start receiving proposals from designers and contractors."
                  : "Rachivo will notify you as soon as a professional applies."}
              </p>
            </div>
          )}

          {proposals && proposals.length > 0 && (
            <div className="mt-4 space-y-4">
              {proposals.map((pr) => {
                const pro = pr.professional || {};
                const initials = (pro.full_name || "R").split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase();
                return (
                  <div key={pr.id} className="rounded-lg border border-[#e5e5e0] bg-[#f8f8f6] p-5" data-testid={`proposal-card-${pr.id}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1c2a3a] font-display text-sm font-bold text-white">
                          {pro.profile_photo ? (
                            <img src={pro.profile_photo} alt="" className="h-full w-full rounded-full object-cover" />
                          ) : initials}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-display text-base font-extrabold">{pro.business_name || pro.full_name}</p>
                            {pro.verification_status === "verified" && <BadgeCheck className="h-4 w-4 text-[#c65d47]" />}
                          </div>
                          <p className="text-xs text-neutral-500">
                            {pro.full_name}{pro.role ? ` · ${pro.role}` : ""}{pro.years_experience ? ` · ${pro.years_experience} yrs exp` : ""}
                          </p>
                          <p className="text-xs text-neutral-500">{[pro.city, pro.state].filter(Boolean).join(", ") || "—"}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-display text-lg font-extrabold">{formatAmount(pr)}</p>
                        <p className="text-xs text-neutral-500">{pr.estimated_timeline}</p>
                        <span className={`mt-2 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest ${PROPOSAL_STATUS_TONE[pr.status] || ""}`}>
                          {pr.status.replace(/_/g, " ")}
                        </span>
                      </div>
                    </div>

                    <p className="mt-3 whitespace-pre-line text-sm text-neutral-700">{pr.message}</p>

                    {pr.experience_summary && (
                      <div className="mt-3 rounded-md border border-[#e5e5e0] bg-white p-3 text-xs text-neutral-600">
                        <p className="mb-1 font-semibold uppercase tracking-widest text-neutral-500">Relevant experience</p>
                        <p>{pr.experience_summary}</p>
                      </div>
                    )}
                    {(pr.deliverables && pr.deliverables.length > 0) && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {pr.deliverables.map((d) => (
                          <span key={d} className="rounded-full border border-[#e5e5e0] bg-white px-2 py-0.5 text-xs">{d}</span>
                        ))}
                      </div>
                    )}
                    {pr.terms && (
                      <p className="mt-3 text-xs text-neutral-500"><span className="font-semibold">Terms:</span> {pr.terms}</p>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e5e0] pt-3 text-xs text-neutral-500">
                      <span>Submitted {new Date(pr.created_at).toLocaleString()}</span>
                      <div className="flex flex-wrap items-center gap-2">
                        {pr.status !== "withdrawn" && pr.status !== "rejected" && pr.status !== "accepted" && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => action(pr.id, "shortlist")} data-testid={`action-shortlist-${pr.id}`}>
                              <Star className="mr-1 h-3.5 w-3.5" /> Shortlist
                            </Button>
                            <Button size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => action(pr.id, "accept")} data-testid={`action-accept-${pr.id}`}>
                              <Check className="mr-1 h-3.5 w-3.5" /> Accept
                            </Button>
                            <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => action(pr.id, "reject")} data-testid={`action-reject-${pr.id}`}>
                              <X className="mr-1 h-3.5 w-3.5" /> Reject
                            </Button>
                          </>
                        )}
                        <Button size="sm" variant="ghost" disabled title="Messaging arrives in a future phase" data-testid={`action-message-${pr.id}`}>
                          <MessageSquare className="mr-1 h-3.5 w-3.5" /> Message
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
