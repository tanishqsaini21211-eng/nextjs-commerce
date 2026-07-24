import React from "react";
import DashboardLayout from "@/components/DashboardLayout";

export default function Placeholder({ title, note }) {
  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl" data-testid="placeholder-page">
        <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">Coming soon</p>
        <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-3 text-sm text-neutral-600">{note}</p>
        <div className="mt-8 rounded-lg border border-dashed border-[#e5e5e0] bg-white p-10 text-center">
          <p className="font-display text-lg font-bold">This module arrives in an upcoming phase.</p>
          <p className="mt-1 text-sm text-neutral-500">Phase 1 delivers the account, profile, and catalogue foundation.</p>
        </div>
      </div>
    </DashboardLayout>
  );
}
