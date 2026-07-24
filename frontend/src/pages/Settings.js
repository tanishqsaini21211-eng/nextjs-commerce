import React from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";

export default function Settings() {
  const { user, logout } = useAuth();
  const nav = useNavigate();

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl" data-testid="settings-page">
        <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">Settings</p>
        <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Account settings</h1>

        <div className="mt-6 space-y-4">
          <div className="rounded-lg border border-[#e5e5e0] bg-white p-6">
            <p className="font-display text-sm font-bold uppercase tracking-widest">Account</p>
            <div className="mt-3 grid gap-2 text-sm">
              <div className="flex justify-between border-b border-[#efece6] py-2"><span className="text-neutral-500">Name</span><span className="font-medium">{user?.full_name}</span></div>
              <div className="flex justify-between border-b border-[#efece6] py-2"><span className="text-neutral-500">Email</span><span className="font-medium">{user?.email}</span></div>
              <div className="flex justify-between border-b border-[#efece6] py-2"><span className="text-neutral-500">Phone</span><span className="font-medium">{user?.phone}</span></div>
              <div className="flex justify-between border-b border-[#efece6] py-2"><span className="text-neutral-500">Primary role</span><span className="font-medium capitalize">{user?.primary_role}</span></div>
              <div className="flex justify-between py-2"><span className="text-neutral-500">Account status</span><span className="font-medium">{user?.account_status}</span></div>
            </div>
          </div>

          <div className="rounded-lg border border-[#e5e5e0] bg-white p-6">
            <p className="font-display text-sm font-bold uppercase tracking-widest">Security</p>
            <p className="mt-1 text-xs text-neutral-500">
              To change your password, log out and use the "Forgot password" flow (email delivery is mocked in Phase 1).
            </p>
            <Button
              variant="outline"
              className="mt-4"
              data-testid="settings-logout"
              onClick={async () => { await logout(); nav("/"); }}
            >
              Log out
            </Button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
