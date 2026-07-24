import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import DashboardLayout from "@/components/DashboardLayout";
import api, { formatApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  ArrowLeft, MapPin, IndianRupee, Calendar, Users, Sparkles, Send, FileText, ImageIcon,
} from "lucide-react";
import { BUDGET_LABEL, scopeLabel, STATUS_LABEL, STATUS_TONE } from "@/lib/projectSchema";
import { toast } from "sonner";

export default function MarketplaceProjectDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const role = user?.primary_role;
  const [data, setData] = useState(null);
  const [openModal, setOpenModal] = useState(false);
  const nav = useNavigate();

  const load = async () => {
    try {
      const { data } = await api.get(`/marketplace/projects/${id}`);
      setData(data);
    } catch (e) {
      toast.error(e.response?.data?.detail || "Project not found");
      nav(`/${role}/dashboard/discover`);
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [id]);

  if (!data) {
    return <DashboardLayout><p className="text-sm text-neutral-500">Loading…</p></DashboardLayout>;
  }
  const p = data.project;
  const files = p.files || [];
  const hasProposal = p.my_proposal && p.my_proposal.status !== "withdrawn";

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-4xl" data-testid="mkt-detail-page">
        <Link to={`/${role}/dashboard/discover`} className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-500 hover:text-[#c65d47]">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Find Projects
        </Link>

        <div className="mt-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest ${STATUS_TONE[p.status] || ""}`}>
                {STATUS_LABEL[p.status] || p.status}
              </span>
              {p.is_relevant && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#c65d47]/30 bg-[#c65d47]/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-[#7a3423]">
                  <Sparkles className="h-3 w-3" /> Relevant to your services
                </span>
              )}
            </div>
            <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl" data-testid="mkt-detail-title">{p.title}</h1>
            <p className="mt-1 text-sm text-neutral-500">{scopeLabel(p.scope)}</p>
          </div>
          {hasProposal ? (
            <Button
              variant="outline"
              onClick={() => nav(`/${role}/dashboard/proposals`)}
              data-testid="mkt-view-my-proposal"
              className="whitespace-nowrap"
            >
              You already applied · View proposal
            </Button>
          ) : (
            <Button
              onClick={() => setOpenModal(true)}
              className="whitespace-nowrap bg-[#c65d47] text-white hover:bg-[#a94a37]"
              data-testid="mkt-submit-proposal-btn"
            >
              <Send className="mr-1 h-4 w-4" /> Submit Proposal
            </Button>
          )}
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
          <p className="font-display text-sm font-bold uppercase tracking-widest">Services requested</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(p.services || []).length ? p.services.map((s) => (
              <span key={s} className="rounded-full border border-[#e5e5e0] bg-[#f8f8f6] px-2.5 py-0.5 text-xs">{s}</span>
            )) : <p className="text-sm text-neutral-500">—</p>}
          </div>
        </div>

        {p.description && (
          <div className="mt-4 rounded-lg border border-[#e5e5e0] bg-white p-6">
            <p className="font-display text-sm font-bold uppercase tracking-widest">Project description</p>
            <p className="mt-2 whitespace-pre-line text-sm text-neutral-700">{p.description}</p>
          </div>
        )}

        {p.dimensions && !p.dimensions.unknown && (p.dimensions.wall_length || p.dimensions.ceiling_area || p.dimensions.room_length || p.dimensions.estimated_area) ? (
          <div className="mt-4 rounded-lg border border-[#e5e5e0] bg-white p-6">
            <p className="font-display text-sm font-bold uppercase tracking-widest">Dimensions ({p.dimensions.unit})</p>
            <ul className="mt-2 space-y-1 text-sm text-neutral-700">
              {p.dimensions.wall_length ? <li>Wall: {p.dimensions.wall_length} × {p.dimensions.wall_height || "?"}</li> : null}
              {p.dimensions.ceiling_area ? <li>Ceiling area: {p.dimensions.ceiling_area}</li> : null}
              {p.dimensions.room_length ? <li>Room: {p.dimensions.room_length} × {p.dimensions.room_width || "?"}</li> : null}
              {p.dimensions.estimated_area ? <li>Approx area: {p.dimensions.estimated_area}</li> : null}
            </ul>
          </div>
        ) : null}

        {p.preferences && (p.preferences.style || p.preferences.materials || p.preferences.quality || p.preferences.other) && (
          <div className="mt-4 rounded-lg border border-[#e5e5e0] bg-white p-6">
            <p className="font-display text-sm font-bold uppercase tracking-widest">Style &amp; preferences</p>
            <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
              {p.preferences.style && <div><dt className="text-xs text-neutral-500">Style</dt><dd>{p.preferences.style}</dd></div>}
              {p.preferences.materials && <div><dt className="text-xs text-neutral-500">Materials</dt><dd>{p.preferences.materials}</dd></div>}
              {p.preferences.quality && <div><dt className="text-xs text-neutral-500">Quality</dt><dd className="capitalize">{p.preferences.quality}</dd></div>}
              {p.preferences.other && <div className="sm:col-span-2"><dt className="text-xs text-neutral-500">Other</dt><dd>{p.preferences.other}</dd></div>}
            </dl>
          </div>
        )}

        <div className="mt-4 rounded-lg border border-[#e5e5e0] bg-white p-6">
          <p className="font-display text-sm font-bold uppercase tracking-widest">References ({files.length})</p>
          {files.length ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {files.map((f) => (
                <div key={f.id} className="rounded-md border border-[#e5e5e0] bg-white p-2">
                  {f.data_url ? (
                    <img src={f.data_url} alt={f.file_name} className="aspect-video w-full rounded object-cover" />
                  ) : (
                    <div className="flex aspect-video items-center justify-center rounded bg-[#f8f8f6]">
                      {(f.file_type || "").startsWith("image/") ? <ImageIcon className="h-8 w-8 text-neutral-400" /> : <FileText className="h-8 w-8 text-neutral-400" />}
                    </div>
                  )}
                  <p className="mt-2 truncate text-xs font-semibold">{f.file_name}</p>
                </div>
              ))}
            </div>
          ) : <p className="mt-2 text-sm text-neutral-500">Customer didn&apos;t attach any references.</p>}
        </div>

        <div className="mt-4 rounded-lg border border-[#e5e5e0] bg-white p-6">
          <p className="font-display text-sm font-bold uppercase tracking-widest">Customer</p>
          <div className="mt-3 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1c2a3a] font-display text-sm font-bold text-white">
              {p.customer?.initials || "R"}
            </div>
            <div>
              <p className="text-sm font-semibold">{p.customer?.name}</p>
              <p className="text-xs text-neutral-500">{[p.customer?.city, p.customer?.state].filter(Boolean).join(", ") || "Location private"}</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-neutral-500">
            Contact details are shared only after the customer accepts a proposal.
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between text-xs text-neutral-500">
          <span>Posted {p.published_at ? new Date(p.published_at).toLocaleString() : "—"}</span>
          <span>{p.proposals_count} proposal{p.proposals_count === 1 ? "" : "s"} so far</span>
        </div>
      </div>

      <ProposalModal
        open={openModal}
        onClose={() => setOpenModal(false)}
        onSubmitted={() => { setOpenModal(false); load(); }}
        projectId={p.id}
        role={role}
      />
    </DashboardLayout>
  );
}

