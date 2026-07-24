import React, { useEffect, useRef, useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import api, { formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ShieldCheck, ShieldAlert, UploadCloud, Lock, ArrowRight } from "lucide-react";
import { toast } from "sonner";

const V_LABEL = {
  identity: "Identity Verification",
  business: "Business Verification",
  experience: "Experience Verification",
  rachivo_history: "Rachivo Project History",
};
const STATUS_LABEL = {
  not_verified: "Not verified",
  verification_pending: "Pending review",
  verified: "Verified",
  rejected: "Rejected",
};
const STATUS_TONE = {
  not_verified: "bg-neutral-100 text-neutral-700 border-neutral-300",
  verification_pending: "bg-amber-50 text-amber-800 border-amber-300",
  verified: "bg-emerald-50 text-emerald-800 border-emerald-300",
  rejected: "bg-red-50 text-red-800 border-red-300",
};

export default function Verifications() {
  const [data, setData] = useState(null);
  const [subType, setSubType] = useState("identity");
  const [subNote, setSubNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [uploadFor, setUploadFor] = useState(null);
  const [docType, setDocType] = useState("");
  const fileRef = useRef(null);

  const load = async () => {
    const { data } = await api.get("/verifications/mine");
    setData(data);
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/verifications", { verification_type: subType, note: subNote || undefined });
      toast.success("Verification submitted for review");
      setSubNote("");
      load();
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    } finally { setSubmitting(false); }
  };

  const uploadDocs = async (list) => {
    if (!uploadFor || !docType.trim()) return toast.error("Pick a document type first.");
    for (const f of list) {
      if (f.size > 5 * 1024 * 1024) { toast.error(`${f.name} > 5MB`); continue; }
      const fd = new FormData();
      fd.append("file", f);
      try {
        await api.post(`/verifications/${uploadFor}/documents?document_type=${encodeURIComponent(docType)}`, fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
    }
    setUploadFor(null); setDocType("");
    toast.success("Document uploaded securely");
    load();
  };

  if (!data) return <DashboardLayout><p className="text-sm text-neutral-500">Loading…</p></DashboardLayout>;

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-4xl" data-testid="verifications-page">
        <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">Trust</p>
        <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Verification</h1>
        <p className="mt-1 text-sm text-neutral-500">Submit optional verifications to earn trust badges. Documents are stored securely — never public.</p>

        {/* Trust snapshot */}
        <div className="mt-6 rounded-lg border border-[#e5e5e0] bg-white p-6" data-testid="verifications-trust-card">
          <p className="font-display text-sm font-bold uppercase tracking-widest">Current trust</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 md:grid-cols-4">
            {[
              ["Identity", data.trust.identity_verified],
              ["Business", data.trust.business_verified],
              ["Rachivo Verified", data.trust.rachivo_verified],
              ["Portfolio", data.trust.portfolio_count > 0],
            ].map(([label, on]) => (
              <div key={label} className={`rounded-md border p-3 ${on ? "border-emerald-300 bg-emerald-50" : "border-[#e5e5e0] bg-[#f8f8f6]"}`} data-testid={`trust-flag-${label.toLowerCase().replace(/\s+/g, "-")}`}>
                <div className="flex items-center gap-2">
                  {on ? <ShieldCheck className="h-4 w-4 text-emerald-700" /> : <ShieldAlert className="h-4 w-4 text-neutral-400" />}
                  <p className="text-sm font-semibold">{label}</p>
                </div>
                <p className="mt-1 text-xs text-neutral-500">{on ? "Granted" : "Not yet"}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Submit new */}
        <div className="mt-6 rounded-lg border border-[#e5e5e0] bg-white p-6" data-testid="verify-submit-card">
          <p className="font-display text-sm font-bold uppercase tracking-widest">Submit a verification</p>
          <form onSubmit={submit} className="mt-3 grid gap-3 md:grid-cols-3" data-testid="verify-submit-form">
            <div>
              <Label>Type</Label>
              <Select value={subType} onValueChange={setSubType}>
                <SelectTrigger data-testid="verify-type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="identity">Identity</SelectItem>
                  <SelectItem value="business">Business</SelectItem>
                  <SelectItem value="experience">Experience</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Note (optional)</Label>
              <Input value={subNote} onChange={(e) => setSubNote(e.target.value)} placeholder="Tell the reviewer what documents you'll attach" data-testid="verify-note" />
            </div>
            <div className="md:col-span-3">
              <Button type="submit" disabled={submitting} className="bg-[#c65d47] text-white hover:bg-[#a94a37]" data-testid="verify-submit">Submit for review <ArrowRight className="ml-1 h-4 w-4" /></Button>
            </div>
          </form>
        </div>

        {/* Existing verifications */}
        <div className="mt-6 space-y-4">
          {data.verifications.length === 0 && (
            <div className="rounded-lg border border-dashed border-[#e5e5e0] bg-white p-8 text-center" data-testid="verifications-empty">
              <p className="font-display text-lg font-extrabold">No verifications yet.</p>
              <p className="mt-1 text-sm text-neutral-500">Submit identity or business verification to earn trust badges.</p>
            </div>
          )}
          {data.verifications.map((v) => (
            <div key={v.id} className="rounded-lg border border-[#e5e5e0] bg-white p-5" data-testid={`verification-row-${v.id}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-display text-base font-extrabold">{V_LABEL[v.verification_type]}</p>
                  <p className="text-xs text-neutral-500">Submitted {new Date(v.submitted_at).toLocaleString()}</p>
                  {v.note && <p className="mt-1 text-xs text-neutral-500">Note: {v.note}</p>}
                </div>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest ${STATUS_TONE[v.status] || ""}`} data-testid={`verification-status-${v.id}`}>
                  {STATUS_LABEL[v.status] || v.status}
                </span>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#efece6] pt-3 text-xs text-neutral-500">
                <span className="inline-flex items-center gap-1"><Lock className="h-3.5 w-3.5" /> {v.document_count || 0} document(s) attached · stored privately</span>
                {v.status === "verification_pending" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input placeholder="Document type (e.g. Aadhaar)" value={uploadFor === v.id ? docType : ""} onChange={(e) => { setUploadFor(v.id); setDocType(e.target.value); }} data-testid={`docs-type-${v.id}`} className="w-56" />
                    <Button size="sm" variant="outline" onClick={() => { setUploadFor(v.id); setTimeout(() => fileRef.current?.click(), 30); }} disabled={!docType.trim() || uploadFor !== v.id} data-testid={`docs-upload-${v.id}`}>
                      <UploadCloud className="mr-1 h-3.5 w-3.5" /> Upload document
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        <input ref={fileRef} type="file" hidden onChange={(e) => uploadDocs(Array.from(e.target.files || []))} data-testid="verify-doc-input" />
      </div>
    </DashboardLayout>
  );
}
