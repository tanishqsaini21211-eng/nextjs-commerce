import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import DashboardLayout from "@/components/DashboardLayout";
import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  MapPin, Calendar, IndianRupee, Users, Search, ArrowRight, Sparkles, CheckCircle2, X,
} from "lucide-react";
import { BUDGET_LABEL, SCOPE_OPTIONS, scopeLabel, STATUS_LABEL, STATUS_TONE } from "@/lib/projectSchema";

const SCOPE_KEYS = SCOPE_OPTIONS.map((s) => ({ key: s.key, label: s.label }));
const BUDGET_FILTER_OPTIONS = [
  { key: "under_25k", label: "Under ₹25,000" },
  { key: "25k_50k", label: "₹25k – ₹50k" },
  { key: "50k_1L", label: "₹50k – ₹1L" },
  { key: "1L_3L", label: "₹1L – ₹3L" },
  { key: "3L_5L", label: "₹3L – ₹5L" },
  { key: "5L_10L", label: "₹5L – ₹10L" },
  { key: "above_10L", label: "Above ₹10L" },
];
const POSTED_OPTIONS = [
  { key: "0", label: "Any time" }, { key: "1", label: "Last 24 hours" },
  { key: "7", label: "Last 7 days" }, { key: "30", label: "Last 30 days" },
];

