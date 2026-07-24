import React, { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";

const links = [
  { to: "/", label: "Home" },
  { to: "/services", label: "Explore Services" },
  { to: "/professionals", label: "Find Professionals" },
  { to: "/how-it-works", label: "How It Works" },
  { to: "/for-professionals", label: "For Professionals" },
];

export default function PublicNavbar() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const goDashboard = () => {
    if (user && user.primary_role) navigate(`/${user.primary_role}/dashboard`);
  };

  return (
    <header
      data-testid="public-navbar"
      className="sticky top-0 z-40 w-full border-b border-[#e5e5e0] bg-[#f8f8f6]/90 backdrop-blur-xl"
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-10">
        <Link to="/" data-testid="nav-logo" className="flex items-center gap-2">
          <span className="inline-block h-3 w-3 rounded-sm bg-[#c65d47]" />
          <span className="font-display text-xl font-extrabold tracking-tight text-[#111]">
            RACHIVO
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.to === "/"}
              data-testid={`nav-link-${l.to.replace("/", "") || "home"}`}
              className={({ isActive }) =>
                `px-3 py-2 text-sm font-medium transition-colors ${
                  isActive ? "text-[#111]" : "text-neutral-500 hover:text-[#111]"
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {user ? (
            <>
              <Button
                data-testid="nav-open-dashboard"
                variant="outline"
                onClick={goDashboard}
                className="border-[#111] text-[#111] hover:bg-[#111] hover:text-white"
              >
                Dashboard
              </Button>
              <Button
                data-testid="nav-logout"
                onClick={logout}
                className="bg-[#111] text-white hover:bg-black"
              >
                Log out
              </Button>
            </>
          ) : (
            <>
              <Link to="/login" data-testid="nav-login">
                <Button
                  variant="ghost"
                  className="text-[#111] hover:bg-transparent hover:text-[#c65d47]"
                >
                  Login
                </Button>
              </Link>
              <Link to="/register" data-testid="nav-register">
                <Button className="rounded-md bg-[#c65d47] px-5 text-white hover:bg-[#a94a37]">
                  Create Account
                </Button>
              </Link>
            </>
          )}
        </div>

        <button
          data-testid="nav-mobile-toggle"
          className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#e5e5e0] md:hidden"
          onClick={() => setOpen((o) => !o)}
          aria-label="Toggle menu"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-[#e5e5e0] bg-[#f8f8f6] md:hidden" data-testid="mobile-menu">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.to === "/"}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `rounded-md px-3 py-2 text-sm font-medium ${
                    isActive ? "bg-[#111] text-white" : "text-neutral-700 hover:bg-[#efece6]"
                  }`
                }
                data-testid={`mobile-nav-${l.to.replace("/", "") || "home"}`}
              >
                {l.label}
              </NavLink>
            ))}
            <div className="mt-2 flex gap-2">
              {user ? (
                <>
                  <Button
                    className="flex-1 bg-[#111] text-white"
                    onClick={() => {
                      setOpen(false);
                      goDashboard();
                    }}
                    data-testid="mobile-open-dashboard"
                  >
                    Dashboard
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={() => {
                      setOpen(false);
                      logout();
                    }}
                    data-testid="mobile-logout"
                  >
                    Log out
                  </Button>
                </>
              ) : (
                <>
                  <Link to="/login" className="flex-1" onClick={() => setOpen(false)}>
                    <Button variant="outline" className="w-full" data-testid="mobile-login">
                      Login
                    </Button>
                  </Link>
                  <Link to="/register" className="flex-1" onClick={() => setOpen(false)}>
                    <Button
                      className="w-full bg-[#c65d47] text-white hover:bg-[#a94a37]"
                      data-testid="mobile-register"
                    >
                      Create
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
