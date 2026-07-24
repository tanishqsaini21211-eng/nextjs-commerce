import React, { useEffect, useRef, useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/context/AuthContext";
import api, { formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Star, Plus, Pencil, Trash2, UploadCloud, X, ImageIcon, FileText } from "lucide-react";
import { toast } from "sonner";

const CATEGORIES = {
  designer: ["Living Room", "Bedroom", "Kitchen", "Bathroom", "Complete Home", "Office", "Commercial Interior"],
  contractor: ["False Ceiling", "Wallpaper", "Flooring", "Modular Kitchen", "Wardrobe", "Wall Panels", "Interior Execution", "Commercial Execution"],
};

export default function PortfolioManager() {
  const { user } = useAuth();
  const role = user?.primary_role;
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null); // portfolio project object
  const [openForm, setOpenForm] = useState(false);
  const fileRef = useRef(null);
  const [uploadFor, setUploadFor] = useState(null);

  const load = async () => {
    const { data } = await api.get("/portfolio/mine");
    setItems(data.portfolio);
  };
  useEffect(() => { load(); }, []);

  const remove = async (id) => {
    if (!window.confirm("Delete this portfolio project?")) return;
    await api.delete(`/portfolio/${id}`);
    toast.success("Deleted");
    load();
  };
  const toggleFeature = async (p) => {
    await api.patch(`/portfolio/${p.id}`, { is_featured: !p.is_featured });
    load();
  };
  const removeMedia = async (portfolioId, mid) => {
    await api.delete(`/portfolio/${portfolioId}/media/${mid}`);
    load();
  };
  const uploadMedia = async (list) => {
    if (!uploadFor) return;
    for (const f of list) {
      if (f.size > 5 * 1024 * 1024) { toast.error(`${f.name} > 5MB`); continue; }
      const fd = new FormData();
      fd.append("file", f);
      try {
        await api.post(`/portfolio/${uploadFor}/media`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
    }
    setUploadFor(null);
    load();
    toast.success("Media uploaded");
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-5xl" data-testid="portfolio-page">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">{role} · Trust</p>
            <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Portfolio</h1>
            <p className="mt-1 text-sm text-neutral-500">Self-reported past projects. Rachivo-verified badges are earned by projects completed on the platform.</p>
          </div>
          <Button className="bg-[#c65d47] text-white hover:bg-[#a94a37]" onClick={() => { setEditing(null); setOpenForm(true); }} data-testid="portfolio-new">
            <Plus className="mr-1 h-4 w-4" /> Add project
          </Button>
        </div>

        {items === null ? (
          <p className="mt-8 text-sm text-neutral-500">Loading…</p>
        ) : items.length === 0 ? (
          <div className="mt-8 rounded-lg border border-dashed border-[#e5e5e0] bg-white p-12 text-center" data-testid="portfolio-empty">
            <p className="font-display text-lg font-extrabold">No portfolio projects yet.</p>
            <p className="mt-1 text-sm text-neutral-500">Add your best past work to attract customers.</p>
          </div>
        ) : (
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            {items.map((p) => (
              <div key={p.id} className="rounded-lg border border-[#e5e5e0] bg-white p-5" data-testid={`portfolio-card-${p.id}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full border border-[#e5e5e0] bg-[#f8f8f6] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest">Self-Reported</span>
                      {p.is_featured && <span className="rounded-full border border-[#c65d47]/30 bg-[#c65d47]/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-[#7a3423]">Featured</span>}
                    </div>
                    <h3 className="font-display mt-1 truncate text-lg font-extrabold">{p.title}</h3>
                    <p className="text-xs text-neutral-500">{p.category || "—"} · {p.location || "—"} · {p.completion_year || "—"}</p>
                  </div>
                </div>
                {p.description && <p className="mt-3 line-clamp-3 text-sm text-neutral-700">{p.description}</p>}
                {p.media && p.media.length > 0 && (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {p.media.slice(0, 6).map((m) => (
                      <div key={m.id} className="relative">
                        {m.data_url ? (
                          <img src={m.data_url} alt="" className="aspect-square w-full rounded object-cover" />
                        ) : (
                          <div className="flex aspect-square items-center justify-center rounded bg-[#f8f8f6]"><FileText className="h-5 w-5 text-neutral-400" /></div>
                        )}
                        <button
                          onClick={() => removeMedia(p.id, m.id)}
                          className="absolute right-1 top-1 rounded-full bg-white/90 p-0.5 text-neutral-500 hover:text-red-600"
                          data-testid={`portfolio-media-remove-${m.id}`}
                        ><X className="h-3 w-3" /></button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#efece6] pt-3 text-xs">
                  <button onClick={() => toggleFeature(p)} className="text-[#c65d47] hover:underline" data-testid={`portfolio-toggle-featured-${p.id}`}>
                    {p.is_featured ? "Unfeature" : "Mark featured"}
                  </button>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => { setUploadFor(p.id); setTimeout(() => fileRef.current?.click(), 50); }} data-testid={`portfolio-upload-${p.id}`}>
                      <UploadCloud className="mr-1 h-3.5 w-3.5" /> Upload
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => { setEditing(p); setOpenForm(true); }} data-testid={`portfolio-edit-${p.id}`}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => remove(p.id)} data-testid={`portfolio-delete-${p.id}`}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <input ref={fileRef} type="file" multiple hidden onChange={(e) => uploadMedia(Array.from(e.target.files || []))} data-testid="portfolio-file-input" />
      </div>

      <PortfolioForm
        open={openForm}
        editing={editing}
        onClose={() => setOpenForm(false)}
        onSaved={() => { setOpenForm(false); load(); }}
        role={role}
      />
    </DashboardLayout>
  );
}

function PortfolioForm({ open, editing, onClose, onSaved, role }) {
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (open) {
      setForm(editing ? {
        title: editing.title || "", category: editing.category || "", description: editing.description || "",
        location: editing.location || "", completion_year: editing.completion_year || "",
        project_size: editing.project_size || "",
        services_provided: (editing.services_provided || []).join(", "),
      } : {
        title: "", category: "", description: "", location: "", completion_year: "", project_size: "", services_provided: "",
      });
      setErr("");
    }
  }, [open, editing]);

  const save = async (e) => {
    e.preventDefault();
    if (!form.title?.trim()) return setErr("Title is required.");
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        category: form.category || null,
        description: form.description || null,
        location: form.location || null,
        completion_year: form.completion_year ? Number(form.completion_year) : null,
        project_size: form.project_size || null,
        services_provided: form.services_provided ? form.services_provided.split(",").map((s) => s.trim()).filter(Boolean) : [],
      };
      if (editing) await api.patch(`/portfolio/${editing.id}`, payload);
      else await api.post("/portfolio", payload);
      toast.success(editing ? "Updated" : "Portfolio project added");
      onSaved();
    } catch (e) {
      const msg = formatApiError(e.response?.data?.detail);
      setErr(msg); toast.error(msg);
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" data-testid="portfolio-form-dialog">
        <DialogHeader><DialogTitle className="font-display text-2xl font-extrabold">{editing ? "Edit portfolio project" : "New portfolio project"}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-3" data-testid="portfolio-form">
          <div><Label>Title *</Label><Input value={form.title || ""} onChange={(e) => setForm({ ...form, title: e.target.value })} required data-testid="portfolio-title" /></div>
          <div>
            <Label>Category</Label>
            <Select value={form.category || "none"} onValueChange={(v) => setForm({ ...form, category: v === "none" ? "" : v })}>
              <SelectTrigger data-testid="portfolio-category"><SelectValue placeholder="Pick a category" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— None —</SelectItem>
                {(CATEGORIES[role] || []).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div><Label>Location</Label><Input value={form.location || ""} onChange={(e) => setForm({ ...form, location: e.target.value })} data-testid="portfolio-location" /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Completion year</Label><Input type="number" min={1970} max={2100} value={form.completion_year || ""} onChange={(e) => setForm({ ...form, completion_year: e.target.value })} data-testid="portfolio-year" /></div>
            <div><Label>Project size</Label><Input value={form.project_size || ""} onChange={(e) => setForm({ ...form, project_size: e.target.value })} placeholder="e.g. 1200 sqft" data-testid="portfolio-size" /></div>
          </div>
          <div><Label>Services provided (comma separated)</Label><Input value={form.services_provided || ""} onChange={(e) => setForm({ ...form, services_provided: e.target.value })} placeholder="Interior Design, 3D Visualization" data-testid="portfolio-services" /></div>
          <div><Label>Description</Label><Textarea rows={4} value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} data-testid="portfolio-description" /></div>
          {err && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving} className="bg-[#c65d47] text-white hover:bg-[#a94a37]" data-testid="portfolio-save">{saving ? "Saving…" : (editing ? "Update" : "Add project")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
