"use client";

import React, { useEffect, useState } from "react";
import {
  Save,
  UserPlus,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Shield,
} from "lucide-react";
import { STATE_PREFIXES } from "@/lib/vehicle";
import { authClient } from "@/lib/auth-client";
import { usePageReveal } from "@/lib/gsap-utils";
import { formatISTDateTime } from "@/lib/ist";

interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
}

export function SettingsClient({ currentUserRole }: { currentUserRole: string }) {
  const revealRef = usePageReveal([]);

  // Operations defaults
  const [defaultStatePrefix, setDefaultStatePrefix] = useState("TN");
  const [defaultCashAmount, setDefaultCashAmount] = useState("0");
  const [defaultCreditAmount, setDefaultCreditAmount] = useState("0");
  const [tokenFooterText, setTokenFooterText] = useState(
    "Authorized Gate Pass • KMR LOGISTICS, Uthukottai"
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);

  // Staff list & creation
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"operator" | "admin" | "viewer">("operator");
  const [creatingUser, setCreatingUser] = useState(false);
  const [userMsg, setUserMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Change own password
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [changingPass, setChangingPass] = useState(false);
  const [passMsg, setPassMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.settings) {
          setDefaultStatePrefix(data.settings.defaultStatePrefix || "TN");
          setDefaultCashAmount(String(data.settings.defaultCashAmount ?? 0));
          setDefaultCreditAmount(String(data.settings.defaultCreditAmount ?? 0));
          setTokenFooterText(
            data.settings.tokenFooterText ||
              "Authorized Gate Pass • KMR LOGISTICS, Uthukottai"
          );
        }
      })
      .catch(() => {});

    fetch("/api/users")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.users) setUsers(data.users);
      })
      .catch(() => {});
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultStatePrefix,
          defaultCashAmount: Number(defaultCashAmount || 0),
          defaultCreditAmount: Number(defaultCreditAmount || 0),
          tokenFooterText,
        }),
      });
      if (res.ok) {
        setSettingsMsg("Operational defaults saved successfully.");
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingUser(true);
    setUserMsg(null);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          password: newPassword,
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add staff user");
      setUserMsg({ type: "ok", text: `Staff account created for ${data.user.email}` });
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      const uRes = await fetch("/api/users");
      if (uRes.ok) {
        const uData = await uRes.json();
        setUsers(uData.users || []);
      }
    } catch (err) {
      setUserMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to create user",
      });
    } finally {
      setCreatingUser(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPass(true);
    setPassMsg(null);
    try {
      const res = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: false,
      });
      if (res.error) {
        throw new Error(res.error.message || "Failed to change password");
      }
      setPassMsg({ type: "ok", text: "Password updated successfully." });
      setCurrentPassword("");
      setNextPassword("");
    } catch (err) {
      setPassMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to update password",
      });
    } finally {
      setChangingPass(false);
    }
  };

  return (
    <div ref={revealRef} className="max-w-5xl space-y-6">
      <div data-gsap="page-header">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          System Settings
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
          Configure KMR LOGISTICS dispatch defaults, staff access control, and account security.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Dispatch Defaults */}
        <form
          onSubmit={handleSaveSettings}
          data-gsap="fade-up"
          className="corporate-card p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold">Operational Defaults</h2>
          {settingsMsg && (
            <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>{settingsMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1">Default Registration State</label>
            <select
              value={defaultStatePrefix}
              onChange={(e) => setDefaultStatePrefix(e.target.value)}
              className="w-full corporate-input px-3 py-2 text-sm"
            >
              {STATE_PREFIXES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Default CASH Rate (₹)</label>
              <input
                type="number"
                min="0"
                value={defaultCashAmount}
                onChange={(e) => setDefaultCashAmount(e.target.value)}
                className="w-full corporate-input px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Default CREDIT Rate (₹)</label>
              <input
                type="number"
                min="0"
                value={defaultCreditAmount}
                onChange={(e) => setDefaultCreditAmount(e.target.value)}
                className="w-full corporate-input px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Token Footer Label</label>
            <input
              type="text"
              value={tokenFooterText}
              onChange={(e) => setTokenFooterText(e.target.value)}
              className="w-full corporate-input px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950"
          >
            {savingSettings ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>Save Defaults</span>
          </button>
        </form>

        {/* Change Own Password */}
        <form
          onSubmit={handleChangePassword}
          data-gsap="fade-up"
          className="corporate-card p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-sky-500" />
            <h2 className="text-sm font-semibold">Account Password</h2>
          </div>

          {passMsg && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                passMsg.type === "ok"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                  : "bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-300"
              }`}
            >
              {passMsg.type === "ok" ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <AlertCircle className="h-4 w-4" />
              )}
              <span>{passMsg.text}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full corporate-input px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">New Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={nextPassword}
              onChange={(e) => setNextPassword(e.target.value)}
              className="w-full corporate-input px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={changingPass}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
          >
            {changingPass && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Update Password</span>
          </button>
        </form>
      </div>

      {/* Staff Access Control */}
      <div data-gsap="fade-up" className="corporate-card p-5 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-amber-500" />
            <h2 className="text-sm font-semibold">Staff Accounts &amp; Access Control</h2>
          </div>
          <span className="text-xs text-[var(--text-muted)]">{users.length} active users</span>
        </div>

        {currentUserRole === "admin" && (
          <form
            onSubmit={handleCreateUser}
            className="p-4 rounded-xl bg-[var(--bg-surface-muted)]/60 border border-[var(--border-subtle)] space-y-3"
          >
            <div className="text-xs font-semibold flex items-center gap-1.5">
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add Staff Member</span>
            </div>

            {userMsg && (
              <div
                className={`text-xs px-3 py-2 rounded-lg border ${
                  userMsg.type === "ok"
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                    : "bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-300"
                }`}
              >
                {userMsg.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Full Name"
                className="corporate-input px-3 py-2 text-xs"
              />
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Email Address"
                className="corporate-input px-3 py-2 text-xs"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Initial Password (8+ chars)"
                className="corporate-input px-3 py-2 text-xs"
              />
              <div className="flex gap-2">
                <select
                  value={newRole}
                  onChange={(e) =>
                    setNewRole(e.target.value as "operator" | "admin" | "viewer")
                  }
                  className="flex-1 corporate-input px-2.5 py-2 text-xs"
                >
                  <option value="operator">Operator</option>
                  <option value="admin">Admin</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950 shrink-0"
                >
                  {creatingUser ? "Adding…" : "Add"}
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase text-[var(--text-muted)]">
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3">Email</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3 text-right">Created (IST)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 px-3 font-medium">{u.name}</td>
                  <td className="py-2.5 px-3 font-mono text-[var(--text-secondary)]">{u.email}</td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-surface-muted)] text-[10px] font-bold uppercase">
                      {u.role}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[11px] text-[var(--text-muted)]">
                    {formatISTDateTime(u.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