export default function ProjectMarketplace() {
  const { user } = useAuth();
  const role = user?.primary_role;
  const [catalogue, setCatalogue] = useState({});
  const [items, setItems] = useState(null);
  const [count, setCount] = useState(0);
  const [filters, setFilters] = useState({
    only_relevant: true,
    q: "", city: "", service: "",
    scope: "", budget_range: "", posted_within_days: "0",
  });
  const nav = useNavigate();

  useEffect(() => { api.get("/services").then(({ data }) => setCatalogue(data.catalogue || {})); }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);

  const load = async () => {
    setItems(null);
    const params = { only_relevant: filters.only_relevant };
    if (filters.q) params.q = filters.q;
    if (filters.city) params.city = filters.city;
    if (filters.service) params.service = filters.service;
    if (filters.scope) params.scope = filters.scope;
    if (filters.budget_range) params.budget_range = filters.budget_range;
    if (filters.posted_within_days && filters.posted_within_days !== "0")
      params.posted_within_days = Number(filters.posted_within_days);
    const { data } = await api.get("/marketplace/projects", { params });
    setItems(data.projects);
    setCount(data.count);
  };

  const setF = (k, v) => setFilters((s) => ({ ...s, [k]: v }));

  const relevantServices = role === "designer"
    ? (catalogue.DESIGN || [])
    : [...(catalogue.CEILING || []), ...(catalogue.WALL || []), ...(catalogue.FLOORING || []), ...(catalogue.EXECUTION || [])];

  const clearAll = () => {
    setFilters({ only_relevant: true, q: "", city: "", service: "", scope: "", budget_range: "", posted_within_days: "0" });
    setTimeout(load, 0);
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl" data-testid="marketplace-page">
        <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">
          {role === "designer" ? "Designer" : "Contractor"} · Discover
        </p>
        <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Find Projects</h1>
        <p className="mt-1 text-sm text-neutral-500">Discover published customer projects that match your practice.</p>

        {/* Filters */}
        <div className="mt-6 rounded-lg border border-[#e5e5e0] bg-white p-4" data-testid="marketplace-filters">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="md:col-span-2">
              <Label className="text-xs">Search</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-neutral-400" />
                <Input
                  data-testid="mkt-search"
                  className="pl-9"
                  placeholder="Search title or description"
                  value={filters.q}
                  onChange={(e) => setF("q", e.target.value)}
                />
              </div>
            </div>
            <div>
              <Label className="text-xs">City</Label>
              <Input data-testid="mkt-city" placeholder="e.g. Mumbai"
                value={filters.city} onChange={(e) => setF("city", e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Service</Label>
              <Select value={filters.service || "any"} onValueChange={(v) => setF("service", v === "any" ? "" : v)}>
                <SelectTrigger data-testid="mkt-service"><SelectValue placeholder="Any" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any service</SelectItem>
                  {relevantServices.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Scope</Label>
              <Select value={filters.scope || "any"} onValueChange={(v) => setF("scope", v === "any" ? "" : v)}>
                <SelectTrigger data-testid="mkt-scope"><SelectValue placeholder="Any scope" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any scope</SelectItem>
                  {SCOPE_KEYS.map((s) => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Budget</Label>
              <Select value={filters.budget_range || "any"} onValueChange={(v) => setF("budget_range", v === "any" ? "" : v)}>
                <SelectTrigger data-testid="mkt-budget"><SelectValue placeholder="Any budget" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any budget</SelectItem>
                  <SelectItem value="unknown">Not decided</SelectItem>
                  {BUDGET_FILTER_OPTIONS.map((b) => <SelectItem key={b.key} value={b.key}>{b.label}</SelectItem>)}
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Posted within</Label>
              <Select value={filters.posted_within_days} onValueChange={(v) => setF("posted_within_days", v)}>
                <SelectTrigger data-testid="mkt-posted"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {POSTED_OPTIONS.map((p) => <SelectItem key={p.key} value={p.key}>{p.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Checkbox
                id="only_relevant"
                checked={filters.only_relevant}
                onCheckedChange={(v) => setF("only_relevant", !!v)}
                data-testid="mkt-only-relevant"
              />
              <Label htmlFor="only_relevant" className="cursor-pointer text-sm">
                Show only projects relevant to my {role === "designer" ? "design" : "execution"} services
              </Label>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={clearAll} data-testid="mkt-clear">
                <X className="mr-1 h-4 w-4" /> Clear
              </Button>
              <Button onClick={load} className="bg-[#111] text-white hover:bg-black" data-testid="mkt-apply">
                <Search className="mr-1 h-4 w-4" /> Search
              </Button>
            </div>
          </div>
        </div>

        {/* Results */}
        <div className="mt-6 flex items-baseline justify-between">
          <p className="text-sm text-neutral-500" data-testid="mkt-count">
            {items === null ? "Loading projects…" : `${count} project${count === 1 ? "" : "s"} found`}
          </p>
        </div>

        {items && items.length === 0 && (
          <div className="mt-4 rounded-lg border border-dashed border-[#e5e5e0] bg-white p-10 text-center" data-testid="mkt-empty">
            <p className="font-display text-lg font-bold">No projects match those filters.</p>
            <p className="mt-1 text-sm text-neutral-500">Try widening the search or turn off &quot;only relevant&quot;.</p>
          </div>
        )}

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {items?.map((p) => (
            <div key={p.id} data-testid={`mkt-card-${p.id}`}
              className="rounded-lg border border-[#e5e5e0] bg-white p-6 transition-transform duration-200 hover:-translate-y-1">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest ${STATUS_TONE[p.status] || ""}`}>
                      {STATUS_LABEL[p.status] || p.status}
                    </span>
                    {p.is_relevant && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#c65d47]/30 bg-[#c65d47]/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-[#7a3423]">
                        <Sparkles className="h-3 w-3" /> Relevant
                      </span>
                    )}
                    {p.my_proposal && p.my_proposal.status !== "withdrawn" && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" /> Applied
                      </span>
                    )}
                  </div>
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

              <div className="mt-4 grid gap-2 text-xs text-neutral-600 sm:grid-cols-2">
                <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {p.city || "Location TBD"}</span>
                <span className="inline-flex items-center gap-1"><IndianRupee className="h-3.5 w-3.5" /> {BUDGET_LABEL[p.budget_range] || "Budget TBD"}</span>
                <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> {p.expected_timeline || "Timeline flexible"}</span>
                <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {p.proposals_count} proposal{p.proposals_count === 1 ? "" : "s"}</span>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-[#efece6] pt-4 text-xs text-neutral-500">
                <span>By {p.customer?.name || "Customer"} · {p.published_at ? new Date(p.published_at).toLocaleDateString() : ""}</span>
                <Link
                  to={`/${role}/dashboard/discover/${p.id}`}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#111] hover:text-[#c65d47]"
                  data-testid={`mkt-view-${p.id}`}
                >
                  View Project <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
