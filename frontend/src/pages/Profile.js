import React, { useEffect, useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/context/AuthContext";
import api, { formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

export default function Profile() {
  const { user, refreshUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [profile, setProfile] = useState({});
  const [completion, setCompletion] = useState(0);
  const [designerServices, setDesignerServices] = useState([]);
  const [contractorSpecs, setContractorSpecs] = useState([]);
  const [form, setForm] = useState({});

  const role = user?.primary_role;

  useEffect(() => {
    (async () => {
      const [meRes, svcRes] = await Promise.all([
        api.get("/profile"),
        api.get("/services"),
      ]);
      setProfile(meRes.data.profile || {});
      setCompletion(meRes.data.completion);
      setForm({
        full_name: meRes.data.user.full_name || "",
        phone: meRes.data.user.phone || "",
        profile_photo: meRes.data.user.profile_photo || "",
        business_name: meRes.data.profile?.business_name || "",
        bio: meRes.data.profile?.bio || "",
        city: meRes.data.profile?.city || "",
        state: meRes.data.profile?.state || "",
        service_area: meRes.data.profile?.service_area || "",
        years_experience: meRes.data.profile?.years_experience || "",
        starting_price: meRes.data.profile?.starting_price || "",
        project_size_range: meRes.data.profile?.project_size_range || "",
        availability_status: meRes.data.profile?.availability_status || "available",
        services: meRes.data.profile?.services || [],
        specializations: meRes.data.profile?.specializations || [],
        service_areas: (meRes.data.profile?.service_areas || []).join(", "),
      });
      setDesignerServices(svcRes.data.designer_services);
      setContractorSpecs(svcRes.data.contractor_specializations);
      setLoading(false);
    })().catch((e) => { setErr(formatApiError(e.response?.data?.detail)); setLoading(false); });
  }, []);

  const toggleItem = (key, val) => {
    setForm((f) => {
      const list = f[key] || [];
      return { ...f, [key]: list.includes(val) ? list.filter((x) => x !== val) : [...list, val] };
    });
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true); setErr("");
    const payload = {
      full_name: form.full_name || undefined,
      phone: form.phone || undefined,
      profile_photo: form.profile_photo || undefined,
      city: form.city || undefined,
      state: form.state || undefined,
      bio: form.bio || undefined,
    };
    if (role === "customer") {
      payload.service_area = form.service_area || undefined;
    }
    if (role === "designer") {
      payload.business_name = form.business_name || undefined;
      payload.years_experience = form.years_experience ? Number(form.years_experience) : undefined;
      payload.starting_price = form.starting_price ? Number(form.starting_price) : undefined;
      payload.availability_status = form.availability_status;
      payload.services = form.services;
      payload.service_areas = form.service_areas ? form.service_areas.split(",").map((s) => s.trim()).filter(Boolean) : [];
    }
    if (role === "contractor") {
      payload.business_name = form.business_name || undefined;
      payload.years_experience = form.years_experience ? Number(form.years_experience) : undefined;
      payload.project_size_range = form.project_size_range || undefined;
      payload.availability_status = form.availability_status;
      payload.specializations = form.specializations;
      payload.service_areas = form.service_areas ? form.service_areas.split(",").map((s) => s.trim()).filter(Boolean) : [];
    }
    try {
      const { data } = await api.patch("/profile", payload);
      setProfile(data.profile);
      setCompletion(data.completion);
      await refreshUser();
      toast.success("Profile updated");
    } catch (e) {
      const msg = formatApiError(e.response?.data?.detail);
      setErr(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <p className="text-sm text-neutral-500">Loading profile…</p>
      </DashboardLayout>
    );
  }

  const initials = (user?.full_name || "R").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-5xl" data-testid="profile-page">
        <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">Profile</p>
        <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
          Your Rachivo {role} profile
        </h1>
        <p className="mt-1 text-sm text-neutral-500">Keep it current — completion drives your discoverability.</p>

        <div className="mt-6 rounded-lg border border-[#e5e5e0] bg-white p-6" data-testid="profile-completion-banner">
          <div className="flex items-center justify-between">
            <p className="font-display text-sm font-bold uppercase tracking-widest">Profile completion</p>
            <p className="font-display text-2xl font-extrabold" data-testid="profile-completion-value">{completion}%</p>
          </div>
          <Progress value={completion} className="mt-3 h-2 bg-[#efece6]" />
        </div>

        <form onSubmit={save} className="mt-8 space-y-8" data-testid="profile-form">
          <section className="rounded-lg border border-[#e5e5e0] bg-white p-6">
            <div className="flex flex-col gap-6 md:flex-row md:items-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#1c2a3a] text-2xl font-display font-bold text-white">
                {form.profile_photo ? (
                  <img src={form.profile_photo} alt="avatar" className="h-full w-full rounded-full object-cover" />
                ) : initials}
              </div>
              <div className="flex-1">
                <Label htmlFor="profile_photo">Profile photo URL</Label>
                <Input id="profile_photo" data-testid="pf-photo" value={form.profile_photo}
                  onChange={(e) => setForm({ ...form, profile_photo: e.target.value })}
                  placeholder="https://…" />
                <p className="mt-1 text-xs text-neutral-500">Uploads land in Phase 2. Paste a public image URL for now.</p>
              </div>
            </div>
          </section>

          <section className="grid gap-4 rounded-lg border border-[#e5e5e0] bg-white p-6 sm:grid-cols-2">
            <div>
              <Label>Full name</Label>
              <Input data-testid="pf-name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </div>
            <div>
              <Label>Phone</Label>
              <Input data-testid="pf-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <Label>City</Label>
              <Input data-testid="pf-city" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div>
              <Label>State</Label>
              <Input data-testid="pf-state" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
            </div>
            {role === "customer" && (
              <div className="sm:col-span-2">
                <Label>Preferred service area</Label>
                <Input data-testid="pf-service-area" value={form.service_area} onChange={(e) => setForm({ ...form, service_area: e.target.value })} placeholder="e.g. Whitefield, Bengaluru" />
              </div>
            )}
            <div className="sm:col-span-2">
              <Label>Short bio</Label>
              <Textarea data-testid="pf-bio" rows={4} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
            </div>
          </section>

          {(role === "designer" || role === "contractor") && (
            <section className="grid gap-4 rounded-lg border border-[#e5e5e0] bg-white p-6 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label>Business / studio name</Label>
                <Input data-testid="pf-business" value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} />
              </div>
              <div>
                <Label>Years of experience</Label>
                <Input type="number" min={0} max={80} data-testid="pf-years" value={form.years_experience}
                  onChange={(e) => setForm({ ...form, years_experience: e.target.value })} />
              </div>
              <div>
                <Label>Availability</Label>
                <Select value={form.availability_status} onValueChange={(v) => setForm({ ...form, availability_status: v })}>
                  <SelectTrigger data-testid="pf-availability"><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="available">Available</SelectItem>
                    <SelectItem value="busy">Busy</SelectItem>
                    <SelectItem value="unavailable">Unavailable</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Label>Service areas (comma separated)</Label>
                <Input data-testid="pf-areas" value={form.service_areas} onChange={(e) => setForm({ ...form, service_areas: e.target.value })} placeholder="Mumbai, Pune" />
              </div>
              {role === "designer" && (
                <div>
                  <Label>Starting price (₹)</Label>
                  <Input type="number" min={0} data-testid="pf-starting-price" value={form.starting_price}
                    onChange={(e) => setForm({ ...form, starting_price: e.target.value })} />
                </div>
              )}
              {role === "contractor" && (
                <div>
                  <Label>Project size range</Label>
                  <Input data-testid="pf-size" value={form.project_size_range}
                    onChange={(e) => setForm({ ...form, project_size_range: e.target.value })}
                    placeholder="e.g. Rs 2L - Rs 25L" />
                </div>
              )}
            </section>
          )}

          {role === "designer" && (
            <section className="rounded-lg border border-[#e5e5e0] bg-white p-6" data-testid="pf-designer-services">
              <p className="font-display text-sm font-bold uppercase tracking-widest">Design services</p>
              <p className="mt-1 text-xs text-neutral-500">Select what you offer. Powers matching in future phases.</p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                {designerServices.map((s) => {
                  const active = form.services?.includes(s);
                  return (
                    <button
                      type="button"
                      key={s}
                      data-testid={`svc-${s.toLowerCase().replace(/\s+/g, "-")}`}
                      onClick={() => toggleItem("services", s)}
                      className={`rounded-md border px-3 py-2 text-sm ${active ? "border-[#c65d47] bg-[#c65d47]/10 text-[#7a3423]" : "border-[#e5e5e0] bg-[#f8f8f6] text-neutral-700 hover:border-[#111]"}`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {role === "contractor" && (
            <section className="rounded-lg border border-[#e5e5e0] bg-white p-6" data-testid="pf-contractor-specs">
              <p className="font-display text-sm font-bold uppercase tracking-widest">Specializations</p>
              <p className="mt-1 text-xs text-neutral-500">Pick every trade you deliver.</p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                {contractorSpecs.map((s) => {
                  const active = form.specializations?.includes(s);
                  return (
                    <button
                      type="button"
                      key={s}
                      data-testid={`spec-${s.toLowerCase().replace(/\s+/g, "-")}`}
                      onClick={() => toggleItem("specializations", s)}
                      className={`rounded-md border px-3 py-2 text-sm ${active ? "border-[#c65d47] bg-[#c65d47]/10 text-[#7a3423]" : "border-[#e5e5e0] bg-[#f8f8f6] text-neutral-700 hover:border-[#111]"}`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {err && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" data-testid="profile-error">{err}</p>}

          <div className="flex items-center justify-end gap-3">
            <Button type="submit" disabled={saving}
              className="h-11 rounded-md bg-[#c65d47] px-6 text-white hover:bg-[#a94a37]"
              data-testid="profile-save">
              {saving ? "Saving…" : "Save profile"}
            </Button>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}
