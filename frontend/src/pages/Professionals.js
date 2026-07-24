import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "@/components/PublicNavbar";
import PublicFooter from "@/components/PublicFooter";
import api from "@/lib/api";
import { Search, MapPin, BadgeCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

export default function Professionals() {
  const [pros, setPros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState("all");
  const [city, setCity] = useState("");
  const [service, setService] = useState("");

  const fetchPros = async () => {
    setLoading(true);
    const params = {};
    if (role !== "all") params.role = role;
    if (city) params.city = city;
    if (service) params.service = service;
    try {
      const { data } = await api.get("/professionals", { params });
      setPros(data.professionals);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPros(); /* eslint-disable-next-line */ }, []);

  return (
    <div className="min-h-screen bg-[#f8f8f6]">
      <PublicNavbar />

      <section className="border-b border-[#e5e5e0] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 md:py-20 lg:px-10">
          <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">
            Find Professionals
          </p>
          <h1 className="font-display mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">
            Designers &amp; contractors ready to build with you.
          </h1>
          <p className="mt-4 max-w-2xl text-neutral-600">
            Browse verified interior designers and execution contractors. Filter by role, city and service.
          </p>

          <div
            className="mt-8 grid gap-3 rounded-lg border border-[#e5e5e0] bg-[#f8f8f6] p-4 md:grid-cols-4"
            data-testid="pro-filters"
          >
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger data-testid="filter-role"><SelectValue placeholder="Role" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All roles</SelectItem>
                <SelectItem value="designer">Designers</SelectItem>
                <SelectItem value="contractor">Contractors</SelectItem>
              </SelectContent>
            </Select>
            <Input
              data-testid="filter-city"
              placeholder="City (e.g. Mumbai)"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
            <Input
              data-testid="filter-service"
              placeholder="Service (e.g. False Ceiling)"
              value={service}
              onChange={(e) => setService(e.target.value)}
            />
            <Button
              onClick={fetchPros}
              className="bg-[#111] text-white hover:bg-black"
              data-testid="filter-apply"
            >
              <Search className="mr-2 h-4 w-4" /> Apply
            </Button>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10">
        {loading ? (
          <p className="text-sm text-neutral-500">Loading professionals…</p>
        ) : pros.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#e5e5e0] bg-white p-12 text-center">
            <p className="font-display text-lg font-bold">No professionals match those filters.</p>
            <p className="mt-1 text-sm text-neutral-500">Try broadening the search or clearing filters.</p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {pros.map((p) => (
              <Link
                to={`/pros/${p.user_id}`}
                key={p.user_id}
                data-testid={`pro-card-${p.user_id}`}
                className="block rounded-lg border border-[#e5e5e0] bg-white p-6 transition-transform duration-200 hover:-translate-y-1"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">
                      {p.role}
                    </p>
                    <h3 className="font-display mt-1 text-lg font-extrabold">
                      {p.business_name || p.full_name}
                    </h3>
                    <p className="text-xs text-neutral-500">{p.full_name}</p>
                  </div>
                  {p.verification_status === "verified" && (
                    <BadgeCheck className="h-5 w-5 text-[#c65d47]" />
                  )}
                </div>

                <p className="mt-3 line-clamp-3 text-sm text-neutral-600">
                  {p.bio || "No bio provided yet."}
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {(p.services || []).slice(0, 4).map((s) => (
                    <span
                      key={s}
                      className="rounded-full border border-[#e5e5e0] bg-[#f8f8f6] px-2.5 py-0.5 text-xs text-neutral-700"
                    >
                      {s}
                    </span>
                  ))}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#e5e5e0] pt-4 text-xs text-neutral-500">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {p.city || "—"}
                  </span>
                  <span>{p.years_experience ? `${p.years_experience} yrs exp` : "Newly listed"}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <PublicFooter />
    </div>
  );
}
