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
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { useTheme } from "./ThemeProvider";
import { authClient } from "@/lib/auth-client";

export interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "New Entry", href: "/entry", icon: PlusCircle },
  { label: "Load Token", href: "/tokens/load", icon: Truck },
  { label: "OUT Token", href: "/tokens/out", icon: ExitIcon },
  { label: "Token History", href: "/tokens/history", icon: History },
  { label: "Vehicle Management", href: "/vehicles", icon: CarFront },
  { label: "Customer Management", href: "/customers", icon: Building2 },
  { label: "Payments", href: "/payments", icon: Wallet },
  { label: "Reports", href: "/reports", icon: BarChart3 },
  { label: "Settings", href: "/settings", icon: Settings },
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

  const activeItem =
    NAV_ITEMS.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    ) || NAV_ITEMS[0];

  const renderNavLinks = () => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Primary Navigation">
      {NAV_ITEMS.map((item) => {
        const isActive =
          item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={`group flex items-center justify-between rounded-lg px-3 py-2.5 text-[13px] font-medium transition-all duration-150 ${
              isActive
                ? "bg-[var(--bg-sidebar-active)] text-sky-300 border border-sky-400/20 shadow-xs"
                : "text-slate-300/85 hover:bg-[var(--bg-sidebar-hover)] hover:text-white border border-transparent"
            }`}
          >
            <span className="flex items-center gap-3">
              <Icon
                className={`h-4 w-4 shrink-0 transition-colors ${
                  isActive ? "text-amber-400" : "text-slate-400 group-hover:text-slate-200"
                }`}
              />
              <span>{item.label}</span>
            </span>
            {isActive && <ChevronRight className="h-3.5 w-3.5 text-sky-300/80" />}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div id="kmr-app-shell" className="min-h-screen flex bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[var(--bg-sidebar)] border-r border-slate-800/80 z-30">
        <div className="relative flex h-16 items-center px-5 border-b border-slate-800/80 overflow-hidden">
          <div
            className="absolute inset-0 opacity-20 bg-cover bg-center pointer-events-none"
            style={{ backgroundImage: "url('/images/brand-backdrop.webp')" }}
          />
          <div className="relative z-10">
            <BrandLogo lightText />
          </div>
        </div>

        {renderNavLinks()}

        {/* Sidebar Footer User Card */}
        <div className="border-t border-slate-800/80 p-3.5 bg-slate-950/40">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{user.name}</p>
              <p className="text-[11px] text-slate-400 truncate">
                {(user.role || "operator").toUpperCase()} • {user.email}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              title="Sign Out"
              className="shrink-0 rounded-lg p-2 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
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
          <aside className="relative w-72 max-w-[85vw] flex flex-col bg-[var(--bg-sidebar)] border-r border-slate-800 z-10">
            <div className="flex h-16 items-center justify-between px-4 border-b border-slate-800">
              <BrandLogo lightText />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-white"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks()}
            <div className="border-t border-slate-800 p-4 flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">{user.name}</p>
                <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded-lg p-2 text-slate-300 hover:bg-slate-800"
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
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-20 h-16 flex items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <span className="font-semibold tracking-wider uppercase">KMR LOGISTICS</span>
                <span>/</span>
                <span className="text-[var(--text-secondary)] font-medium truncate">
                  {activeItem.label}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Live IST Clock */}
            <div
              className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/70 text-xs font-mono text-[var(--text-secondary)] tabular-nums"
              title="Asia/Kolkata (IST) Standard Time"
            >
              <Clock className="h-3.5 w-3.5 text-amber-500" />
              <span>{istTime ? `${istTime} IST` : "IST"}</span>
            </div>

            {/* Quick New Entry CTA */}
            {pathname !== "/entry" && (
              <Link
                href="/entry"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 transition-colors shadow-xs"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span className="hidden xs:inline sm:inline">New Entry</span>
              </Link>
            )}

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg p-2 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] transition-colors"
              aria-label="Toggle Light/Dark Theme"
              title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              {theme === "dark" ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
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
