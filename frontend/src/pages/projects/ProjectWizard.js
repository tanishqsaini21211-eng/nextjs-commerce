import React, { useEffect, useMemo, useState, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import DashboardLayout from "@/components/DashboardLayout";
import api, { formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Check, ChevronLeft, ChevronRight, UploadCloud, X, Save, Send, ImageIcon, FileText,
} from "lucide-react";
import {
  SCOPE_OPTIONS, BUDGET_OPTIONS, QUALITY_OPTIONS, TIMELINE_PREF_OPTIONS,
  BUDGET_LABEL, scopeLabel,
} from "@/lib/projectSchema";
import { toast } from "sonner";

const STEPS = ["Scope", "Services", "Details", "Budget", "Files", "Review"];
const emptyState = () => ({
  scope: { category: "single_item", item_type: "", room_type: "", rooms: [], property_type: "", custom_note: "" },
  services: [],
  title: "",
  description: "",
  city: "",
  state: "",
  locality: "",
  dimensions: {
    wall_length: "", wall_height: "", ceiling_area: "",
    room_length: "", room_width: "", estimated_area: "",
    unit: "ft", unknown: false, note: "",
  },
  budget_range: "",
  custom_budget: "",
  preferred_start_date: "",
  expected_timeline: "",
  preferences: { style: "", materials: "", quality: "", timeline_preference: "", other: "" },
});

function toApiPayload(s) {
  const clean = (v) => (v === "" ? null : v);
  return {
    title: s.title ? s.title.trim() : null,
    description: clean(s.description),
    scope: {
      category: s.scope.category,
      item_type: clean(s.scope.item_type),
      room_type: clean(s.scope.room_type),
      rooms: s.scope.rooms || [],
      property_type: clean(s.scope.property_type),
      custom_note: clean(s.scope.custom_note),
    },
    services: s.services,
    city: clean(s.city),
    state: clean(s.state),
    locality: clean(s.locality),
    dimensions: {
      wall_length: s.dimensions.wall_length === "" ? null : Number(s.dimensions.wall_length),
      wall_height: s.dimensions.wall_height === "" ? null : Number(s.dimensions.wall_height),
      ceiling_area: s.dimensions.ceiling_area === "" ? null : Number(s.dimensions.ceiling_area),
      room_length: s.dimensions.room_length === "" ? null : Number(s.dimensions.room_length),
      room_width: s.dimensions.room_width === "" ? null : Number(s.dimensions.room_width),
      estimated_area: s.dimensions.estimated_area === "" ? null : Number(s.dimensions.estimated_area),
      unit: s.dimensions.unit,
      unknown: !!s.dimensions.unknown,
      note: clean(s.dimensions.note),
    },
    budget_range: clean(s.budget_range),
    custom_budget: s.custom_budget === "" ? null : Number(s.custom_budget),
    preferred_start_date: clean(s.preferred_start_date),
    expected_timeline: clean(s.expected_timeline),
    preferences: {
      style: clean(s.preferences.style),
      materials: clean(s.preferences.materials),
      quality: clean(s.preferences.quality),
      timeline_preference: clean(s.preferences.timeline_preference),
      other: clean(s.preferences.other),
    },
  };
}

function fromApi(project) {
  const p = project || {};
  const d = p.dimensions || {};
  const pref = p.preferences || {};
  const sc = p.scope || {};
  return {
    scope: {
      category: sc.category || "single_item",
      item_type: sc.item_type || "",
      room_type: sc.room_type || "",
      rooms: sc.rooms || [],
      property_type: sc.property_type || "",
      custom_note: sc.custom_note || "",
    },
    services: p.services || [],
    title: p.title === "Untitled project" ? "" : (p.title || ""),
    description: p.description || "",
    city: p.city || "",
    state: p.state || "",
    locality: p.locality || "",
    dimensions: {
      wall_length: d.wall_length ?? "",
      wall_height: d.wall_height ?? "",
      ceiling_area: d.ceiling_area ?? "",
      room_length: d.room_length ?? "",
      room_width: d.room_width ?? "",
      estimated_area: d.estimated_area ?? "",
      unit: d.unit || "ft",
      unknown: !!d.unknown,
      note: d.note || "",
    },
    budget_range: p.budget_range || "",
    custom_budget: p.custom_budget ?? "",
    preferred_start_date: p.preferred_start_date || "",
    expected_timeline: p.expected_timeline || "",
    preferences: {
      style: pref.style || "",
      materials: pref.materials || "",
      quality: pref.quality || "",
      timeline_preference: pref.timeline_preference || "",
      other: pref.other || "",
    },
  };
}

export default function ProjectWizard() {
  const { id } = useParams();
  const [projectId, setProjectId] = useState(id || null);
  const [step, setStep] = useState(0);
  const [state, setState] = useState(emptyState());
  const [files, setFiles] = useState([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(!!id);
  const [err, setErr] = useState("");
  const [catalogue, setCatalogue] = useState({});
  const nav = useNavigate();
  const fileInput = useRef(null);

  useEffect(() => {
    api.get("/services").then(({ data }) => setCatalogue(data.catalogue || {}));
  }, []);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const { data } = await api.get(`/projects/${id}`);
        setState(fromApi(data.project));
        setFiles(data.files || []);
        setProjectId(data.project.id);
      } catch (e) {
        toast.error("Draft not found");
        nav("/customer/dashboard/projects");
      } finally {
        setLoading(false);
      }
    })();
  }, [id, nav]);

  const setField = (path, value) => {
    setState((s) => {
      const next = { ...s };
      const parts = path.split(".");
      let cur = next;
      for (let i = 0; i < parts.length - 1; i++) {
        cur[parts[i]] = { ...cur[parts[i]] };
        cur = cur[parts[i]];
      }
      cur[parts[parts.length - 1]] = value;
      return next;
    });
  };

  const persist = async ({ silent = false } = {}) => {
    setErr("");
    setSaving(true);
    try {
      const payload = toApiPayload(state);
      let pid = projectId;
      if (!pid) {
        const { data } = await api.post("/projects", payload);
        pid = data.project.id;
        setProjectId(pid);
        // update URL to /:id/edit without a full navigation
        window.history.replaceState(null, "", `/customer/dashboard/projects/${pid}/edit`);
      } else {
        await api.patch(`/projects/${pid}`, payload);
      }
      if (!silent) toast.success("Draft saved");
      return pid;
    } catch (e) {
      const msg = formatApiError(e.response?.data?.detail);
      setErr(msg);
      toast.error(msg);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const validateStep = () => {
    setErr("");
    if (step === 0) {
      const c = state.scope.category;
      if (c === "single_item" && !state.scope.item_type) return "Choose an item type.";
      if (c === "single_room" && !state.scope.room_type) return "Choose a room type.";
      if (c === "multi_room" && (!state.scope.rooms || state.scope.rooms.length < 2)) return "Pick at least 2 rooms.";
      if (c === "complete_property" && !state.scope.property_type) return "Choose a property type.";
      if (c === "custom" && !state.scope.custom_note?.trim()) return "Describe your custom project.";
    }
    if (step === 1 && state.services.length === 0) return "Select at least one service.";
    if (step === 2 && !state.title.trim()) return "Project title is required.";
    return null;
  };

  const next = async () => {
    const v = validateStep();
    if (v) { setErr(v); toast.error(v); return; }
    const pid = await persist({ silent: true });
    if (!pid) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const prev = () => setStep((s) => Math.max(s - 1, 0));

  const publish = async () => {
    const pid = await persist({ silent: true });
    if (!pid) return;
    try {
      await api.post(`/projects/${pid}/publish`);
      toast.success("Project published — visible to future professional matching.");
      nav(`/customer/dashboard/projects/${pid}`);
    } catch (e) {
      const msg = formatApiError(e.response?.data?.detail);
      setErr(msg);
      toast.error(msg);
    }
  };

  const uploadFiles = async (list) => {
    let pid = projectId;
    if (!pid) pid = await persist({ silent: true });
    if (!pid) return;
    for (const f of list) {
      if (f.size > 5 * 1024 * 1024) { toast.error(`${f.name} is larger than 5MB`); continue; }
      const fd = new FormData();
      fd.append("file", f);
      try {
        const { data } = await api.post(`/projects/${pid}/files`, fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        setFiles((prev) => [...prev, data]);
      } catch (e) {
        toast.error(formatApiError(e.response?.data?.detail));
      }
    }
  };

  const removeFile = async (fid) => {
    if (!projectId) return;
    await api.delete(`/projects/${projectId}/files/${fid}`);
    setFiles((prev) => prev.filter((f) => f.id !== fid));
  };

  const scopeMeta = SCOPE_OPTIONS.find((s) => s.key === state.scope.category);

  if (loading) {
    return <DashboardLayout><p className="text-sm text-neutral-500">Loading draft…</p></DashboardLayout>;
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-4xl" data-testid="project-wizard">
        <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">Customer · New Project</p>
        <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Post an interior project</h1>
        <p className="mt-1 text-sm text-neutral-500">Small task or complete property — Rachivo handles both.</p>

        {/* Stepper */}
        <div className="mt-6 grid gap-2 sm:grid-cols-6" data-testid="wizard-stepper">
          {STEPS.map((label, i) => (
            <button
              key={label}
              type="button"
              onClick={() => (i < step ? setStep(i) : null)}
              className={`rounded-md border px-3 py-2 text-left text-xs font-semibold ${
                i === step ? "border-[#c65d47] bg-[#c65d47]/10 text-[#7a3423]" :
                i < step ? "border-[#111] bg-[#111] text-white" :
                "border-[#e5e5e0] bg-white text-neutral-500"
              }`}
              data-testid={`step-${i}`}
            >
              <span className="mr-1">{i < step ? <Check className="inline h-3 w-3" /> : `0${i + 1}`}</span>
              {label}
            </button>
          ))}
        </div>

        {err && (
          <p className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" data-testid="wizard-error">{err}</p>
        )}

        <div className="mt-6 rounded-lg border border-[#e5e5e0] bg-white p-6">
          {step === 0 && (
            <StepScope state={state} setField={setField} />
          )}
          {step === 1 && (
            <StepServices state={state} setField={setField} catalogue={catalogue} />
          )}
          {step === 2 && (
            <StepDetails state={state} setField={setField} scopeMeta={scopeMeta} />
          )}
          {step === 3 && (
            <StepBudget state={state} setField={setField} />
          )}
          {step === 4 && (
            <StepFiles files={files} onPick={() => fileInput.current?.click()} onRemove={removeFile} />
          )}
          {step === 5 && (
            <StepReview state={state} files={files} onEdit={setStep} />
          )}
          <input
            ref={fileInput}
            type="file"
            multiple
            hidden
            data-testid="wizard-file-input"
            onChange={(e) => uploadFiles(Array.from(e.target.files || []))}
          />
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="outline"
            disabled={step === 0}
            onClick={prev}
            data-testid="wizard-prev"
          >
            <ChevronLeft className="mr-1 h-4 w-4" /> Back
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => persist()}
              disabled={saving}
              data-testid="wizard-save-draft"
            >
              <Save className="mr-1 h-4 w-4" /> {saving ? "Saving…" : "Save Draft"}
            </Button>
            {step < STEPS.length - 1 ? (
              <Button
                onClick={next}
                disabled={saving}
                className="bg-[#111] text-white hover:bg-black"
                data-testid="wizard-next"
              >
                Next <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            ) : (
              <Button
                onClick={publish}
                disabled={saving}
                className="bg-[#c65d47] text-white hover:bg-[#a94a37]"
                data-testid="wizard-publish"
              >
                <Send className="mr-1 h-4 w-4" /> Publish Project
              </Button>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

// ---------- Step components ----------
function StepScope({ state, setField }) {
  return (
    <div data-testid="step-scope">
      <p className="font-display text-sm font-bold uppercase tracking-widest">Step 1 · Project scope</p>
      <p className="mt-1 text-sm text-neutral-500">Pick the scale of your project. You can create anything from a single wall to a full villa.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {SCOPE_OPTIONS.map((s) => (
          <button
            key={s.key}
            type="button"
            data-testid={`scope-${s.key}`}
            onClick={() => setField("scope.category", s.key)}
            className={`rounded-lg border p-4 text-left transition-colors ${
              state.scope.category === s.key
                ? "border-[#c65d47] bg-[#c65d47]/5 ring-1 ring-[#c65d47]"
                : "border-[#e5e5e0] bg-white hover:border-[#111]"
            }`}
          >
            <p className="font-display text-base font-extrabold">{s.label}</p>
            <p className="mt-1 text-xs text-neutral-500">{s.tagline}</p>
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-4">
        {state.scope.category === "single_item" && (
          <div data-testid="scope-single-item-block">
            <Label>Which single item?</Label>
            <Select value={state.scope.item_type} onValueChange={(v) => setField("scope.item_type", v)}>
              <SelectTrigger data-testid="scope-item-select"><SelectValue placeholder="Select item" /></SelectTrigger>
              <SelectContent>
                {SCOPE_OPTIONS[0].items.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        {state.scope.category === "single_room" && (
          <div data-testid="scope-single-room-block">
            <Label>Which room?</Label>
            <Select value={state.scope.room_type} onValueChange={(v) => setField("scope.room_type", v)}>
              <SelectTrigger data-testid="scope-room-select"><SelectValue placeholder="Select room" /></SelectTrigger>
              <SelectContent>
                {SCOPE_OPTIONS[1].rooms.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        {state.scope.category === "multi_room" && (
          <div data-testid="scope-multi-room-block">
            <Label>Select rooms (pick 2 or more)</Label>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 md:grid-cols-3">
              {SCOPE_OPTIONS[2].rooms.map((r) => {
                const active = state.scope.rooms.includes(r);
                return (
                  <button key={r} type="button" data-testid={`multi-room-${r.toLowerCase().replace(/\s+/g, "-")}`}
                    onClick={() =>
                      setField("scope.rooms", active
                        ? state.scope.rooms.filter((x) => x !== r)
                        : [...state.scope.rooms, r])
                    }
                    className={`rounded-md border px-3 py-2 text-left text-sm ${active ? "border-[#c65d47] bg-[#c65d47]/10 text-[#7a3423]" : "border-[#e5e5e0] bg-[#f8f8f6] text-neutral-700 hover:border-[#111]"}`}>
                    {r}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {state.scope.category === "complete_property" && (
          <div data-testid="scope-complete-block">
            <Label>Property type</Label>
            <Select value={state.scope.property_type} onValueChange={(v) => setField("scope.property_type", v)}>
              <SelectTrigger data-testid="scope-property-select"><SelectValue placeholder="Select property" /></SelectTrigger>
              <SelectContent>
                {SCOPE_OPTIONS[3].property_types.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        {state.scope.category === "custom" && (
          <div data-testid="scope-custom-block">
            <Label>Describe your project</Label>
            <Textarea rows={3} data-testid="scope-custom-note"
              value={state.scope.custom_note}
              onChange={(e) => setField("scope.custom_note", e.target.value)} />
          </div>
        )}
      </div>
    </div>
  );
}

function StepServices({ state, setField, catalogue }) {
  const toggle = (svc) => {
    setField("services", state.services.includes(svc)
      ? state.services.filter((s) => s !== svc)
      : [...state.services, svc]);
  };
  const CATS = ["DESIGN", "CEILING", "WALL", "FLOORING", "EXECUTION"];
  const LABEL = { DESIGN: "Design", CEILING: "Ceiling", WALL: "Wall", FLOORING: "Flooring", EXECUTION: "Execution" };
  return (
    <div data-testid="step-services">
      <div className="flex items-baseline justify-between">
        <div>
          <p className="font-display text-sm font-bold uppercase tracking-widest">Step 2 · Services</p>
          <p className="mt-1 text-sm text-neutral-500">Pick one or many — Rachivo will match professionals to your selection later.</p>
        </div>
        <p className="text-xs text-neutral-500"><span className="font-bold text-[#111]">{state.services.length}</span> selected</p>
      </div>
      <div className="mt-5 space-y-6">
        {CATS.map((cat) => (
          <div key={cat}>
            <p className="font-display text-xs uppercase tracking-widest text-neutral-500">{LABEL[cat]}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 md:grid-cols-3">
              {(catalogue[cat] || []).map((svc) => {
                const active = state.services.includes(svc);
                return (
                  <button
                    key={svc}
                    type="button"
                    data-testid={`svc-${svc.toLowerCase().replace(/\s+/g, "-")}`}
                    onClick={() => toggle(svc)}
                    className={`rounded-md border px-3 py-2 text-left text-sm ${active ? "border-[#c65d47] bg-[#c65d47]/10 text-[#7a3423]" : "border-[#e5e5e0] bg-[#f8f8f6] text-neutral-700 hover:border-[#111]"}`}
                  >
                    {svc}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <div>
          <p className="font-display text-xs uppercase tracking-widest text-neutral-500">Other</p>
          <div className="mt-2">
            <button
              type="button"
              data-testid="svc-custom-requirement"
              onClick={() => toggle("Custom Requirement")}
              className={`rounded-md border px-3 py-2 text-sm ${state.services.includes("Custom Requirement") ? "border-[#c65d47] bg-[#c65d47]/10 text-[#7a3423]" : "border-[#e5e5e0] bg-[#f8f8f6] text-neutral-700 hover:border-[#111]"}`}
            >
              Custom Requirement
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function StepDetails({ state, setField, scopeMeta }) {
  const cat = state.scope.category;
  const showWall = cat === "single_item" && (state.scope.item_type || "").toLowerCase().includes("wall");
  const showCeiling = cat === "single_item" && (state.scope.item_type || "").toLowerCase().includes("ceiling");
  const showRoom = cat === "single_item" && (state.scope.item_type || "").toLowerCase().includes("room");
  const showRoomDims = cat === "single_room" || cat === "multi_room";
  const showArea = cat === "complete_property";

  return (
    <div data-testid="step-details">
      <p className="font-display text-sm font-bold uppercase tracking-widest">Step 3 · Project details</p>
      <p className="mt-1 text-sm text-neutral-500">Tell us a bit about the project. Only the title is required.</p>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label>Project title *</Label>
          <Input data-testid="pd-title" value={state.title} onChange={(e) => setField("title", e.target.value)} placeholder="e.g. Master bedroom false ceiling" />
        </div>
        <div className="sm:col-span-2">
          <Label>Description</Label>
          <Textarea rows={4} data-testid="pd-description" value={state.description}
            onChange={(e) => setField("description", e.target.value)}
            placeholder="Anything you want professionals to know." />
        </div>

        <div>
          <Label>City</Label>
          <Input data-testid="pd-city" value={state.city} onChange={(e) => setField("city", e.target.value)} />
        </div>
        <div>
          <Label>State</Label>
          <Input data-testid="pd-state" value={state.state} onChange={(e) => setField("state", e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <Label>Locality / area</Label>
          <Input data-testid="pd-locality" value={state.locality} onChange={(e) => setField("locality", e.target.value)} placeholder="e.g. Indiranagar, Whitefield" />
        </div>

        <div>
          <Label>Preferred start date</Label>
          <Input type="date" data-testid="pd-start" value={state.preferred_start_date}
            onChange={(e) => setField("preferred_start_date", e.target.value)} />
        </div>
        <div>
          <Label>Expected timeline</Label>
          <Input data-testid="pd-timeline" value={state.expected_timeline}
            onChange={(e) => setField("expected_timeline", e.target.value)}
            placeholder="e.g. 3 weeks, 2 months" />
        </div>
      </div>

      <div className="mt-6 rounded-md border border-[#e5e5e0] bg-[#f8f8f6] p-4">
        <div className="flex items-center gap-2">
          <Checkbox
            id="dim-unknown"
            checked={state.dimensions.unknown}
            onCheckedChange={(v) => setField("dimensions.unknown", !!v)}
            data-testid="dim-unknown"
          />
          <Label htmlFor="dim-unknown" className="cursor-pointer">I don&apos;t know the exact measurements</Label>
        </div>

        {!state.dimensions.unknown && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            <div>
              <Label>Unit</Label>
              <Select value={state.dimensions.unit} onValueChange={(v) => setField("dimensions.unit", v)}>
                <SelectTrigger data-testid="dim-unit"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ft">Feet (ft)</SelectItem>
                  <SelectItem value="m">Meters (m)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {(showWall) && (
              <>
                <div>
                  <Label>Wall length</Label>
                  <Input type="number" min={0} data-testid="dim-wall-length" value={state.dimensions.wall_length}
                    onChange={(e) => setField("dimensions.wall_length", e.target.value)} />
                </div>
                <div>
                  <Label>Wall height</Label>
                  <Input type="number" min={0} data-testid="dim-wall-height" value={state.dimensions.wall_height}
                    onChange={(e) => setField("dimensions.wall_height", e.target.value)} />
                </div>
              </>
            )}
            {(showCeiling) && (
              <div>
                <Label>Ceiling area</Label>
                <Input type="number" min={0} data-testid="dim-ceiling-area" value={state.dimensions.ceiling_area}
                  onChange={(e) => setField("dimensions.ceiling_area", e.target.value)} />
              </div>
            )}
            {(showRoom || showRoomDims) && (
              <>
                <div>
                  <Label>Room length</Label>
                  <Input type="number" min={0} data-testid="dim-room-length" value={state.dimensions.room_length}
                    onChange={(e) => setField("dimensions.room_length", e.target.value)} />
                </div>
                <div>
                  <Label>Room width</Label>
                  <Input type="number" min={0} data-testid="dim-room-width" value={state.dimensions.room_width}
                    onChange={(e) => setField("dimensions.room_width", e.target.value)} />
                </div>
              </>
            )}
            {(showArea) && (
              <div>
                <Label>Approximate total area</Label>
                <Input type="number" min={0} data-testid="dim-total-area" value={state.dimensions.estimated_area}
                  onChange={(e) => setField("dimensions.estimated_area", e.target.value)} />
              </div>
            )}
            <div className="sm:col-span-2 md:col-span-3">
              <Label>Notes on dimensions</Label>
              <Input data-testid="dim-note" value={state.dimensions.note}
                onChange={(e) => setField("dimensions.note", e.target.value)}
                placeholder="Anything specific about size or measurements" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StepBudget({ state, setField }) {
  return (
    <div data-testid="step-budget">
      <p className="font-display text-sm font-bold uppercase tracking-widest">Step 4 · Budget &amp; preferences</p>
      <p className="mt-1 text-sm text-neutral-500">Your budget helps professionals size proposals correctly.</p>

      <div className="mt-5">
        <Label>Budget range</Label>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {BUDGET_OPTIONS.map((b) => {
            const active = state.budget_range === b.key;
            return (
              <button
                key={b.key}
                type="button"
                data-testid={`budget-${b.key}`}
                onClick={() => setField("budget_range", b.key)}
                className={`rounded-md border px-3 py-2 text-left text-sm ${active ? "border-[#c65d47] bg-[#c65d47]/10 text-[#7a3423]" : "border-[#e5e5e0] bg-[#f8f8f6] text-neutral-700 hover:border-[#111]"}`}
              >
                {b.label}
              </button>
            );
          })}
        </div>
        {state.budget_range === "custom" && (
          <div className="mt-3">
            <Label>Custom amount (₹)</Label>
            <Input type="number" min={0} data-testid="budget-custom-amount" value={state.custom_budget}
              onChange={(e) => setField("custom_budget", e.target.value)} />
          </div>
        )}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Preferred style</Label>
          <Input data-testid="pref-style" value={state.preferences.style}
            onChange={(e) => setField("preferences.style", e.target.value)}
            placeholder="e.g. Modern minimal, Scandinavian, Industrial" />
        </div>
        <div>
          <Label>Preferred materials (optional)</Label>
          <Input data-testid="pref-materials" value={state.preferences.materials}
            onChange={(e) => setField("preferences.materials", e.target.value)}
            placeholder="e.g. Oak, marble, matte paint" />
        </div>
        <div>
          <Label>Quality preference</Label>
          <Select value={state.preferences.quality} onValueChange={(v) => setField("preferences.quality", v)}>
            <SelectTrigger data-testid="pref-quality"><SelectValue placeholder="Select" /></SelectTrigger>
            <SelectContent>
              {QUALITY_OPTIONS.map((q) => <SelectItem key={q.key} value={q.key}>{q.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Timeline preference</Label>
          <Select value={state.preferences.timeline_preference}
            onValueChange={(v) => setField("preferences.timeline_preference", v)}>
            <SelectTrigger data-testid="pref-timeline"><SelectValue placeholder="Select" /></SelectTrigger>
            <SelectContent>
              {TIMELINE_PREF_OPTIONS.map((q) => <SelectItem key={q.key} value={q.key}>{q.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="sm:col-span-2">
          <Label>Other preferences (optional)</Label>
          <Textarea rows={3} data-testid="pref-other" value={state.preferences.other}
            onChange={(e) => setField("preferences.other", e.target.value)}
            placeholder="Anything else Rachivo professionals should know." />
        </div>
      </div>
    </div>
  );
}

function StepFiles({ files, onPick, onRemove }) {
  return (
    <div data-testid="step-files">
      <p className="font-display text-sm font-bold uppercase tracking-widest">Step 5 · References</p>
      <p className="mt-1 text-sm text-neutral-500">Upload photos, videos, PDFs, existing plans or reference images. Up to 5MB per file, 8 files per project.</p>

      <button
        type="button"
        onClick={onPick}
        data-testid="wizard-upload-btn"
        className="mt-5 flex w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-[#e5e5e0] bg-[#f8f8f6] p-10 text-center transition-colors hover:border-[#c65d47] hover:bg-[#c65d47]/5"
      >
        <UploadCloud className="h-8 w-8 text-[#c65d47]" />
        <p className="mt-2 font-display text-base font-bold">Click to upload files</p>
        <p className="mt-1 text-xs text-neutral-500">PNG, JPG, PDF, MP4, etc.</p>
      </button>

      {files.length > 0 && (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 md:grid-cols-3" data-testid="uploaded-files">
          {files.map((f) => (
            <div key={f.id} className="relative rounded-md border border-[#e5e5e0] bg-white p-2" data-testid={`file-item-${f.id}`}>
              <button
                type="button"
                onClick={() => onRemove(f.id)}
                className="absolute right-1 top-1 rounded-full bg-white/90 p-1 text-neutral-500 hover:text-red-600"
                aria-label="Remove"
                data-testid={`file-remove-${f.id}`}
              >
                <X className="h-4 w-4" />
              </button>
              {f.data_url ? (
                <img src={f.data_url} alt={f.file_name} className="aspect-video w-full rounded object-cover" />
              ) : (
                <div className="flex aspect-video w-full items-center justify-center rounded bg-[#f8f8f6]">
                  {(f.file_type || "").startsWith("image/") ? (
                    <ImageIcon className="h-8 w-8 text-neutral-400" />
                  ) : (
                    <FileText className="h-8 w-8 text-neutral-400" />
                  )}
                </div>
              )}
              <p className="mt-2 truncate text-xs font-semibold" title={f.file_name}>{f.file_name}</p>
              <p className="text-[10px] text-neutral-500">{Math.round((f.file_size || 0) / 1024)} KB</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StepReview({ state, files, onEdit }) {
  const sections = useMemo(() => ([
    { key: "scope", title: "Scope", stepIdx: 0, body: <div><p className="font-medium">{scopeLabel(state.scope)}</p>{state.scope.rooms?.length ? <p className="mt-1 text-xs text-neutral-500">Rooms: {state.scope.rooms.join(", ")}</p> : null}{state.scope.custom_note ? <p className="mt-1 text-xs text-neutral-500">{state.scope.custom_note}</p> : null}</div> },
    { key: "services", title: "Services", stepIdx: 1, body: state.services.length ? (<div className="flex flex-wrap gap-1.5">{state.services.map((s) => <span key={s} className="rounded-full border border-[#e5e5e0] bg-[#f8f8f6] px-2 py-0.5 text-xs">{s}</span>)}</div>) : <p className="text-neutral-500">—</p> },
    { key: "details", title: "Details", stepIdx: 2, body: (<dl className="grid gap-1 text-sm sm:grid-cols-2">
        <div><dt className="text-xs text-neutral-500">Title</dt><dd className="font-medium">{state.title || "—"}</dd></div>
        <div><dt className="text-xs text-neutral-500">Location</dt><dd className="font-medium">{[state.city, state.state].filter(Boolean).join(", ") || "—"}{state.locality ? ` (${state.locality})` : ""}</dd></div>
        <div><dt className="text-xs text-neutral-500">Preferred start</dt><dd className="font-medium">{state.preferred_start_date || "—"}</dd></div>
        <div><dt className="text-xs text-neutral-500">Timeline</dt><dd className="font-medium">{state.expected_timeline || "—"}</dd></div>
        {state.description && <div className="sm:col-span-2"><dt className="text-xs text-neutral-500">Description</dt><dd>{state.description}</dd></div>}
        {!state.dimensions.unknown && (
          <div className="sm:col-span-2"><dt className="text-xs text-neutral-500">Dimensions ({state.dimensions.unit})</dt>
            <dd className="font-medium">
              {[
                state.dimensions.wall_length && `Wall ${state.dimensions.wall_length}×${state.dimensions.wall_height || "?"}`,
                state.dimensions.ceiling_area && `Ceiling ${state.dimensions.ceiling_area}`,
                state.dimensions.room_length && `Room ${state.dimensions.room_length}×${state.dimensions.room_width || "?"}`,
                state.dimensions.estimated_area && `Area ${state.dimensions.estimated_area}`,
              ].filter(Boolean).join(" · ") || "—"}
            </dd>
          </div>
        )}
        {state.dimensions.unknown && <div className="sm:col-span-2 text-xs text-neutral-500">Customer flagged dimensions as unknown.</div>}
      </dl>) },
    { key: "budget", title: "Budget & preferences", stepIdx: 3, body: (<dl className="grid gap-1 text-sm sm:grid-cols-2">
        <div><dt className="text-xs text-neutral-500">Budget</dt><dd className="font-medium">{BUDGET_LABEL[state.budget_range] || "—"}{state.budget_range === "custom" && state.custom_budget ? ` · ₹${state.custom_budget}` : ""}</dd></div>
        <div><dt className="text-xs text-neutral-500">Quality</dt><dd className="font-medium capitalize">{state.preferences.quality || "—"}</dd></div>
        <div><dt className="text-xs text-neutral-500">Style</dt><dd className="font-medium">{state.preferences.style || "—"}</dd></div>
        <div><dt className="text-xs text-neutral-500">Materials</dt><dd className="font-medium">{state.preferences.materials || "—"}</dd></div>
        {state.preferences.other && <div className="sm:col-span-2"><dt className="text-xs text-neutral-500">Other</dt><dd>{state.preferences.other}</dd></div>}
      </dl>) },
    { key: "files", title: "Files", stepIdx: 4, body: files.length ? (
        <div className="grid gap-2 sm:grid-cols-4">
          {files.map((f) => (
            <div key={f.id} className="rounded border border-[#e5e5e0] bg-white p-1 text-xs">
              {f.data_url ? <img src={f.data_url} alt={f.file_name} className="aspect-video w-full rounded object-cover" /> : (
                <div className="flex aspect-video items-center justify-center bg-[#f8f8f6]"><FileText className="h-6 w-6 text-neutral-400" /></div>
              )}
              <p className="mt-1 truncate">{f.file_name}</p>
            </div>
          ))}
        </div>
      ) : <p className="text-neutral-500">No files attached.</p> },
  ]), [state, files]);

  return (
    <div data-testid="step-review">
      <p className="font-display text-sm font-bold uppercase tracking-widest">Step 6 · Review &amp; publish</p>
      <p className="mt-1 text-sm text-neutral-500">Quick check before publishing. Edit any section by clicking the button.</p>

      <div className="mt-5 space-y-5">
        {sections.map((s) => (
          <div key={s.key} className="rounded-md border border-[#e5e5e0] bg-white p-4" data-testid={`review-${s.key}`}>
            <div className="flex items-center justify-between">
              <p className="font-display text-sm font-bold uppercase tracking-widest">{s.title}</p>
              <button
                type="button"
                onClick={() => onEdit(s.stepIdx)}
                className="text-xs font-semibold text-[#c65d47] hover:underline"
                data-testid={`edit-${s.key}`}
              >
                Edit
              </button>
            </div>
            <div className="mt-2 text-sm">{s.body}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
