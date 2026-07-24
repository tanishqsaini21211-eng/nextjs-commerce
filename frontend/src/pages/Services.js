import React, { useEffect, useState } from "react";
import PublicNavbar from "@/components/PublicNavbar";
import PublicFooter from "@/components/PublicFooter";
import api from "@/lib/api";

const CATEGORY_META = {
  DESIGN: { title: "Design", tagline: "From concept to 3D visualization." },
  CEILING: { title: "Ceiling", tagline: "False ceilings, POP, gypsum and PVC." },
  WALL: { title: "Wall", tagline: "Wallpaper, panels, louvers, PU stone and paint." },
  FLOORING: { title: "Flooring", tagline: "Vinyl, SPC, wooden and tiles." },
  EXECUTION: { title: "Execution", tagline: "Carpentry, electrical, plumbing and general interior execution." },
};

export default function Services() {
  const [data, setData] = useState({ catalogue: {} });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/services").then(({ data }) => {
      setData(data);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-[#f8f8f6]">
      <PublicNavbar />

      <section className="border-b border-[#e5e5e0] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 md:py-20 lg:px-10">
          <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">Service Catalogue</p>
          <h1 className="font-display mt-3 text-4xl font-extrabold tracking-tight text-[#111] sm:text-5xl">
            Every trade for your interior, organised.
          </h1>
          <p className="mt-4 max-w-2xl text-neutral-600">
            The Rachivo catalogue is the single source of truth for services offered by designers and
            contractors across the platform. It powers matching, filtering and search.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10">
        {loading ? (
          <p className="text-sm text-neutral-500">Loading services…</p>
        ) : (
          <div className="space-y-10">
            {Object.entries(data.catalogue).map(([cat, items]) => {
              const meta = CATEGORY_META[cat] || { title: cat, tagline: "" };
              return (
                <div key={cat} data-testid={`service-category-${cat.toLowerCase()}`}>
                  <div className="flex items-baseline justify-between border-b border-[#e5e5e0] pb-3">
                    <h2 className="font-display text-2xl font-extrabold tracking-tight">
                      {meta.title}
                    </h2>
                    <span className="text-xs uppercase tracking-widest text-neutral-500">
                      {items.length} services
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-neutral-500">{meta.tagline}</p>
                  <div className="mt-5 grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                    {items.map((s) => (
                      <div
                        key={s}
                        data-testid={`service-item-${s.toLowerCase().replace(/\s+/g, "-")}`}
                        className="group rounded-md border border-[#e5e5e0] bg-white p-4 transition-colors hover:border-[#c65d47]"
                      >
                        <p className="font-display text-base font-bold text-[#111]">{s}</p>
                        <p className="mt-1 text-xs text-neutral-500">{meta.title}</p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <PublicFooter />
    </div>
  );
}
