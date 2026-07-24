import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import DashboardLayout from "@/components/DashboardLayout";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Send, Archive, Pencil, FileText, ImageIcon, MapPin, Calendar, IndianRupee } from "lucide-react";
import { scopeLabel, STATUS_LABEL, STATUS_TONE, BUDGET_LABEL } from "@/lib/projectSchema";
import { toast } from "sonner";

export default function ProjectDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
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
  useEffect(() => { load(); }, [id]);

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
      </div>
    </DashboardLayout>
  );
}
