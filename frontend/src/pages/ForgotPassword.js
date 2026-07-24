import React, { useState } from "react";
import { Link } from "react-router-dom";
import api, { formatApiError } from "@/lib/api";
import PublicNavbar from "@/components/PublicNavbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [token, setToken] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setMsg(""); setToken(""); setLoading(true);
    try {
      const { data } = await api.post("/auth/forgot-password", { email });
      setMsg(data.message);
      if (data.reset_token) setToken(data.reset_token);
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
        <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">Recovery</p>
        <h1 className="font-display mt-3 text-3xl font-extrabold tracking-tight">Reset your password</h1>
        <p className="mt-3 text-sm text-neutral-600">
          Enter the email associated with your Rachivo account. Phase 1 returns the reset token in-app since email delivery is mocked.
        </p>
        <form onSubmit={submit} className="mt-6 rounded-lg border border-[#e5e5e0] bg-white p-6" data-testid="forgot-form">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" required data-testid="forgot-email"
            value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" disabled={loading}
            className="mt-5 h-11 w-full rounded-md bg-[#111] text-white hover:bg-black"
            data-testid="forgot-submit">
            {loading ? "Sending…" : "Get reset token"}
          </Button>
          {msg && (
            <div className="mt-4 rounded-md border border-[#c65d47]/30 bg-[#c65d47]/5 p-3 text-sm text-[#7a3423]" data-testid="forgot-msg">
              <p>{msg}</p>
              {token && (
                <>
                  <p className="mt-2 text-xs uppercase tracking-widest">Reset token</p>
                  <code className="mt-1 block break-all rounded bg-white px-2 py-1 text-xs" data-testid="forgot-token">
                    {token}
                  </code>
                  <Link
                    to={`/reset-password?token=${token}`}
                    className="mt-3 inline-block text-sm font-semibold text-[#c65d47] hover:underline"
                    data-testid="forgot-continue"
                  >
                    Continue to reset →
                  </Link>
                </>
              )}
            </div>
          )}
          {err && <p className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        </form>
        <p className="mt-6 text-center text-sm text-neutral-600">
          Remembered it? <Link to="/login" className="font-semibold text-[#c65d47] hover:underline">Log in</Link>
        </p>
      </div>
    </div>
  );
}