function ProposalModal({ open, onClose, onSubmitted, projectId, role }) {
  const [form, setForm] = useState({
    proposed_amount: "",
    proposed_amount_min: "",
    proposed_amount_max: "",
    estimated_timeline: "",
    message: "",
    experience_summary: "",
    deliverables: [],
    terms: "",
    priceMode: "single", // single | range
  });
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (form.message.trim().length < 10) return setErr("Message must be at least 10 characters.");
    if (!form.estimated_timeline.trim()) return setErr("Estimated timeline is required.");
    setSubmitting(true);
    try {
      const payload = {
        project_id: projectId,
        estimated_timeline: form.estimated_timeline,
        message: form.message,
        experience_summary: form.experience_summary || undefined,
        deliverables: form.deliverables,
        terms: form.terms || undefined,
      };
      if (form.priceMode === "single" && form.proposed_amount !== "") {
        payload.proposed_amount = Number(form.proposed_amount);
      }
      if (form.priceMode === "range") {
        if (form.proposed_amount_min !== "") payload.proposed_amount_min = Number(form.proposed_amount_min);
        if (form.proposed_amount_max !== "") payload.proposed_amount_max = Number(form.proposed_amount_max);
      }
      await api.post("/proposals", payload);
      toast.success("Proposal submitted");
      onSubmitted();
    } catch (e) {
      const msg = formatApiError(e.response?.data?.detail);
      setErr(msg);
      toast.error(msg);
    } finally { setSubmitting(false); }
  };

  const toggleDeliverable = (d) => {
    setForm((s) => ({
      ...s, deliverables: s.deliverables.includes(d)
        ? s.deliverables.filter((x) => x !== d)
        : [...s.deliverables, d],
    }));
  };

  const designerDeliverables = ["2D Floor Plans", "3D Visualization", "Rendered Views", "Design Concept Board", "Material Specs"];

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" data-testid="proposal-modal">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-extrabold">Submit a proposal</DialogTitle>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" data-testid="proposal-form">
          <div>
            <Label>Pricing mode</Label>
            <div className="mt-1 flex gap-2">
              <button
                type="button"
                onClick={() => setForm((s) => ({ ...s, priceMode: "single" }))}
                className={`rounded-md border px-3 py-1.5 text-sm ${form.priceMode === "single" ? "border-[#c65d47] bg-[#c65d47]/10 text-[#7a3423]" : "border-[#e5e5e0] bg-white"}`}
                data-testid="price-mode-single"
              >Single price</button>
              <button
                type="button"
                onClick={() => setForm((s) => ({ ...s, priceMode: "range" }))}
                className={`rounded-md border px-3 py-1.5 text-sm ${form.priceMode === "range" ? "border-[#c65d47] bg-[#c65d47]/10 text-[#7a3423]" : "border-[#e5e5e0] bg-white"}`}
                data-testid="price-mode-range"
              >Price range</button>
            </div>
          </div>

          {form.priceMode === "single" ? (
            <div>
              <Label>Proposed price (₹)</Label>
              <Input type="number" min={0} data-testid="prop-amount"
                value={form.proposed_amount}
                onChange={(e) => setForm({ ...form, proposed_amount: e.target.value })}
                placeholder="e.g. 65000" />
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Min price (₹)</Label>
                <Input type="number" min={0} data-testid="prop-min" value={form.proposed_amount_min}
                  onChange={(e) => setForm({ ...form, proposed_amount_min: e.target.value })} />
              </div>
              <div>
                <Label>Max price (₹)</Label>
                <Input type="number" min={0} data-testid="prop-max" value={form.proposed_amount_max}
                  onChange={(e) => setForm({ ...form, proposed_amount_max: e.target.value })} />
              </div>
            </div>
          )}

          <div>
            <Label>Estimated completion timeline *</Label>
            <Input data-testid="prop-timeline" value={form.estimated_timeline}
              onChange={(e) => setForm({ ...form, estimated_timeline: e.target.value })}
              placeholder="e.g. 3 weeks after material selection" required />
          </div>

          <div>
            <Label>Message to the customer *</Label>
            <Textarea rows={4} data-testid="prop-message" value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="Explain what you will deliver, your approach, and why you're a good fit."
              required minLength={10} />
            <p className="mt-1 text-xs text-neutral-500">Minimum 10 characters.</p>
          </div>

          <div>
            <Label>Relevant experience (optional)</Label>
            <Textarea rows={3} data-testid="prop-experience" value={form.experience_summary}
              onChange={(e) => setForm({ ...form, experience_summary: e.target.value })}
              placeholder="Similar projects you've delivered, years of experience, notable clients." />
          </div>

          {role === "designer" && (
            <div data-testid="prop-deliverables-block">
              <Label>Design deliverables</Label>
              <p className="text-xs text-neutral-500">Deliverables will be uploaded from your own design tools in a future phase.</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                {designerDeliverables.map((d) => {
                  const active = form.deliverables.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleDeliverable(d)}
                      className={`rounded-md border px-3 py-2 text-left text-sm ${active ? "border-[#c65d47] bg-[#c65d47]/10 text-[#7a3423]" : "border-[#e5e5e0] bg-[#f8f8f6]"}`}
                      data-testid={`deliv-${d.toLowerCase().replace(/\s+/g, "-")}`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <Label>Terms &amp; additional notes (optional)</Label>
            <Textarea rows={3} data-testid="prop-terms" value={form.terms}
              onChange={(e) => setForm({ ...form, terms: e.target.value })}
              placeholder="Payment terms, warranty, material handling, etc." />
          </div>

          {err && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" data-testid="proposal-error">{err}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} data-testid="proposal-cancel">Cancel</Button>
            <Button type="submit" disabled={submitting} className="bg-[#c65d47] text-white hover:bg-[#a94a37]" data-testid="proposal-submit">
              <Send className="mr-1 h-4 w-4" /> {submitting ? "Submitting…" : "Submit proposal"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
