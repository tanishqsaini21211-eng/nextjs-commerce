import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, Layers, Ruler, Hammer, Sparkles } from "lucide-react";
import PublicNavbar from "@/components/PublicNavbar";
import PublicFooter from "@/components/PublicFooter";
import { Button } from "@/components/ui/button";

const HERO_IMG =
  "https://images.pexels.com/photos/30386991/pexels-photo-30386991.jpeg";

const stats = [
  { k: "5 categories", v: "Design · Ceiling · Wall · Flooring · Execution" },
  { k: "30+ services", v: "From a single wall to a complete villa" },
  { k: "3 roles", v: "Customers · Designers · Contractors" },
];

const pillars = [
  { icon: Ruler, title: "Scoped Precisely", body: "Post a project as narrow as one ceiling or as broad as a full villa. Rachivo matches the exact scope, not vague briefs." },
  { icon: Layers, title: "One Platform, Every Trade", body: "Interior design, false ceiling, POP, wallpaper, flooring, carpentry, electrical, plumbing — under one professional roof." },
  { icon: Hammer, title: "Real Professionals", body: "Verified designers and execution contractors with portfolios, service areas and specializations." },
  { icon: Sparkles, title: "Built for Growth", body: "A foundation ready for proposals, quotations, reviews and a vendor marketplace in future phases." },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-[#f8f8f6]">
      <PublicNavbar />

      {/* HERO */}
      <section className="relative overflow-hidden border-b border-[#e5e5e0]">
        <div className="rv-grid-bg absolute inset-0 opacity-60" />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-12 md:py-24 lg:px-10">
          <div className="md:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#e5e5e0] bg-white/80 px-3 py-1 text-xs font-medium uppercase tracking-widest text-neutral-600">
              <span className="h-1.5 w-1.5 rounded-full bg-[#c65d47]" />
              Connect. Create. Transform.
            </div>
            <h1
              data-testid="hero-headline"
              className="font-display mt-6 text-4xl font-extrabold leading-[1.02] tracking-tight text-[#111] sm:text-5xl lg:text-7xl"
            >
              Find the right people for your{" "}
              <span className="relative inline-block">
                interior project
                <span className="absolute -bottom-1 left-0 h-2 w-full bg-[#c65d47]/25" />
              </span>
              .
            </h1>
            <p className="mt-6 max-w-xl text-base text-neutral-600 sm:text-lg">
              From a single wall or ceiling to a complete home or commercial interior project,
              connect with designers and contractors based on your actual requirements — not
              vague packages.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register?role=customer" data-testid="hero-start-project">
                <Button className="h-12 rounded-md bg-[#c65d47] px-6 text-base font-semibold text-white hover:bg-[#a94a37]">
                  Start a Project <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <Link to="/for-professionals" data-testid="hero-join-pro">
                <Button
                  variant="outline"
                  className="h-12 rounded-md border-[#111] px-6 text-base font-semibold text-[#111] hover:bg-[#111] hover:text-white"
                >
                  Join as a Professional
                </Button>
              </Link>
            </div>
            <div className="mt-8 flex flex-col divide-y divide-[#e5e5e0] rounded-lg border border-[#e5e5e0] bg-white/70 sm:flex-row sm:divide-x sm:divide-y-0">
              {stats.map((s) => (
                <div key={s.k} className="flex-1 px-4 py-3">
                  <p className="font-display text-lg font-bold">{s.k}</p>
                  <p className="text-xs text-neutral-500">{s.v}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="md:col-span-5">
            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-lg border border-[#e5e5e0] shadow-[0_20px_60px_rgba(17,17,17,0.08)]">
              <img src={HERO_IMG} alt="Modern interior" className="h-full w-full object-cover" />
              <div className="absolute inset-x-4 bottom-4 rounded-md border border-white/40 bg-[#111]/80 p-4 text-white backdrop-blur">
                <p className="font-display text-xs uppercase tracking-widest text-white/70">
                  Phase 1 · Foundation
                </p>
                <p className="mt-1 text-sm">
                  The Rachivo marketplace foundation is live. Create your account and set up a
                  role-based profile today.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PILLARS */}
      <section className="border-b border-[#e5e5e0] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24 lg:px-10">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">
                Why Rachivo
              </p>
              <h2 className="font-display mt-2 text-3xl font-extrabold tracking-tight text-[#111] sm:text-4xl">
                A marketplace built like a blueprint.
              </h2>
            </div>
            <p className="max-w-md text-sm text-neutral-600">
              Rachivo is a technology platform, not a construction company. We connect the
              customers, designers and contractors that make interior work happen.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {pillars.map((p) => {
              const Icon = p.icon;
              return (
                <div
                  key={p.title}
                  data-testid={`pillar-${p.title.toLowerCase().replace(/\s+/g, "-")}`}
                  className="group rounded-lg border border-[#e5e5e0] bg-[#f8f8f6] p-6 transition-transform duration-200 hover:-translate-y-1"
                >
                  <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-md bg-[#111] text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#111]">{p.title}</h3>
                  <p className="mt-2 text-sm text-neutral-600">{p.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SEGMENTS */}
      <section className="border-b border-[#e5e5e0]">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-16 sm:px-6 md:grid-cols-3 md:py-24 lg:px-10">
          {[
            { title: "For Customers", body: "Post exactly what you need — from one wall to a full villa — and get matched with the right professionals.", cta: "Create your project", to: "/register?role=customer", tag: "CUSTOMER" },
            { title: "For Designers", body: "Build a professional profile, showcase your services, and discover projects that fit your practice.", cta: "Join as a Designer", to: "/register?role=designer", tag: "DESIGNER" },
            { title: "For Contractors", body: "List your specializations, project size range and service areas. Discover execution work near you.", cta: "Join as a Contractor", to: "/register?role=contractor", tag: "CONTRACTOR" },
          ].map((c) => (
            <div
              key={c.title}
              className="flex flex-col justify-between rounded-lg border border-[#e5e5e0] bg-white p-8"
              data-testid={`segment-${c.tag.toLowerCase()}`}
            >
              <div>
                <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">
                  {c.tag}
                </p>
                <h3 className="font-display mt-2 text-2xl font-extrabold tracking-tight">{c.title}</h3>
                <p className="mt-3 text-sm text-neutral-600">{c.body}</p>
              </div>
              <div className="mt-8 flex items-center justify-between">
                <Link to={c.to} className="inline-flex items-center gap-2 text-sm font-semibold text-[#111] hover:text-[#c65d47]">
                  {c.cta} <ArrowRight className="h-4 w-4" />
                </Link>
                <CheckCircle2 className="h-5 w-5 text-[#c65d47]" />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA STRIP */}
      <section className="bg-[#1c2a3a] text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 py-14 sm:px-6 md:flex-row md:items-center lg:px-10">
          <div>
            <p className="font-display text-xs uppercase tracking-widest text-white/60">
              Rachivo · Phase 1
            </p>
            <h3 className="font-display mt-2 text-3xl font-extrabold tracking-tight">
              Ready to shape your next interior?
            </h3>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/register" data-testid="cta-strip-register">
              <Button className="h-12 rounded-md bg-[#c65d47] px-6 text-base font-semibold text-white hover:bg-[#a94a37]">
                Create Free Account
              </Button>
            </Link>
            <Link to="/services" data-testid="cta-strip-services">
              <Button
                variant="outline"
                className="h-12 rounded-md border-white bg-transparent px-6 text-base font-semibold text-white hover:bg-white hover:text-[#111]"
              >
                Explore Services
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
