"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import React from "react";

interface ConfigurationShellProps {
  sectionTitle: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}

const navItems = [
  {
    href: "/configuration/business-units",
    label: "Business Units",
    icon: (
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 21h18" />
        <path d="M5 21V7l8-4v18" />
        <path d="M19 21V11l-6-4" />
        <path d="M9 9v.01" />
        <path d="M9 12v.01" />
        <path d="M9 15v.01" />
        <path d="M9 18v.01" />
      </svg>
    ),
  },
  {
    href: "/configuration",
    label: "System Codes",
    icon: (
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    ),
  },
  {
    href: "/configuration/api-integration",
    label: "API Integration",
    icon: (
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
      </svg>
    ),
  },
];

export default function ConfigurationShell({
  sectionTitle,
  action,
  children,
}: ConfigurationShellProps) {
  const pathname = usePathname();

  return (
    <div className="flex flex-col md:flex-row min-h-[calc(100vh-90px)] bg-[#f5f6f8]">
      <aside className="w-full md:w-60 shrink-0 bg-[#1b365d] text-white p-3">
        <nav className="flex md:flex-col gap-1.5 overflow-x-auto">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm transition-colors whitespace-nowrap ${
                  isActive
                    ? "bg-[#FFCC00] text-[#1c1917] font-semibold shadow-sm"
                    : "text-slate-200 hover:bg-white/10 font-medium"
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="flex-1 px-6 py-6 md:px-8">
        <div className="max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
            <h1 className="text-lg md:text-xl flex items-center flex-wrap gap-1.5">
              <span className="text-gray-500 font-semibold">Configuration · 設定</span>
              <span className="text-gray-400">›</span>
              <span className="text-[#8b1d72] font-bold">{sectionTitle}</span>
            </h1>
            {action && <div>{action}</div>}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
