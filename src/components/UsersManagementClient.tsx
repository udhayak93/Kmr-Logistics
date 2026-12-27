"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Users,
  UserPlus,
  Edit3,
  Trash2,
  Power,
  X,
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { usePageReveal } from "@/lib/gsap-utils";
import { formatISTDateTime } from "@/lib/ist";

interface StaffUserRow {
  id: string;
  name: string;
  email: string;
  role: "admin" | "staff" | "viewer";
  isActive: boolean;
  createdAt: string;
}

export function UsersManagementClient({ currentUserId }: { currentUserId: string }) {
  const revealRef = usePageReveal([]);
  const [users, setUsers] = useState<StaffUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Create form
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"staff" | "admin" | "viewer">("staff");
  const [creating, setCreating] = useState(false);

  // Edit modal
  const [editing, setEditing] = useState<StaffUserRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState<"staff" | "admin" | "viewer">("staff");
  const [editNewPassword, setEditNewPassword] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/users", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadUsers();
    }, 0);
    return () => clearTimeout(t);
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setBanner(null);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create account");

      setName("");
      setEmail("");
      setPassword("");
      setRole("staff");
      setBanner({
        type: "ok",
        text: `Created ${data.user.role.toUpperCase()} account for ${data.user.email}.`,
      });
      await loadUsers();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to create user",
      });
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (u: StaffUserRow) => {
    setEditing(u);
    setEditName(u.name);
    setEditRole(u.role);
    setEditNewPassword("");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/admin/users/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          role: editRole,
          ...(editNewPassword ? { newPassword: editNewPassword } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update user");

      setEditing(null);
      setBanner({ type: "ok", text: `Updated account ${data.user.email}.` });
      await loadUsers();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to update user",
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (u: StaffUserRow) => {
    setBanner(null);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update status");
      setBanner({
        type: "ok",
        text: `${u.email} is now ${!u.isActive ? "Active" : "Deactivated"}.`,
      });
      await loadUsers();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Status update failed",
      });
    }
  };

  const handleDelete = async (u: StaffUserRow) => {
    setBanner(null);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to remove user");
      setBanner({ type: "ok", text: `Removed user ${u.email}.` });
      await loadUsers();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Delete failed",
      });
    }
  };

  return (
    <div ref={revealRef} className="max-w-5xl mx-auto space-y-6">
      <div
        data-gsap="page-header"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
              User &amp; Staff Management
            </h1>
            <span className="rounded-full border border-[#12A89A]/35 bg-[#12A89A]/10 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#0E8378] dark:text-[#4AE0D2]">
              ADMIN ONLY
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Provision Staff &amp; Admin login accounts, assign roles, reset passwords, and manage access.
          </p>
        </div>
        <button
          type="button"
          onClick={loadUsers}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] self-start"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {banner && (
        <div
          className={`corporate-card px-4 py-3 text-xs flex items-center justify-between ${
            banner.type === "ok"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300"
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            {banner.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            {banner.text}
          </span>
          <button type="button" onClick={() => setBanner(null)}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Provision User Form */}
      <form data-gsap="fade-up" onSubmit={handleCreate} className="corporate-card p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
          <UserPlus className="h-4 w-4 text-[#6555D9]" />
          <span>Create New Staff / Admin Account</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full Name"
            className="corporate-input px-3 py-2 text-xs"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email Address"
            className="corporate-input px-3 py-2 text-xs"
          />
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 6 chars)"
            className="corporate-input px-3 py-2 text-xs"
          />
          <div className="flex gap-2">
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as "staff" | "admin" | "viewer")}
              className="flex-1 corporate-input px-2.5 py-2 text-xs"
              aria-label="Account Role"
            >
              <option value="staff">STAFF</option>
              <option value="admin">ADMIN</option>
              <option value="viewer">VIEWER</option>
            </select>
            <button
              type="submit"
              disabled={creating}
              className="fg-btn-primary px-4 py-2 rounded-xl text-xs font-bold shrink-0"
            >
              {creating ? "Creating…" : "Create"}
            </button>
          </div>
        </div>
      </form>

      {/* Users Table */}
      <div data-gsap="fade-up" className="corporate-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center gap-2 text-sm font-bold">
          <Users className="h-4 w-4 text-[#12A89A]" />
          <span>Registered Accounts ({users.length})</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Created (IST)</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {users.map((u) => {
                const isSelf = u.id === currentUserId;
                return (
                  <tr key={u.id} className="hover:bg-[var(--bg-surface-muted)]/40">
                    <td className="py-3 px-4 font-semibold">
                      {u.name}
                      {isSelf && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-[#6555D9]/15 text-[#6555D9]">
                          YOU
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-[var(--text-secondary)]">{u.email}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          u.role === "admin"
                            ? "bg-[#6555D9]/15 text-[#6555D9] dark:text-[#A599FF]"
                            : "bg-[#12A89A]/15 text-[#0E8378] dark:text-[#4AE0D2]"
                        }`}
                      >
                        {u.role.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          u.isActive
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-red-500/15 text-red-600 dark:text-red-300"
                        }`}
                      >
                        {u.isActive ? "Active" : "Disabled"}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[var(--text-muted)]">
                      {formatISTDateTime(u.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      {!isSelf && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>{u.isActive ? "Disable" : "Enable"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-500/40 text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit User Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div
            style={{ backgroundColor: "var(--bg-surface-solid)" }}
            className="w-full max-w-md corporate-card overflow-hidden"
          >
            <div className="h-1 w-full fg-prism-bar" />
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <h3 className="text-sm font-bold">Edit Account ({editing.email})</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 rounded-lg text-[var(--text-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full corporate-input px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Role</label>
                <select
                  value={editRole}
                  disabled={editing.id === currentUserId}
                  onChange={(e) =>
                    setEditRole(e.target.value as "staff" | "admin" | "viewer")
                  }
                  className="w-full corporate-input px-3 py-2 text-sm disabled:opacity-60"
                >
                  <option value="staff">STAFF</option>
                  <option value="admin">ADMIN</option>
                  <option value="viewer">VIEWER</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Reset Password (Optional, min 6 chars)
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={editNewPassword}
                  onChange={(e) => setEditNewPassword(e.target.value)}
                  placeholder="Leave blank to keep current password"
                  className="w-full corporate-input px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-3.5 py-2 rounded-xl border border-[var(--border-strong)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold"
                >
                  {savingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
