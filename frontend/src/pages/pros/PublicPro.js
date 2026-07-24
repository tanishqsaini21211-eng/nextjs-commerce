import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import PublicNavbar from "@/components/PublicNavbar";
import PublicFooter from "@/components/PublicFooter";
import api from "@/lib/api";
import { BadgeCheck, ShieldCheck, MapPin, Award, Star, Image as ImageIcon, ArrowLeft } from "lucide-react";

function Stars({ value = 0 }) {
  const full = Math.round(value);
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`h-4 w-4 ${i <= full ? "fill-[#c65d47] text-[#c65d47]" : "text-neutral-300"}`} />
      ))}
    </span>
  );
}

export default function PublicPro() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    api.get(`/pros/${id}`).then(({ data }) => setData(data));
    api.get(`/pros/${id}/reviews`).then(({ data }) => setReviews(data.reviews));
  }, [id]);

  if (!data) {
    return (
      <div className="min-h-screen bg-[#f8f8f6]">
        <PublicNavbar />
        <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6"><p className="text-sm text-neutral-500">Loading professional…</p></div>
      </div>
    );
  }
  const p = data.professional;
  const t = data.trust;
  const initials = (p.full_name || "R").split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="min-h-screen bg-[#f8f8f6]" data-testid="public-pro-page">
      <PublicNavbar />
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-10">
        <Link to="/professionals" className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-500 hover:text-[#c65d47]"><ArrowLeft className="h-3.5 w-3.5" /> Back to Find Professionals</Link>

        {/* Header */}
        <div className="mt-4 rounded-lg border border-[#e5e5e0] bg-white p-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#1c2a3a] font-display text-lg font-bold text-white">
                {p.profile_photo ? <img src={p.profile_photo} alt="" className="h-full w-full rounded-full object-cover" /> : initials}
              </div>
              <div>
                <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">{p.role}</p>
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl" data-testid="pub-pro-name">{p.business_name || p.full_name}</h1>
                  {t.identity_verified && <BadgeCheck className="h-6 w-6 text-[#c65d47]" data-testid="badge-identity" />}
                </div>
                <p className="mt-1 text-sm text-neutral-500">{p.full_name}</p>
                <p className="mt-1 inline-flex items-center gap-1 text-sm text-neutral-600"><MapPin className="h-4 w-4" /> {[p.city, p.state].filter(Boolean).join(", ") || "Location TBD"}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {t.identity_verified && <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-emerald-800" data-testid="trust-identity"><ShieldCheck className="h-3 w-3" /> Identity Verified</span>}
              {t.business_verified && <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-emerald-800" data-testid="trust-business"><ShieldCheck className="h-3 w-3" /> Business Verified</span>}
              {t.rachivo_verified && <span className="inline-flex items-center gap-1 rounded-full border border-[#c65d47]/30 bg-[#c65d47]/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-[#7a3423]" data-testid="trust-rachivo"><Award className="h-3 w-3" /> Rachivo Verified</span>}
              {t.verification_pending && !t.identity_verified && !t.business_verified && (
                <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-amber-800">Verification Pending</span>
              )}
            </div>
          </div>

          {/* Stats */}
          <div className="mt-5 grid gap-3 rounded-md border border-[#e5e5e0] bg-[#f8f8f6] p-4 sm:grid-cols-4">
            <div><p className="text-xs uppercase tracking-widest text-neutral-500">Rating</p><p className="mt-1 flex items-center gap-2 font-display text-lg font-extrabold"><Stars value={t.average_rating || 0} /> <span className="text-sm text-neutral-500">{t.average_rating ? t.average_rating.toFixed(1) : "—"}</span></p></div>
            <div><p className="text-xs uppercase tracking-widest text-neutral-500">Reviews</p><p className="mt-1 font-display text-lg font-extrabold" data-testid="stat-review-count">{t.review_count}</p></div>
            <div><p className="text-xs uppercase tracking-widest text-neutral-500">Rachivo projects</p><p className="mt-1 font-display text-lg font-extrabold" data-testid="stat-completed">{t.completed_projects}</p></div>
            <div><p className="text-xs uppercase tracking-widest text-neutral-500">Portfolio</p><p className="mt-1 font-display text-lg font-extrabold" data-testid="stat-portfolio">{t.portfolio_count}</p></div>
          </div>
        </div>

        {/* Bio & services */}
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-[#e5e5e0] bg-white p-6">
            <p className="font-display text-sm font-bold uppercase tracking-widest">About</p>
            <p className="mt-2 whitespace-pre-line text-sm text-neutral-700">{p.bio || "This professional hasn't added a bio yet."}</p>
            {p.experience_level && (
              <p className="mt-3 text-xs text-neutral-500">Self-reported experience level: <span className="font-semibold capitalize">{p.experience_level}</span></p>
            )}
            {p.years_experience ? <p className="mt-1 text-xs text-neutral-500">{p.years_experience} years of experience</p> : null}
          </div>
          <div className="rounded-lg border border-[#e5e5e0] bg-white p-6">
            <p className="font-display text-sm font-bold uppercase tracking-widest">Services</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(p.services || []).length ? p.services.map((s) => <span key={s} className="rounded-full border border-[#e5e5e0] bg-[#f8f8f6] px-2.5 py-0.5 text-xs">{s}</span>) : <p className="text-sm text-neutral-500">No services listed yet.</p>}
            </div>
            <p className="mt-4 font-display text-xs uppercase tracking-widest text-neutral-500">Service areas</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {(p.service_areas || []).map((s) => <span key={s} className="rounded-full border border-[#e5e5e0] bg-white px-2 py-0.5 text-xs">{s}</span>)}
            </div>
          </div>
        </div>

        {/* Portfolio */}
        <div className="mt-6 rounded-lg border border-[#e5e5e0] bg-white p-6" data-testid="public-portfolio-section">
          <p className="font-display text-sm font-bold uppercase tracking-widest">Portfolio · Self-reported</p>
          {data.portfolio.length === 0 ? (
            <p className="mt-3 text-sm text-neutral-500">No portfolio projects yet.</p>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {data.portfolio.map((pp) => (
                <div key={pp.id} className="rounded-md border border-[#e5e5e0] bg-[#f8f8f6] p-4" data-testid={`public-portfolio-${pp.id}`}>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-neutral-300 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest">Self-Reported</span>
                    {pp.is_featured && <span className="rounded-full border border-[#c65d47]/30 bg-[#c65d47]/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-[#7a3423]">Featured</span>}
                  </div>
                  <h3 className="font-display mt-2 text-lg font-extrabold">{pp.title}</h3>
                  <p className="text-xs text-neutral-500">{[pp.category, pp.location, pp.completion_year].filter(Boolean).join(" · ")}</p>
                  {pp.description && <p className="mt-2 line-clamp-3 text-sm text-neutral-700">{pp.description}</p>}
                  {pp.media && pp.media.length > 0 && (
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {pp.media.slice(0, 6).map((m) => (
                        m.data_url
                          ? <img key={m.id} src={m.data_url} alt="" className="aspect-square w-full rounded object-cover" />
                          : <div key={m.id} className="flex aspect-square items-center justify-center rounded bg-white"><ImageIcon className="h-5 w-5 text-neutral-300" /></div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Reviews */}
        <div className="mt-6 rounded-lg border border-[#e5e5e0] bg-white p-6" data-testid="public-reviews-section">
          <p className="font-display text-sm font-bold uppercase tracking-widest">Reviews · Verified Rachivo Customers</p>
          {reviews.length === 0 ? (
            <p className="mt-3 text-sm text-neutral-500">No reviews yet. Only customers whose completed Rachivo projects were delivered by this professional can leave a review.</p>
          ) : (
            <div className="mt-4 space-y-4">
              {reviews.map((r) => (
                <div key={r.id} className="rounded-md border border-[#e5e5e0] bg-[#f8f8f6] p-4" data-testid={`review-item-${r.id}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1c2a3a] font-display text-xs font-bold text-white">{r.customer_initials}</div>
                      <div>
                        <p className="font-display text-sm font-extrabold">{r.customer_first_name}</p>
                        <p className="text-[10px] uppercase tracking-widest text-emerald-700">Verified Rachivo Customer</p>
                      </div>
                    </div>
                    <Stars value={r.rating} />
                  </div>
                  <p className="mt-3 whitespace-pre-line text-sm text-neutral-700">{r.review_text}</p>
                  {r.project?.title && <p className="mt-2 text-xs text-neutral-500">Project: {r.project.title}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <PublicFooter />
    </div>
  );
}
