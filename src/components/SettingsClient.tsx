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
  MapPin,
  Plus,
  Edit3,
  Trash2,
  Power,
  Star,
  X,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { usePageReveal } from "@/lib/gsap-utils";
import { formatISTDateTime } from "@/lib/ist";
import {
  useRegistrationStates,
  RegistrationStateItem,
} from "@/lib/use-registration-states";

interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
}

export function SettingsClient({ currentUserRole }: { currentUserRole: string }) {
  const revealRef = usePageReveal([]);
  const isAdmin = currentUserRole === "admin";
  const {
    states: allStates,
    refresh: refreshStates,
  } = useRegistrationStates(isAdmin);

  const activeStates = allStates.filter((s) => s.isActive);

  // Operations defaults
  const [defaultStatePrefix, setDefaultStatePrefix] = useState("TN");
  const [defaultCashAmount, setDefaultCashAmount] = useState("0");
  const [defaultCreditAmount, setDefaultCreditAmount] = useState("0");
  const [tokenFooterText, setTokenFooterText] = useState(
    "Authorized Gate Pass • KMR LOGISTICS, Uthukottai"
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Admin state management
  const [newStateCode, setNewStateCode] = useState("");
  const [newStateName, setNewStateName] = useState("");
  const [addingState, setAddingState] = useState(false);
  const [stateMsg, setStateMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [editingState, setEditingState] = useState<RegistrationStateItem | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editName, setEditName] = useState("");
  const [savingEditState, setSavingEditState] = useState(false);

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
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save defaults");
      }
      setSettingsMsg({ type: "ok", text: "Operational defaults saved successfully." });
      void refreshStates();
    } catch (err) {
      setSettingsMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to save defaults",
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddState = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingState(true);
    setStateMsg(null);
    try {
      const res = await fetch("/api/admin/states", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: newStateCode,
          name: newStateName,
          isActive: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add state");
      setNewStateCode("");
      setNewStateName("");
      setStateMsg({
        type: "ok",
        text: `Added ${data.state.name} (${data.state.code}) to active registration states.`,
      });
      await refreshStates();
    } catch (err) {
      setStateMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to add state",
      });
    } finally {
      setAddingState(false);
    }
  };

  const handleToggleStateActive = async (st: RegistrationStateItem) => {
    setStateMsg(null);
    try {
      const res = await fetch(`/api/admin/states/${st.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !st.isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update state status");
      setStateMsg({
        type: "ok",
        text: `${st.name} (${st.code}) is now ${!st.isActive ? "active" : "inactive"}.`,
      });
      await refreshStates();
    } catch (err) {
      setStateMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to update state",
      });
    }
  };

  const handleSetDefaultState = async (st: RegistrationStateItem) => {
    setStateMsg(null);
    try {
      const res = await fetch(`/api/admin/states/${st.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: true, setAsDefault: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to set default state");
      setDefaultStatePrefix(st.code);
      setStateMsg({
        type: "ok",
        text: `${st.name} (${st.code}) set as Default Registration State.`,
      });
      await refreshStates();
    } catch (err) {
      setStateMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to set default state",
      });
    }
  };

  const handleSaveEditState = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingState) return;
    setSavingEditState(true);
    setStateMsg(null);
    try {
      const res = await fetch(`/api/admin/states/${editingState.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: editCode, name: editName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update state");
      setEditingState(null);
      setStateMsg({ type: "ok", text: `Updated ${data.state.name} (${data.state.code}).` });
      await refreshStates();
    } catch (err) {
      setStateMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to update state",
      });
    } finally {
      setSavingEditState(false);
    }
  };

  const handleDeleteState = async (st: RegistrationStateItem) => {
    setStateMsg(null);
    try {
      const res = await fetch(`/api/admin/states/${st.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to remove state");
      setStateMsg({ type: "ok", text: `Removed ${st.name} (${st.code}).` });
      await refreshStates();
    } catch (err) {
      setStateMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to remove state",
      });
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
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
          System Settings
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
          Configure KMR LOGISTICS dispatch defaults, active registration states, staff access, and account security.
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
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                settingsMsg.type === "ok"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                  : "bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-300"
              }`}
            >
              {settingsMsg.type === "ok" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{settingsMsg.text}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1">Default Registration State</label>
            <select
              value={defaultStatePrefix}
              onChange={(e) => setDefaultStatePrefix(e.target.value)}
              className="w-full corporate-input px-3 py-2 text-sm"
            >
              {activeStates.length === 0 ? (
                <option value={defaultStatePrefix}>{defaultStatePrefix}</option>
              ) : (
                activeStates.map((s) => (
                  <option key={s.id} value={s.code}>
                    {s.name} ({s.code})
                  </option>
                ))
              )}
            </select>
            <p className="text-[11px] text-[var(--text-muted)] mt-1">
              Preselected automatically on New Entry and vehicle registration forms.
            </p>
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
            className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold"
          >
            {savingSettings ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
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

      {/* Admin-Only Registration States Management */}
      {isAdmin && (
        <div data-gsap="fade-up" className="corporate-card p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#6555D9] dark:text-[#A599FF]" />
              <h2 className="text-sm font-semibold">Registration States Management</h2>
              <span className="rounded-full border border-[#12A89A]/35 bg-[#12A89A]/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#0E8378] dark:text-[#4AE0D2]">
                ADMIN ONLY
              </span>
            </div>
            <span className="text-xs text-[var(--text-muted)]">
              {activeStates.length} active • {allStates.length} total configured
            </span>
          </div>

          {stateMsg && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                stateMsg.type === "ok"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                  : "bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-300"
              }`}
            >
              {stateMsg.type === "ok" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{stateMsg.text}</span>
            </div>
          )}

          {/* Add State Form */}
          <form
            onSubmit={handleAddState}
            className="p-4 rounded-xl bg-[var(--bg-surface-muted)]/60 border border-[var(--border-subtle)] space-y-3"
          >
            <div className="text-xs font-semibold flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5" />
              <span>Add New Registration State</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-3">
                <input
                  type="text"
                  required
                  maxLength={3}
                  value={newStateCode}
                  onChange={(e) =>
                    setNewStateCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))
                  }
                  placeholder="Code (e.g. KA)"
                  className="w-full corporate-input px-3 py-2 text-xs font-mono font-bold uppercase"
                />
              </div>
              <div className="sm:col-span-6">
                <input
                  type="text"
                  required
                  value={newStateName}
                  onChange={(e) => setNewStateName(e.target.value)}
                  placeholder="State Name (e.g. Karnataka)"
                  className="w-full corporate-input px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={addingState}
                  className="w-full fg-btn-primary inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
                >
                  {addingState ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  <span>Add State</span>
                </button>
              </div>
            </div>
          </form>

          {/* States List */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase text-[var(--text-muted)]">
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-3">State Name</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {allStates.map((st) => {
                  const isDefault = st.code === defaultStatePrefix;
                  return (
                    <tr key={st.id} className="hover:bg-[var(--bg-surface-muted)]/30">
                      <td className="py-2.5 px-3 font-mono font-black text-[#6555D9] dark:text-[#A599FF]">
                        {st.code}
                      </td>
                      <td className="py-2.5 px-3 font-semibold">
                        <span>{st.name}</span>
                        {isDefault && (
                          <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-[#6555D9]/15 border border-[#6555D9]/35 px-2 py-0.5 text-[10px] font-bold text-[#6555D9] dark:text-[#A599FF]">
                            <Star className="h-2.5 w-2.5 fill-current" />
                            DEFAULT
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            st.isActive
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                              : "bg-slate-500/15 text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {st.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                        {!isDefault && st.isActive && (
                          <button
                            type="button"
                            onClick={() => handleSetDefaultState(st)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                          >
                            <Star className="h-3 w-3" />
                            <span>Set Default</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingState(st);
                            setEditCode(st.code);
                            setEditName(st.name);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]"
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={isDefault}
                          onClick={() => handleToggleStateActive(st)}
                          title={
                            isDefault
                              ? "Change Default Registration State before deactivating"
                              : st.isActive
                                ? "Deactivate state"
                                : "Activate state"
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-40"
                        >
                          <Power className="h-3 w-3" />
                          <span>{st.isActive ? "Deactivate" : "Activate"}</span>
                        </button>
                        {!isDefault && (
                          <button
                            type="button"
                            onClick={() => handleDeleteState(st)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-500/40 text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Staff Access Control */}
      <div data-gsap="fade-up" className="corporate-card p-5 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-amber-500" />
            <h2 className="text-sm font-semibold">Staff Accounts &amp; Access Control</h2>
          </div>
          <span className="text-xs text-[var(--text-muted)]">{users.length} active users</span>
        </div>

        {isAdmin && (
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
                  className="fg-btn-primary px-3.5 py-2 rounded-xl text-xs font-bold shrink-0"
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

      {/* Edit State Modal */}
      {editingState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div
            style={{ backgroundColor: "var(--bg-surface-solid)" }}
            className="w-full max-w-sm corporate-card overflow-hidden"
          >
            <div className="h-1 w-full fg-prism-bar" />
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <h3 className="text-sm font-bold">Edit State</h3>
              <button
                type="button"
                onClick={() => setEditingState(null)}
                className="p-1 rounded-lg text-[var(--text-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditState} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">State Code</label>
                <input
                  type="text"
                  required
                  maxLength={3}
                  value={editCode}
                  onChange={(e) =>
                    setEditCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))
                  }
                  className="w-full corporate-input px-3 py-2 font-mono font-bold uppercase"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">State Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full corporate-input px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingState(null)}
                  className="px-3.5 py-2 rounded-xl border border-[var(--border-strong)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEditState}
                  className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold"
                >
                  {savingEditState && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
