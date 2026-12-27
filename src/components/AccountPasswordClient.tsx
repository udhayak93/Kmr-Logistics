"use client";

import React, { useState } from "react";
import { KeyRound, CheckCircle2, AlertCircle, Loader2, Shield } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { usePageReveal } from "@/lib/gsap-utils";

export function AccountPasswordClient({
  email,
  name,
  roleLabel,
}: {
  email: string;
  name: string;
  roleLabel: string;
}) {
  const revealRef = usePageReveal([]);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (newPassword.length < 8) {
      setMsg({ type: "err", text: "New password should be at least 8 characters long." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setMsg({ type: "err", text: "New password and confirmation do not match." });
      return;
    }

    setSaving(true);
    try {
      const res = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: false,
      });
      if (res.error) {
        throw new Error(res.error.message || "Failed to update password");
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMsg({ type: "ok", text: "Your password has been updated securely." });
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to update password",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div ref={revealRef} className="max-w-xl mx-auto space-y-6">
      <div data-gsap="page-header">
        <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
          Account Security &amp; Password
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
          Update your initial password after first login to keep your {roleLabel} account secure.
        </p>
      </div>

      <div data-gsap="fade-up" className="corporate-card p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 text-xs">
          <div>
            <div className="font-bold text-sm">{name}</div>
            <div className="font-mono text-[var(--text-muted)]">{email}</div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#12A89A]/15 px-2.5 py-1 text-[10px] font-black uppercase text-[#0E8378] dark:text-[#4AE0D2]">
            <Shield className="h-3 w-3" />
            {roleLabel}
          </span>
        </div>

        {msg && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2 border ${
              msg.type === "ok"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300"
            }`}
          >
            {msg.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{msg.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full corporate-input px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">New Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full corporate-input px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full corporate-input px-3 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="fg-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
            <span>Update Password</span>
          </button>
        </form>
      </div>
    </div>
  );
}
