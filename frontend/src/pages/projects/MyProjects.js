import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import DashboardLayout from "@/components/DashboardLayout";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { PlusCircle, MapPin, FileText, ArrowRight, Archive, Send, Pencil, Trash2 } from "lucide-react";
import { scopeLabel, STATUS_LABEL, STATUS_TONE } from "@/lib/projectSchema";
import { toast } from "sonner";

export default function MyProjects() {
  const [projects, setProjects] = useState(null);
  const nav = useNavigate();

  const load = async () => {
    const { data } = await api.get("/projects");
    setProjects(data.projects);
  };

  useEffect(() => { load(); }, []);

  const publish = async (id) => {
    try {
      await api.post(`/projects/${id}/publish`);
      toast.success("Project published");
      load();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Could not publish");
    }
  };
  const archive = async (id) => {
    if (!window.confirm("Archive this project?")) return;
    await api.post(`/projects/${id}/archive`);
    toast.success("Project archived");
    load();
  };
  const remove = async (id) => {
    if (!window.confirm("Delete this draft?")) return;
    await api.delete(`/projects/${id}`);
    toast.success("Draft deleted");
    load();
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl" data-testid="my-projects-page">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">Customer · Projects</p>
            <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">My Projects</h1>
            <p className="mt-1 text-sm text-neutral-500">Every interior project you&apos;ve started on Rachivo.</p>
          </div>
          <Button
            data-testid="new-project-btn"
            onClick={() => nav("/customer/dashboard/projects/new")}
            className="h-11 rounded-md bg-[#c65d47] px-5 text-white hover:bg-[#a94a37]"
          >
            <PlusCircle className="mr-2 h-4 w-4" /> Create New Project
          </Button>
        </div>

        {projects === null ? (
          <p className="mt-8 text-sm text-neutral-500">Loading projects…</p>
        ) : projects.length === 0 ? (
          <div className="mt-8 rounded-lg border border-dashed border-[#e5e5e0] bg-white p-12 text-center" data-testid="projects-empty">
            <p className="font-display text-xl font-extrabold">No projects yet.</p>
            <p className="mt-2 text-sm text-neutral-500">
              Rachivo supports every scale — from a single ceiling to a complete villa. Post your first project to invite the right professionals.
            </p>
            <Button
              onClick={() => nav("/customer/dashboard/projects/new")}
              className="mt-6 h-11 rounded-md bg-[#c65d47] px-6 text-white hover:bg-[#a94a37]"
              data-testid="create-first-project"
            >
              Create Your First Project <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {projects.map((p) => (
              <div key={p.id} data-testid={`project-card-${p.id}`} className="rounded-lg border border-[#e5e5e0] bg-white p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest ${STATUS_TONE[p.status] || ""}`}>
                      {STATUS_LABEL[p.status] || p.status}
                    </span>
                    <h3 className="font-display mt-2 truncate text-lg font-extrabold">{p.title}</h3>
                    <p className="mt-1 text-xs text-neutral-500">{scopeLabel(p.scope)}</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {(p.services || []).slice(0, 4).map((s) => (
                    <span key={s} className="rounded-full border border-[#e5e5e0] bg-[#f8f8f6] px-2 py-0.5 text-xs text-neutral-700">{s}</span>
                  ))}
                  {(p.services || []).length > 4 && (
                    <span className="rounded-full border border-[#e5e5e0] bg-white px-2 py-0.5 text-xs text-neutral-500">+{p.services.length - 4}</span>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-neutral-500">
                  <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {p.city || "Location TBD"}</span>
                  <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5" /> {p.file_count || 0} files</span>
                  <span>Created {new Date(p.created_at).toLocaleDateString()}</span>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#efece6] pt-4">
                  <Link
                    to={`/customer/dashboard/projects/${p.id}`}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-[#111] hover:text-[#c65d47]"
                    data-testid={`project-view-${p.id}`}
                  >
                    View <ArrowRight className="h-4 w-4" />
                  </Link>
                  <div className="flex items-center gap-2">
                    {p.status === "draft" && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => nav(`/customer/dashboard/projects/${p.id}/edit`)} data-testid={`project-edit-${p.id}`}>
                          <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
                        </Button>
                        <Button size="sm" className="bg-[#c65d47] text-white hover:bg-[#a94a37]" onClick={() => publish(p.id)} data-testid={`project-publish-${p.id}`}>
                          <Send className="mr-1 h-3.5 w-3.5" /> Publish
                        </Button>
                        <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => remove(p.id)} data-testid={`project-delete-${p.id}`}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                    {p.status !== "draft" && p.status !== "cancelled" && (
                      <Button size="sm" variant="ghost" onClick={() => archive(p.id)} data-testid={`project-archive-${p.id}`}>
                        <Archive className="mr-1 h-3.5 w-3.5" /> Archive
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
