import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import PublicNavbar from "@/components/PublicNavbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

const ROLE_OPTIONS = [
  { key: "customer", label: "Customer", tagline: "I need interior or renovation work" },
  { key: "designer", label: "Designer", tagline: "I provide interior design services" },
  { key: "contractor", label: "Contractor", tagline: "I provide execution or contracting services" },
];

export default function Register() {
  const { register } = useAuth();
  const [params] = useSearchParams();
  const initialRole = params.get("role");
  const [role, setRole] = useState(
    ROLE_OPTIONS.find((r) => r.key === initialRole)?.key || "customer"
  );
  const [form, setForm] = useState({
    full_name: "", email: "", phone: "", password: "", confirm_password: "",
  });
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const nav = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (form.password !== form.confirm_password) {
      setErr("Passwords do not match");
      return;
    }
    if (form.password.length < 8) {
      setErr("Password must be at least 8 characters");
      return;
    }
    setLoading(true);
    try {
      const u = await register({ ...form, primary_role: role });
      toast.success("Welcome to Rachivo");
      nav(`/${u.primary_role}/dashboard`, { replace: true });
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f8f6]">
      <PublicNavbar />
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-10">
        <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">
          Create Account
        </p>
        <h1 className="font-display mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
          Join Rachivo in under a minute.
        </h1>
        <p className="mt-3 max-w-2xl text-sm text-neutral-600">
          Pick your primary role. You can add more roles from your profile in a future release.
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-3" data-testid="role-picker">
          {ROLE_OPTIONS.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setRole(r.key)}
              data-testid={`role-${r.key}`}
              className={`rounded-lg border p-5 text-left transition-colors ${
                role === r.key
                  ? "border-[#c65d47] bg-[#c65d47]/5 ring-1 ring-[#c65d47]"
                  : "border-[#e5e5e0] bg-white hover:border-[#111]"
              }`}
            >
              <p className="font-display text-lg font-extrabold">{r.label}</p>
              <p className="mt-1 text-xs text-neutral-500">{r.tagline}</p>
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-8 grid gap-6 md:grid-cols-2" data-testid="register-form">
          <div className="rounded-lg border border-[#e5e5e0] bg-white p-6">
            <h2 className="font-display text-lg font-extrabold">Your details</h2>
            <div className="mt-4 space-y-4">
              <div>
                <Label htmlFor="full_name">Full name</Label>
                <Input id="full_name" data-testid="reg-name" value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })} required minLength={2} />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" data-testid="reg-email" value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })} required />
              </div>
              <div>
                <Label htmlFor="phone">Phone number</Label>
                <Input id="phone" data-testid="reg-phone" value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })} required minLength={6} />
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[#e5e5e0] bg-white p-6">
            <h2 className="font-display text-lg font-extrabold">Secure your account</h2>
            <div className="mt-4 space-y-4">
              <div>
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" data-testid="reg-password" value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} />
                <p className="mt-1 text-xs text-neutral-500">Minimum 8 characters.</p>
              </div>
              <div>
                <Label htmlFor="confirm">Confirm password</Label>
                <Input id="confirm" type="password" data-testid="reg-confirm" value={form.confirm_password}
                  onChange={(e) => setForm({ ...form, confirm_password: e.target.value })} required minLength={8} />
              </div>
              {err && (
                <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" data-testid="register-error">
                  {err}
                </p>
              )}
              <Button type="submit" disabled={loading}
                className="h-11 w-full rounded-md bg-[#c65d47] text-white hover:bg-[#a94a37]"
                data-testid="register-submit">
                {loading ? "Creating account…" : "Create Account"}
              </Button>
              <p className="text-center text-sm text-neutral-600">
                Already have an account?{" "}
                <Link to="/login" className="font-semibold text-[#c65d47] hover:underline" data-testid="register-go-login">
                  Log in
                </Link>
              </p>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
