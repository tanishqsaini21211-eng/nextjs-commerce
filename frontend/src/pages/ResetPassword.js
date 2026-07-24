import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api, { formatApiError } from "@/lib/api";
import PublicNavbar from "@/components/PublicNavbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get("token") || "");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const nav = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (pw !== confirm) return setErr("Passwords do not match");
    if (pw.length < 8) return setErr("Password must be at least 8 characters");
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { token, new_password: pw });
      toast.success("Password reset. Please log in.");
      nav("/login", { replace: true });
    } catch (e) {
      setErr(formatApiError(e.response?.data?.detail));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f8f6]">
      <PublicNavbar />
      <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
        <h1 className="font-display text-3xl font-extrabold tracking-tight">Set a new password</h1>
        <p className="mt-3 text-sm text-neutral-600">Paste your reset token and choose a new password.</p>
        <form onSubmit={submit} className="mt-6 space-y-4 rounded-lg border border-[#e5e5e0] bg-white p-6" data-testid="reset-form">
          <div>
            <Label htmlFor="token">Reset token</Label>
            <Input id="token" data-testid="reset-token-input" value={token} onChange={(e) => setToken(e.target.value)} required />
          </div>
          <div>
            <Label htmlFor="pw">New password</Label>
            <Input id="pw" type="password" data-testid="reset-password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={8} />
          </div>
          <div>
            <Label htmlFor="confirm">Confirm new password</Label>
            <Input id="confirm" type="password" data-testid="reset-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={8} />
          </div>
          {err && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
          <Button type="submit" disabled={loading} className="h-11 w-full rounded-md bg-[#c65d47] text-white hover:bg-[#a94a37]" data-testid="reset-submit">
            {loading ? "Resetting…" : "Reset password"}
          </Button>
          <p className="text-center text-sm text-neutral-600">
            <Link to="/login" className="font-semibold text-[#c65d47] hover:underline">Back to login</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
