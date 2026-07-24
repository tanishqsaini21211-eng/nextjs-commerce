import React from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "@/components/PublicNavbar";
import PublicFooter from "@/components/PublicFooter";
import { Button } from "@/components/ui/button";

const steps = [
  { n: "01", t: "Create your account", d: "Sign up as a customer, designer or contractor. Rachivo tailors your dashboard around your role." },
  { n: "02", t: "Complete your profile", d: "Add your location, services or specializations, experience and a short bio. Track completion in real time." },
  { n: "03", t: "Explore the marketplace", d: "Customers browse professionals. Designers and contractors discover matching customer intent." },
  { n: "04", t: "Collaborate on projects", d: "Proposals, quotations, project files and messaging arrive across upcoming phases — the foundation is already here." },
];

export default function HowItWorks() {
  return (
    <div className="min-h-screen bg-[#f8f8f6]">
      <PublicNavbar />
      <section className="border-b border-[#e5e5e0] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24 lg:px-10">
          <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">
            How It Works
          </p>
          <h1 className="font-display mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">
            A calm, structured way to run interior work.
          </h1>
          <p className="mt-4 max-w-2xl text-neutral-600">
            Phase 1 lays the account, profile and service catalogue foundation. Future phases add
            projects, proposals, messaging and reviews on top of the same architecture.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-10">
        <div className="grid gap-6 md:grid-cols-2">
          {steps.map((s) => (
            <div key={s.n} className="rounded-lg border border-[#e5e5e0] bg-white p-8" data-testid={`hiw-step-${s.n}`}>
              <p className="font-display text-5xl font-black tracking-tight text-[#c65d47]">{s.n}</p>
              <h3 className="font-display mt-3 text-xl font-extrabold">{s.t}</h3>
              <p className="mt-2 text-sm text-neutral-600">{s.d}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 flex justify-center">
          <Link to="/register" data-testid="hiw-cta-register">
            <Button className="h-12 rounded-md bg-[#c65d47] px-6 text-base font-semibold text-white hover:bg-[#a94a37]">
              Create your Rachivo account
            </Button>
          </Link>
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}
