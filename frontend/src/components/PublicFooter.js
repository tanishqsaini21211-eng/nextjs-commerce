import React from "react";
import { Link } from "react-router-dom";

export default function PublicFooter() {
  return (
    <footer className="border-t border-[#e5e5e0] bg-[#f8f8f6]" data-testid="public-footer">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4 lg:px-10">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-sm bg-[#c65d47]" />
            <span className="font-display text-lg font-extrabold tracking-tight">RACHIVO</span>
          </div>
          <p className="mt-3 text-sm text-neutral-500">
            Connect. Create. Transform. A technology platform for interior projects of every size.
          </p>
        </div>
        <div>
          <h4 className="font-display text-sm font-bold uppercase tracking-widest text-neutral-800">
            Platform
          </h4>
          <ul className="mt-3 space-y-2 text-sm text-neutral-600">
            <li><Link to="/services" className="hover:text-[#c65d47]">Explore Services</Link></li>
            <li><Link to="/professionals" className="hover:text-[#c65d47]">Find Professionals</Link></li>
            <li><Link to="/how-it-works" className="hover:text-[#c65d47]">How It Works</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-display text-sm font-bold uppercase tracking-widest text-neutral-800">
            For Professionals
          </h4>
          <ul className="mt-3 space-y-2 text-sm text-neutral-600">
            <li><Link to="/for-professionals" className="hover:text-[#c65d47]">Join as Designer</Link></li>
            <li><Link to="/for-professionals" className="hover:text-[#c65d47]">Join as Contractor</Link></li>
            <li><Link to="/register" className="hover:text-[#c65d47]">Create Account</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-display text-sm font-bold uppercase tracking-widest text-neutral-800">
            Account
          </h4>
          <ul className="mt-3 space-y-2 text-sm text-neutral-600">
            <li><Link to="/login" className="hover:text-[#c65d47]">Login</Link></li>
            <li><Link to="/forgot-password" className="hover:text-[#c65d47]">Forgot password</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-[#e5e5e0]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-4 py-6 text-xs text-neutral-500 sm:flex-row sm:items-center sm:px-6 lg:px-10">
          <p>© {new Date().getFullYear()} Rachivo. All rights reserved.</p>
          <p>Phase 1 · Foundation build</p>
        </div>
      </div>
    </footer>
  );
}
