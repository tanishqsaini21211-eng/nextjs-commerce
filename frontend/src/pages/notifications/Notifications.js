import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import DashboardLayout from "@/components/DashboardLayout";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";

const KIND_LABEL = {
  proposal_received: "Proposal received",
  proposal_accepted: "Proposal accepted",
  proposal_rejected: "Proposal rejected",
  proposal_shortlisted: "Proposal shortlisted",
  new_message: "New message",
  file_uploaded: "File uploaded",
  discussion_started: "Discussion started",
  work_started: "Work started",
  review_requested: "Review requested",
  revision_requested: "Revision requested",
  project_completed: "Project completed",
  project_cancelled: "Project cancelled",
  status_changed: "Status changed",
};

export default function Notifications() {
  const { user } = useAuth();
  const [items, setItems] = useState(null);
  const nav = useNavigate();

  const load = async () => {
    const { data } = await api.get("/notifications");
    setItems(data.notifications);
  };
  useEffect(() => { load(); }, []);

  const markRead = async (id) => {
    await api.post(`/notifications/${id}/read`);
    load();
  };
  const markAll = async () => {
    await api.post("/notifications/read-all");
    toast.success("All notifications marked as read");
    load();
  };
  const open = async (n) => {
    if (!n.read_at) await api.post(`/notifications/${n.id}/read`);
    if (n.project_id) {
      const role = user?.primary_role;
      if (role === "customer") nav(`/customer/dashboard/projects/${n.project_id}`);
      else nav(`/${role}/dashboard/workspace/${n.project_id}`);
    } else {
      load();
    }
  };

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl" data-testid="notifications-page">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-display text-xs uppercase tracking-widest text-[#c65d47]">Notifications</p>
            <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Recent activity</h1>
          </div>
          <Button variant="outline" onClick={markAll} data-testid="notif-mark-all">
            <CheckCheck className="mr-1 h-4 w-4" /> Mark all read
          </Button>
        </div>

        {items === null ? (
          <p className="mt-8 text-sm text-neutral-500">Loading…</p>
        ) : items.length === 0 ? (
          <div className="mt-8 rounded-lg border border-dashed border-[#e5e5e0] bg-white p-12 text-center" data-testid="notif-empty">
            <Bell className="mx-auto h-8 w-8 text-neutral-300" />
            <p className="mt-3 font-display text-lg font-extrabold">You&apos;re all caught up.</p>
            <p className="mt-1 text-sm text-neutral-500">Rachivo will notify you here about proposals, messages and status changes.</p>
          </div>
        ) : (
          <ul className="mt-6 space-y-2">
            {items.map((n) => (
              <li key={n.id} data-testid={`notif-${n.id}`}
                className={`cursor-pointer rounded-lg border p-4 transition-colors ${n.read_at ? "border-[#e5e5e0] bg-white" : "border-[#c65d47]/40 bg-[#c65d47]/5"}`}
                onClick={() => open(n)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">{KIND_LABEL[n.kind] || n.kind.replace(/_/g, " ")}</p>
                    <p className="mt-1 text-sm">{n.message}</p>
                    <p className="mt-1 text-xs text-neutral-500">{new Date(n.created_at).toLocaleString()}</p>
                  </div>
                  {!n.read_at && <span className="mt-1 h-2 w-2 rounded-full bg-[#c65d47]" data-testid={`notif-dot-${n.id}`} />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DashboardLayout>
  );
}
