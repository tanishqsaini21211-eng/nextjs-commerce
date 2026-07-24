import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/context/AuthContext";
import api, { formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ArrowLeft, Send, UploadCloud, MapPin, IndianRupee, Calendar, FileText, ImageIcon,
  X, Sparkles, BadgeCheck, Check, MessageSquare, Activity, Folder, Info, Star,
} from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { BUDGET_LABEL, scopeLabel } from "@/lib/projectSchema";
import { toast } from "sonner";

const WORKSPACE_STATUS_LABEL = {
  professional_selected: "Professional Selected",
  discussion: "Discussion",
  in_progress: "In Progress",
  awaiting_customer_review: "Awaiting Customer Review",
  revision_required: "Revision Required",
  completed: "Completed",
  cancelled: "Cancelled",
};
const WORKSPACE_STATUS_TONE = {
  professional_selected: "bg-blue-50 text-blue-800 border-blue-300",
  discussion: "bg-[#c65d47]/10 text-[#7a3423] border-[#c65d47]/30",
  in_progress: "bg-amber-50 text-amber-800 border-amber-300",
  awaiting_customer_review: "bg-purple-50 text-purple-800 border-purple-300",
  revision_required: "bg-red-50 text-red-800 border-red-300",
  completed: "bg-emerald-50 text-emerald-800 border-emerald-300",
  cancelled: "bg-neutral-200 text-neutral-600 border-neutral-300",
};

const TABS = [
  { key: "overview", label: "Overview", icon: Info },
  { key: "messages", label: "Messages", icon: MessageSquare },
  { key: "files", label: "Files", icon: Folder },
  { key: "activity", label: "Activity", icon: Activity },
];

