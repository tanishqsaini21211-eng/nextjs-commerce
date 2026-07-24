import React from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "@/components/PublicNavbar";
import PublicFooter from "@/components/PublicFooter";
import { Button } from "@/components/ui/button";

const ARCHITECT_IMG = "https://images.pexels.com/photos/7937675/pexels-photo-7937675.jpeg";
const CONTRACTOR_IMG = "https://images.pexels.com/photos/34670926/pexels-photo-34670926.jpeg";

export default function ForProfessionals() {
  return (
    <div className="min-h-screen bg-[#f8f8f6]">
      <PublicNavbar />
      <section className="border-b border-[#e5e5e0] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24 lg:px-10">
          <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">
            For Professionals
          </p>
          <h1 className="font-display mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">
            Grow your interior practice on Rachivo.
          </h1>
          <p className="mt-4 max-w-2xl text-neutral-600">
            Whether you're a solo interior designer or a full execution contractor, Rachivo gives
            you a professional profile, service listing and future access to matched customer
            projects.
          </p>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-6 px-4 py-14 sm:px-6 md:grid-cols-2 lg:px-10">
        <div className="overflow-hidden rounded-lg border border-[#e5e5e0] bg-white" data-testid="fp-designer-card">
          <img src={ARCHITECT_IMG} alt="Designer" className="h-64 w-full object-cover" />
          <div className="p-8">
            <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">Designers</p>
            <h3 className="font-display mt-2 text-2xl font-extrabold">Showcase your design practice</h3>
            <ul className="mt-4 space-y-2 text-sm text-neutral-600">
              <li>· Professional profile with business name, bio and years of experience</li>
              <li>· Select from 8 core design services</li>
              <li>· Portfolio placeholder — ready for images in Phase 2</li>
              <li>· Availability &amp; starting price signals</li>
            </ul>
            <Link to="/register?role=designer" data-testid="fp-designer-cta">
              <Button className="mt-6 rounded-md bg-[#111] text-white hover:bg-black">
                Join as a Designer
              </Button>
            </Link>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-[#e5e5e0] bg-white" data-testid="fp-contractor-card">
          <img src={CONTRACTOR_IMG} alt="Contractor" className="h-64 w-full object-cover" />
          <div className="p-8">
            <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">Contractors</p>
            <h3 className="font-display mt-2 text-2xl font-extrabold">List your execution capability</h3>
            <ul className="mt-4 space-y-2 text-sm text-neutral-600">
              <li>· Add up to 14 execution specializations</li>
              <li>· Project size range signal to attract the right customers</li>
              <li>· Portfolio placeholder — ready for images in Phase 2</li>
              <li>· Service area coverage across cities</li>
            </ul>
            <Link to="/register?role=contractor" data-testid="fp-contractor-cta">
              <Button className="mt-6 rounded-md bg-[#c65d47] text-white hover:bg-[#a94a37]">
                Join as a Contractor
              </Button>
            </Link>
          </div>
        </div>
      </section>
      <PublicFooter />
    </div>
  );
}
