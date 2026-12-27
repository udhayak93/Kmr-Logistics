"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  PlusCircle,
  Truck,
  LogOut as ExitIcon,
  History,
  CarFront,
  Building2,
  Wallet,
  BarChart3,
  Settings,
  Sun,
  Moon,
  Menu,
  X,
  Clock,
  LogOut,
  ChevronRight,
  ShieldCheck,
  UserCheck,
  FileSpreadsheet,
  CalendarRange,
  ClipboardList,
  Users,
  KeyRound,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { useTheme } from "./ThemeProvider";
import { authClient } from "@/lib/auth-client";
import { displayRoleLabel, isAdminRole } from "@/lib/roles";

export interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const BASE_GROUPS: NavGroup[] = [
  {
    title: "Fleet & Trip Operations",
    items: [
      { label: "Dashboard", href: "/", icon: LayoutDashboard },
      { label: "Trip Entry", href: "/entry", icon: PlusCircle },
      { label: "Owner Master", href: "/owners", icon: Building2 },
      { label: "Vehicle Registration", href: "/vehicles", icon: CarFront },
      { label: "Driver Management", href: "/drivers", icon: UserCheck },
      { label: "Trip History", href: "/trips", icon: ClipboardList },
    ],
  },
  {
    title: "Fleet Reports",
    items: [
      { label: "Daily Owner Report", href: "/reports/daily", icon: FileSpreadsheet },
      { label: "Monthly Owner Report", href: "/reports/monthly", icon: CalendarRange },
      { label: "Vehicle-wise Report", href: "/reports/vehicles", icon: CarFront },
      { label: "Financial & Token Reports", href: "/reports", icon: BarChart3 },
    ],
  },
  {
    title: "Tokens & Ledger",
    items: [
      { label: "Load Token", href: "/tokens/load", icon: Truck },
      { label: "OUT Token", href: "/tokens/out", icon: ExitIcon },
      { label: "Token History", href: "/tokens/history", icon: History },
      { label: "Payments", href: "/payments", icon: Wallet },
    ],
  },
];

interface AppShellProps {
  children: React.ReactNode;
  user: {
    name: string;
    email: string;
    role?: string;
  };
}

export function AppShell({ children, user }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [istTime, setIstTime] = useState<string>("");
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const updateClock = () => {
      setIstTime(
        new Intl.DateTimeFormat("en-IN", {
          timeZone: "Asia/Kolkata",
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        }).format(new Date())
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await authClient.signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const isAdmin = isAdminRole(user.role);
  const roleLabel = displayRoleLabel(user.role);

  const accountGroup: NavGroup = {
    title: isAdmin ? "Administration" : "Account",
    items: isAdmin
      ? [
          { label: "User Management", href: "/users", icon: Users },
          { label: "System Settings", href: "/settings", icon: Settings },
          { label: "Admin Panel", href: "/admin", icon: ShieldCheck, badge: "CRUD" },
          { label: "Change Password", href: "/account", icon: KeyRound },
        ]
      : [{ label: "Change Password", href: "/account", icon: KeyRound }],
  };

  const navGroups = [...BASE_GROUPS, accountGroup];
  const allFlatItems = navGroups.flatMap((g) => g.items);

  // Match longest prefix first so /reports/daily doesn't highlight /reports
  const activeItem =
    [...allFlatItems]
      .sort((a, b) => b.href.length - a.href.length)
      .find((item) =>
        item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`)
      ) || allFlatItems[0];

  const renderNavLinks = () => (
    <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4" aria-label="Primary Navigation">
      {navGroups.map((group) => (
        <div key={group.title} className="space-y-1">
          <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {group.title}
          </div>
          {group.items.map((item) => {
            const isActive = activeItem.href === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`group flex items-center justify-between rounded-xl px-3 py-2 text-[13px] font-semibold transition-all duration-150 ${
                  isActive
                    ? "bg-gradient-to-r from-[#6555D9]/20 to-[#3478E5]/10 text-[#6555D9] dark:text-[#A599FF] border border-[#6555D9]/35 shadow-xs"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-primary)] border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      isActive
                        ? "text-[#6555D9] dark:text-[#A599FF]"
                        : "text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge ? (
                  <span className="rounded-full bg-[#12A89A]/15 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#0E8378] dark:text-[#4AE0D2]">
                    {item.badge}
                  </span>
                ) : (
                  isActive && (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#3478E5] dark:text-[#7AB0FF]" />
                  )
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div
      id="kmr-app-shell"
      className="min-h-screen flex fg-glass-canvas text-[var(--text-primary)]"
    >
      {/* Desktop Glassmorphic Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[var(--bg-sidebar)] backdrop-blur-xl border-r border-[var(--border-subtle)] z-30">
        <div className="h-[3px] w-full fg-prism-bar shrink-0" />
        <div className="relative flex h-16 items-center px-5 border-b border-[var(--border-subtle)] overflow-hidden">
          <BrandLogo subtitle="UTHUKOTTAI HUB" />
        </div>

        {renderNavLinks()}

        {/* Sidebar Footer User Card */}
        <div className="border-t border-[var(--border-subtle)] p-3.5 bg-[var(--bg-surface-muted)]/60">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--text-primary)] truncate">{user.name}</p>
              <p className="text-[11px] text-[var(--text-muted)] truncate">
                <span className="font-bold text-[#0E8378] dark:text-[#4AE0D2]">
                  {roleLabel}
                </span>{" "}
                • {user.email}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              title="Sign Out"
              className="shrink-0 rounded-xl p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-sidebar-hover)] transition-colors"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] flex flex-col bg-[var(--bg-surface-solid)] border-r border-[var(--border-subtle)] z-10">
            <div className="h-[3px] w-full fg-prism-bar shrink-0" />
            <div className="flex h-16 items-center justify-between px-4 border-b border-[var(--border-subtle)]">
              <BrandLogo subtitle="UTHUKOTTAI HUB" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks()}
            <div className="border-t border-[var(--border-subtle)] p-4 flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{user.name}</p>
                <p className="text-[11px] text-[var(--text-muted)] truncate">
                  {roleLabel} • {user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded-xl p-2 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)]"
                title="Sign Out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Glass Header */}
        <header className="no-print sticky top-0 z-20 h-16 flex items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] backdrop-blur-xl">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-xl p-2 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex items-center gap-2 text-xs">
              <span className="font-black tracking-wider uppercase text-[#6555D9] dark:text-[#A599FF]">
                KMR LOGISTICS
              </span>
              <span className="text-[var(--text-muted)]">/</span>
              <span className="text-[var(--text-primary)] font-semibold truncate">
                {activeItem.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Live IST Clock */}
            <div
              className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-xs font-mono text-[var(--text-secondary)] tabular-nums"
              title="Asia/Kolkata (IST) Standard Time"
            >
              <Clock className="h-3.5 w-3.5 text-[#12A89A]" />
              <span>{istTime ? `${istTime} IST` : "IST"}</span>
            </div>

            {/* Quick Trip Entry CTA */}
            {pathname !== "/entry" && (
              <Link
                href="/entry"
                className="fg-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold tracking-wide"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Trip Entry</span>
              </Link>
            )}

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl p-2 border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              aria-label="Toggle Light/Dark Theme"
              title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-300" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