export default function Workspace() {
  const { id } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("overview");
  const [messages, setMessages] = useState([]);
  const [activity, setActivity] = useState([]);
  const [msgText, setMsgText] = useState("");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [existingReview, setExistingReview] = useState(null);
  const fileInput = useRef(null);
  const chatEndRef = useRef(null);

  const loadWorkspace = useCallback(async () => {
    try {
      const { data } = await api.get(`/workspace/${id}`);
      setData(data);
      // Load existing review (if any) for this project
      try {
        const r = await api.get(`/reviews/for-project/${id}`);
        setExistingReview(r.data.review);
      } catch { setExistingReview(null); }
    } catch (e) {
      toast.error(e.response?.data?.detail || "Workspace unavailable");
      nav(-1);
    }
  }, [id, nav]);
  const loadMessages = useCallback(async () => {
    const { data } = await api.get(`/projects/${id}/messages`);
    setMessages(data.messages);
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }, [id]);
  const loadActivity = useCallback(async () => {
    const { data } = await api.get(`/projects/${id}/activity`);
    setActivity(data.activity);
  }, [id]);

  useEffect(() => { loadWorkspace(); }, [loadWorkspace]);
  useEffect(() => {
    if (!data) return;
    if (tab === "messages") loadMessages();
    if (tab === "activity") loadActivity();
  }, [tab, data, loadMessages, loadActivity]);

  const sendMessage = async (e) => {
    e.preventDefault();
    const text = msgText.trim();
    if (!text) return;
    setSending(true);
    try {
      await api.post(`/projects/${id}/messages`, { text });
      setMsgText("");
      await Promise.all([loadMessages(), loadWorkspace()]);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    } finally { setSending(false); }
  };

  const uploadFiles = async (list) => {
    for (const f of list) {
      if (f.size > 5 * 1024 * 1024) { toast.error(`${f.name} is larger than 5MB`); continue; }
      const fd = new FormData();
      fd.append("file", f);
      try {
        await api.post(`/projects/${id}/files/upload`, fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      } catch (e) {
        toast.error(formatApiError(e.response?.data?.detail));
      }
    }
    await loadWorkspace();
    if (tab === "activity") loadActivity();
    toast.success("File(s) uploaded");
  };

  const changeStatus = async (status) => {
    setErr("");
    try {
      await api.post(`/projects/${id}/status`, { status });
      toast.success(`Project moved to ${WORKSPACE_STATUS_LABEL[status] || status}`);
      await loadWorkspace();
      if (tab === "activity") loadActivity();
    } catch (e) {
      const msg = formatApiError(e.response?.data?.detail);
      setErr(msg);
      toast.error(msg);
    }
  };

  if (!data) {
    return <DashboardLayout><p className="text-sm text-neutral-500">Loading workspace…</p></DashboardLayout>;
  }
  const { project: p, professional, customer, accepted_proposal: prop, counts, files, allowed_transitions, role } = data;

  const backHref = role === "customer" ? `/customer/dashboard/projects/${p.id}` : `/${role}/dashboard/proposals`;
  const proInitials = (professional?.full_name || "P").split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase();
  const custInitials = (customer?.full_name || "C").split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase();

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-5xl" data-testid="workspace-page">
        <Link to={backHref} className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-500 hover:text-[#c65d47]">
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </Link>

        <div className="mt-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div className="min-w-0">
            <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest ${WORKSPACE_STATUS_TONE[p.status] || ""}`} data-testid="workspace-status">
              {WORKSPACE_STATUS_LABEL[p.status] || p.status}
            </span>
            <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl" data-testid="workspace-title">{p.title}</h1>
            <p className="mt-1 text-sm text-neutral-500">{scopeLabel(p.scope)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2" data-testid="workspace-actions">
            {p.status === "completed" && role === "customer" && !existingReview && (
              <Button className="bg-[#c65d47] text-white hover:bg-[#a94a37]" onClick={() => setReviewOpen(true)} data-testid="ws-leave-review">
                <Star className="mr-1 h-3.5 w-3.5" /> Leave a review
              </Button>
            )}
            {existingReview && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800" data-testid="ws-review-badge">
                <Star className="h-3 w-3 fill-emerald-800" /> Reviewed · {existingReview.rating}/5
              </span>
            )}
            {allowed_transitions?.map((s) => (
              <Button
                key={s}
                size="sm"
                variant={s === "cancelled" ? "outline" : "default"}
                className={s === "completed" ? "bg-emerald-600 text-white hover:bg-emerald-700"
                          : s === "cancelled" ? "text-red-600 hover:bg-red-50 border-red-200"
                          : s === "revision_required" ? "bg-red-600 text-white hover:bg-red-700"
                          : "bg-[#c65d47] text-white hover:bg-[#a94a37]"}
                onClick={() => changeStatus(s)}
                data-testid={`ws-transition-${s}`}
              >
                {s === "completed" && <Check className="mr-1 h-3.5 w-3.5" />}
                {WORKSPACE_STATUS_LABEL[s]}
              </Button>
            ))}
          </div>
        </div>

        {err && <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}

        {/* Tabs */}
        <div className="mt-6 border-b border-[#e5e5e0]" data-testid="workspace-tabs">
          <div className="-mb-px flex gap-1 overflow-x-auto whitespace-nowrap">
            {TABS.map((t) => {
              const Icon = t.icon;
              const badge = t.key === "messages" ? counts?.unread_messages : null;
              return (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  data-testid={`tab-${t.key}`}
                  className={`inline-flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
                    tab === t.key ? "border-[#c65d47] text-[#111]" : "border-transparent text-neutral-500 hover:text-[#111]"
                  }`}
                >
                  <Icon className="h-4 w-4" /> {t.label}
                  {badge > 0 && (
                    <span className="ml-1 rounded-full bg-[#c65d47] px-1.5 py-0.5 text-[10px] font-bold text-white">{badge}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {tab === "overview" && (
          <div className="mt-6 space-y-4" data-testid="tab-overview-panel">
            <div className="grid gap-4 md:grid-cols-2">
              {/* Selected professional */}
              <div className="rounded-lg border border-[#e5e5e0] bg-white p-6" data-testid="ws-professional-card">
                <p className="font-display text-xs uppercase tracking-widest text-neutral-500">Selected professional</p>
                <div className="mt-3 flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#1c2a3a] font-display text-sm font-bold text-white">
                    {professional?.profile_photo ? <img src={professional.profile_photo} alt="" className="h-full w-full rounded-full object-cover" /> : proInitials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-display text-base font-extrabold">{professional?.business_name || professional?.full_name}</p>
                      {professional?.verification_status === "verified" && <BadgeCheck className="h-4 w-4 text-[#c65d47]" />}
                    </div>
                    <p className="text-xs text-neutral-500">{professional?.full_name} · {professional?.role}</p>
                    <p className="text-xs text-neutral-500">{[professional?.city, professional?.state].filter(Boolean).join(", ")}</p>
                  </div>
                </div>
              </div>
              {/* Customer */}
              <div className="rounded-lg border border-[#e5e5e0] bg-white p-6" data-testid="ws-customer-card">
                <p className="font-display text-xs uppercase tracking-widest text-neutral-500">Customer</p>
                <div className="mt-3 flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#c65d47] font-display text-sm font-bold text-white">
                    {customer?.profile_photo ? <img src={customer.profile_photo} alt="" className="h-full w-full rounded-full object-cover" /> : custInitials}
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-base font-extrabold">{customer?.full_name}</p>
                    <p className="text-xs text-neutral-500">{[customer?.city, customer?.state].filter(Boolean).join(", ")}</p>
                  </div>
                </div>
                <p className="mt-3 text-xs text-neutral-500">
                  Communication happens in-app for security. Use the Messages tab.
                </p>
              </div>
            </div>

            {/* Accepted proposal + project meta */}
            <div className="rounded-lg border border-[#e5e5e0] bg-white p-6">
              <p className="font-display text-xs uppercase tracking-widest text-neutral-500">Accepted proposal</p>
              <div className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
                <div><dt className="text-xs text-neutral-500">Price</dt><dd className="font-display text-lg font-extrabold">{prop?.proposed_amount ? `₹${prop.proposed_amount.toLocaleString("en-IN")}` : (prop?.proposed_amount_min ? `₹${prop.proposed_amount_min.toLocaleString("en-IN")} – ₹${(prop.proposed_amount_max ?? 0).toLocaleString("en-IN")}` : "Price on request")}</dd></div>
                <div><dt className="text-xs text-neutral-500">Timeline</dt><dd className="font-medium">{prop?.estimated_timeline || "—"}</dd></div>
                <div><dt className="text-xs text-neutral-500">Deliverables</dt><dd className="flex flex-wrap gap-1">{(prop?.deliverables || []).map((d) => <span key={d} className="rounded-full border border-[#e5e5e0] bg-[#f8f8f6] px-2 py-0.5 text-xs">{d}</span>) || "—"}</dd></div>
              </div>
              {prop?.message && (
                <div className="mt-4 rounded-md border border-[#e5e5e0] bg-[#f8f8f6] p-3 text-sm text-neutral-700">
                  {prop.message}
                </div>
              )}
            </div>

            {/* Project meta */}
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-lg border border-[#e5e5e0] bg-white p-4">
                <p className="text-xs uppercase tracking-widest text-neutral-500">Location</p>
                <p className="mt-1 text-sm font-medium">{[p.city, p.state].filter(Boolean).join(", ") || "—"}</p>
                {p.locality && <p className="text-xs text-neutral-500">{p.locality}</p>}
              </div>
              <div className="rounded-lg border border-[#e5e5e0] bg-white p-4">
                <p className="text-xs uppercase tracking-widest text-neutral-500">Budget</p>
                <p className="mt-1 text-sm font-medium">{BUDGET_LABEL[p.budget_range] || "—"}</p>
              </div>
              <div className="rounded-lg border border-[#e5e5e0] bg-white p-4">
                <p className="text-xs uppercase tracking-widest text-neutral-500">Timeline</p>
                <p className="mt-1 text-sm font-medium">{p.expected_timeline || "Flexible"}</p>
              </div>
            </div>

            {/* Services */}
            <div className="rounded-lg border border-[#e5e5e0] bg-white p-6">
              <p className="font-display text-xs uppercase tracking-widest text-neutral-500">Services</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(p.services || []).map((s) => (
                  <span key={s} className="rounded-full border border-[#e5e5e0] bg-[#f8f8f6] px-2.5 py-0.5 text-xs">{s}</span>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "messages" && (
          <div className="mt-6 flex h-[65vh] flex-col rounded-lg border border-[#e5e5e0] bg-white" data-testid="tab-messages-panel">
            <div className="flex-1 overflow-y-auto p-5">
              {messages.length === 0 ? (
                <div className="mt-8 text-center">
                  <p className="font-display text-lg font-bold">Start the conversation.</p>
                  <p className="mt-1 text-sm text-neutral-500">Discuss scope, dimensions, materials and timelines before work begins.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {messages.map((m) => {
                    const mine = m.sender_id === user.id;
                    return (
                      <div key={m.id} data-testid={`msg-${m.id}`} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                        <div className={`max-w-[80%] rounded-lg px-3 py-2 text-sm shadow-sm ${mine ? "bg-[#111] text-white" : "bg-[#f8f8f6] text-neutral-800 border border-[#e5e5e0]"}`}>
                          <p className="whitespace-pre-line">{m.text}</p>
                          <p className={`mt-1 text-[10px] ${mine ? "text-white/60" : "text-neutral-500"}`}>
                            {new Date(m.created_at).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatEndRef} />
                </div>
              )}
            </div>
            <form onSubmit={sendMessage} className="border-t border-[#e5e5e0] p-3" data-testid="message-form">
              <div className="flex items-end gap-2">
                <Textarea
                  data-testid="msg-input"
                  rows={2}
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Type a message…"
                  className="resize-none"
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(e); } }}
                />
                <Button type="submit" disabled={sending || !msgText.trim()} className="bg-[#c65d47] text-white hover:bg-[#a94a37]" data-testid="msg-send">
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </form>
          </div>
        )}

        {tab === "files" && (
          <div className="mt-6 space-y-4" data-testid="tab-files-panel">
            <div className="rounded-lg border border-[#e5e5e0] bg-white p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-display text-sm font-bold uppercase tracking-widest">Project files</p>
                  <p className="text-xs text-neutral-500">Customer references, designer files, and progress photos.</p>
                </div>
                <Button onClick={() => fileInput.current?.click()} className="bg-[#111] text-white hover:bg-black" data-testid="ws-upload-btn">
                  <UploadCloud className="mr-1 h-4 w-4" /> Upload
                </Button>
                <input
                  ref={fileInput}
                  type="file"
                  multiple
                  hidden
                  data-testid="ws-file-input"
                  onChange={(e) => uploadFiles(Array.from(e.target.files || []))}
                />
              </div>
              {files.length === 0 ? (
                <p className="mt-4 text-sm text-neutral-500">No files yet.</p>
              ) : (
                <div className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {files.map((f) => (
                    <div key={f.id} className="rounded-md border border-[#e5e5e0] bg-white p-2" data-testid={`ws-file-${f.id}`}>
                      {f.data_url ? (
                        <img src={f.data_url} alt={f.file_name} className="aspect-video w-full rounded object-cover" />
                      ) : (
                        <div className="flex aspect-video items-center justify-center rounded bg-[#f8f8f6]">
                          {(f.file_type || "").startsWith("image/") ? <ImageIcon className="h-8 w-8 text-neutral-400" /> : <FileText className="h-8 w-8 text-neutral-400" />}
                        </div>
                      )}
                      <p className="mt-2 truncate text-xs font-semibold">{f.file_name}</p>
                      <p className="text-[10px] text-neutral-500">{f.uploaded_by_role} · {Math.round((f.file_size || 0) / 1024)} KB</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "activity" && (
          <div className="mt-6 rounded-lg border border-[#e5e5e0] bg-white p-6" data-testid="tab-activity-panel">
            <p className="font-display text-sm font-bold uppercase tracking-widest">Project activity</p>
            {activity.length === 0 ? (
              <p className="mt-4 text-sm text-neutral-500">Nothing recorded yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {activity.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 border-b border-[#efece6] pb-3 last:border-none" data-testid={`activity-${a.id}`}>
                    <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#c65d47]" />
                    <div className="flex-1">
                      <p className="text-sm">{a.description}</p>
                      <p className="text-xs text-neutral-500">{new Date(a.created_at).toLocaleString()} · {a.kind.replace(/_/g, " ")}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <ReviewDialog
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        projectId={id}
        onSubmitted={async () => {
          setReviewOpen(false);
          const r = await api.get(`/reviews/for-project/${id}`);
          setExistingReview(r.data.review);
          toast.success("Review submitted");
        }}
      />
    </DashboardLayout>
  );
}

function ReviewDialog({ open, onClose, projectId, onSubmitted }) {
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (text.trim().length < 10) return setErr("Review must be at least 10 characters.");
    setSubmitting(true); setErr("");
    try {
      await api.post("/reviews", { project_id: projectId, rating, review_text: text });
      onSubmitted();
    } catch (e) {
      const msg = formatApiError(e.response?.data?.detail);
      setErr(msg); toast.error(msg);
    } finally { setSubmitting(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-lg" data-testid="review-dialog">
        <DialogHeader><DialogTitle className="font-display text-2xl font-extrabold">Rate this professional</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-4" data-testid="review-form">
          <div>
            <p className="text-sm font-semibold">Overall rating</p>
            <div className="mt-2 flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  data-testid={`review-star-${n}`}
                  className="p-1"
                  aria-label={`Rate ${n} stars`}
                >
                  <Star className={`h-8 w-8 ${n <= rating ? "fill-[#c65d47] text-[#c65d47]" : "text-neutral-300"}`} />
                </button>
              ))}
              <span className="ml-2 self-center text-sm text-neutral-500">{rating} / 5</span>
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold">Written review</p>
            <Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} data-testid="review-text" placeholder="Tell future customers about your experience — quality, communication, timeliness." required minLength={10} />
          </div>
          {err && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={submitting} className="bg-[#c65d47] text-white hover:bg-[#a94a37]" data-testid="review-submit">
              {submitting ? "Submitting…" : "Submit review"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
