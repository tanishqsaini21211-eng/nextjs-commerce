import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import PublicNavbar from "@/components/PublicNavbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const nav = useNavigate();
  const loc = useLocation();

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setLoading(true);
    try {
      const u = await login(email, password);
      toast.success("Welcome back to Rachivo");
      const dest = loc.state?.from || `/${u.primary_role}/dashboard`;
      nav(dest, { replace: true });
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f8f6]">
      <PublicNavbar />
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:px-10">
        <div className="hidden md:block">
          <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">
            Welcome back
          </p>
          <h1 className="font-display mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">
            Log in to shape your next interior project.
          </h1>
          <p className="mt-4 text-neutral-600">
            Rachivo brings customers, designers and contractors to the same table — one
            professional profile, one project space, one clear conversation.
          </p>
          <div className="mt-8 rounded-lg border border-[#e5e5e0] bg-white p-5 text-sm text-neutral-600">
            <p className="font-display text-sm font-bold uppercase tracking-widest text-[#111]">
              Try the demo accounts
            </p>
            <ul className="mt-3 space-y-1">
              <li><span className="font-semibold">Customer:</span> customer@rachivo.com / Demo@123</li>
              <li><span className="font-semibold">Designer:</span> designer@rachivo.com / Demo@123</li>
              <li><span className="font-semibold">Contractor:</span> contractor@rachivo.com / Demo@123</li>
            </ul>
          </div>
        </div>

        <div className="rounded-lg border border-[#e5e5e0] bg-white p-8 shadow-[0_20px_60px_rgba(17,17,17,0.05)]">
          <h2 className="font-display text-2xl font-extrabold">Log in</h2>
          <p className="mt-1 text-sm text-neutral-500">Access your Rachivo dashboard.</p>
          <form className="mt-6 space-y-4" onSubmit={submit} data-testid="login-form">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email" type="email" required
                data-testid="login-email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link to="/forgot-password" className="text-xs text-[#c65d47] hover:underline" data-testid="login-forgot">
                  Forgot password?
                </Link>
              </div>
              <Input
                id="password" type="password" required
                data-testid="login-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            {err && (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" data-testid="login-error">
                {err}
              </p>
            )}
            <Button
              type="submit"
              disabled={loading}
              className="h-11 w-full rounded-md bg-[#111] text-white hover:bg-black"
              data-testid="login-submit"
            >
              {loading ? "Logging in…" : "Log in"}
            </Button>
          </form>
          <p className="mt-6 text-center text-sm text-neutral-600">
            New to Rachivo?{" "}
            <Link to="/register" className="font-semibold text-[#c65d47] hover:underline" data-testid="login-go-register">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
