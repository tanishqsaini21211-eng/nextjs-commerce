# RACHIVO — Product Requirements (Living Doc)

## Original problem statement (verbatim summary)
Rachivo is a technology marketplace that connects Customers, Interior Designers, Contractors and (future) Vendors for interior design, renovation and construction projects of every size — from one wall to a full villa or commercial space. Brand line: "Connect. Create. Transform."

Phase 1 (delivered): responsive web app (React + FastAPI + MongoDB) foundation. No native mobile in this phase.

## Architecture
- Frontend: React 19 + React Router 7 + Tailwind + shadcn/ui + sonner
- Backend: FastAPI (all routes under `/api`), Motor (async MongoDB)
- Auth: JWT (HS256) via Bearer token stored in localStorage (`rv_token`)
- Fonts: Cabinet Grotesk (display) + Manrope (body), loaded from Fontshare
- Colors: Tinted Stone bg (#F8F8F6), Terracotta accent (#C65D47), Slate secondary (#1C2A3A)
- Db: `users`, `customer_profiles`, `designer_profiles`, `contractor_profiles`, `password_reset_tokens` (indexed on email, user_id, token)

## Personas
1. Customer — needs interior/renovation work
2. Designer — provides interior design services
3. Contractor — provides execution/contracting services
4. Admin — platform admin (structural)
5. Future: Vendor — material supplier

## Core requirements (Phase 1 acceptance — DONE)
1. Public landing (hero, pillars, segments, CTA strip, footer)
2. Register / Login / Logout / Forgot / Reset password
3. Primary role selection at signup (customer/designer/contractor)
4. Protected routes with backend authorization
5. Role-based dashboards at `/customer/dashboard`, `/designer/dashboard`, `/contractor/dashboard`
6. Role-specific profiles + dynamic completion % (0–100)
7. Service catalogue (5 categories, 30+ services) driving designer services and contractor specializations
8. Find Professionals directory with role/city/service filters
9. Responsive mobile navigation (hamburger drawer + collapsible dashboard sidebar)
10. Scalable Mongo schema supporting future PROJECTS / PROPOSALS / QUOTATIONS / MESSAGES / REVIEWS / VENDORS

## What's been implemented (2026-02)
- ✅ Full auth flow (register, login, logout, /auth/me, forgot-password with token, reset-password)
- ✅ Bcrypt password hashing, JWT 7-day access tokens
- ✅ Seeded admin + 3 demo users on startup (customer/designer/contractor with realistic profile data)
- ✅ Backend: `/services`, `/roles`, `/profile` (GET + PATCH), `/professionals` (filterable), `/dashboard/summary`
- ✅ Public pages: `/`, `/services`, `/professionals`, `/how-it-works`, `/for-professionals`
- ✅ Auth pages: `/login`, `/register`, `/forgot-password`, `/reset-password`
- ✅ Role dashboards + Profile page + Settings page + Placeholder for Phase-2 sub-routes
- ✅ 26/26 backend pytest tests pass, all critical frontend flows verified

## Phase 1 Final Audit (2026-02, iteration 3)
- ✅ 49/49 backend pytest tests pass (regression + audit suite)
- ✅ RBAC verified backend + frontend (customer→designer redirect, anonymous→login)
- ✅ Data isolation verified with two designer accounts A/B
- ✅ Data persistence: register→profile→save→refresh→logout→login → data intact for all 3 roles
- ✅ Password storage: bcrypt $2b$ hashes only, no plaintext, no leaks in /me or /profile
- ✅ Service catalogue: exact 5 categories × 25 items match spec; 14 contractor specializations
- ✅ Responsive verified at 375 / 768 / 1024 / 1440 — zero horizontal overflow after tablet-nav fix (lg: breakpoint)
- ✅ Password reset token single-use; demo passwords restored to Demo@123

## Phase 2 — Customer Project Creation (2026-02)
- ✅ 37/37 Phase-2 backend tests + Phase-1 regression pass (iteration_4)
- ✅ 6-step wizard (Scope → Services → Details → Budget → Files → Review) with autosave-on-Next
- ✅ Project CRUD: POST/GET/PATCH/DELETE `/api/projects`, `/publish`, `/archive`
- ✅ Inline base64 file uploads via `/api/projects/{id}/files` (5MB/file, 8 files/project)
- ✅ Owner-only enforcement backend + frontend RBAC
- ✅ My Projects list + Project Detail with status badges, previews
- ✅ Customer dashboard summary: total/active/draft project counts (live)
- ✅ Title guard fix: PATCH with empty title stores null so publish-time guard triggers correctly
- ✅ Mongo: `projects`, `project_files` collections with proper indexes

## Phase 3 — Professional Discovery + Proposals (2026-02)
- ✅ 46/46 Phase-3 backend pytest pass; 100% frontend flows verified (iteration_5)
- ✅ `GET /api/marketplace/projects` with role-based relevance + filters (city/service/scope/budget/posted/q)
- ✅ `GET /api/marketplace/projects/{id}` with customer identity redaction
- ✅ Proposal CRUD (`/api/proposals`), duplicate-blocked, editable while submitted/under_review
- ✅ Customer actions: shortlist / accept / reject; accept flips project → `active`, sets `selected_proposal_id`
- ✅ First proposal auto-transitions project `published` → `receiving_proposals`
- ✅ Live dashboard counts across all 3 roles (proposals_received, submitted_proposals, available/matching_projects, active_projects)
- ✅ RBAC enforced everywhere (customer can't touch /marketplace, pros can't touch other pros' proposals, etc.)
- ✅ Mongo indexes: `proposals.id` unique, `(project_id, professional_id)` compound

## Phase 4 — Workspace + Messaging + Notifications (2026-02)
- ✅ 37/37 Phase-4 backend pytest + 46/46 Phase-3 regression pass (iteration_6)
- ✅ Mobile overflow fixed (iteration_7 verified 0px on all pages @390)
- ✅ Accept flow now sets project → `professional_selected`, `selected_professional_id`, auto-rejects other pending proposals with `auto_rejected=true`
- ✅ Workspace page for both customer + accepted pro at `/{role}/dashboard/workspace/:id` with Overview / Messages / Files / Activity tabs
- ✅ First message auto-transitions `professional_selected` → `discussion`; role-based status transition matrix (STATUS_TRANSITIONS)
- ✅ File uploads by both customer and pro, tagged with `uploaded_by_role`
- ✅ Notifications system with sidebar badge (30s poll), full `/notifications` page, mark-single + mark-all
- ✅ Activity feed with proposal_submitted / proposal_accepted / status_changed / file_uploaded events
- ✅ Mongo indexes: messages(id + project_id+created_at), project_activity(id + project_id+created_at), notifications(id + user_id+created_at)
- ✅ Privacy: customer email/phone never leaked on /workspace or /messages endpoints
- ⚠️ server.py now ~1675 lines — recommend splitting into routers before Phase 5

## Phase 5 — Trust: Portfolio, Verifications, Reviews (2026-02)
- ✅ 35/35 Phase-5 backend pytest + full frontend flows pass (iteration_8), route conflict fixed and revalidated (iteration_9)
- ✅ Portfolio CRUD for designers/contractors with categories, featured toggle, media (5MB × 12 items per project) — all items explicitly labeled `source='self_reported'`
- ✅ Verification framework: identity / business / experience types; documents stored inline but NEVER returned as bytes/data_url on any endpoint
- ✅ Reviews restricted to (customer of a COMPLETED project + selected_professional_id present + unique per project) — verified 409/400/403 all fire
- ✅ Trust computation: `identity_verified` / `business_verified` / `rachivo_verified` (auto = ≥1 completed Rachivo project) / `verification_pending` / `average_rating` / `review_count` / `portfolio_count` / `completed_projects`
- ✅ Public `/api/pros/{id}` + `/api/pros/{id}/reviews` — no email/phone/password_hash leaked; customer reviewers shown as first name + initials only
- ✅ Frontend: PortfolioManager, Verifications page with trust snapshot, Public professional profile with badges + stats + portfolio + reviews, review dialog inside completed-project workspace
- ✅ Sidebar `Verifications` link added for pros; Professionals directory cards now link to `/pros/:id`
- ⚠️ `server.py` is now ~2200 lines — router split urgently recommended before Phase 6

## Code Quality Pass (2026-02-24)
- ✅ Applied targeted code-quality fixes from the code review report (iteration_10 regression passed 9/9 backend + 100% frontend, no regressions):
  - `Workspace.js`: wrapped `loadWorkspace`/`loadMessages`/`loadActivity` in `useCallback`; fixed missing `Star` + `Dialog/DialogContent/DialogHeader/DialogTitle/DialogFooter` imports that were runtime blockers on the review modal
  - `App.js`: extracted `PLACEHOLDER_ROUTES` + `CUSTOMER_ROLES`/`DESIGNER_ROLES`/`CONTRACTOR_ROLES` to module scope, wrapped `RoleDashboardRoute` roles in `useMemo` — eliminates re-render churn from unstable prop arrays
  - `Dashboard.js`: replaced array-index keys in Recent Activity with stable `${r.kind}-${r.at || i}`
  - `AuthContext.js`: `logout` catch now logs a warning instead of silently swallowing
  - `DashboardLayout.js`: unread-poll catch now logs a `console.debug` in non-prod (was silent)
  - Marketplace pages: normalized `// eslint-disable-next-line react-hooks/exhaustive-deps` comment format
- ❎ Deferred (documented as false positives / out of scope):
  - "Undefined summary" at `server.py:532` — confirmed defined in all 4 branches (customer/designer/contractor/else); regression suite verifies live 200 responses for all 3 roles
  - `is` vs `==` — every current usage (`is None`, `is True`, `is False`) is the PEP8/E712-preferred idiom; no changes needed
  - `localStorage` → httpOnly cookie migration — deferred to a dedicated auth-hardening pass (requires CORS + Set-Cookie config; too invasive for a code-quality pass)
  - Deep `server.py` router split — flagged for a separate "modularize backend" task once product scope stabilizes

## Prioritized backlog

### P0 (next up)
- Real project creation (Phase 2 kickoff): scope picker (wall/ceiling/room/full home/commercial), service picking, budget, timeline, location, photo/video/reference uploads
- Object storage for profile photos + project files
- Email delivery for password reset via Resend (replace mocked reset_token payload)

### P1
- Portfolio uploads for designers/contractors (currently placeholder)
- Multi-role support (User can hold both customer + designer roles)
- Vendor role scaffolding

### P2
- Admin dashboard for verification workflows
- Ratings and reviews
- Messaging / project workspace
- AI project matching + advanced visualization

## Test credentials
See `/app/memory/test_credentials.md`.
