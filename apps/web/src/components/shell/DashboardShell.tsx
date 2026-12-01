"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { BootPreloader } from "./BootPreloader";
import { BrandWordmark } from "./BrandWordmark";

const WalletButton = dynamic(
  () =>
    import("./WalletButton").then((mod) => ({ default: mod.WalletButton })),
  {
    ssr: false,
    loading: () => <button className="btn btn-primary">Connect wallet</button>,
  },
);

const nav = [
  { href: "/", label: "Overview", index: "01" },
  { href: "/launch", label: "Launch", index: "02" },
  { href: "/markets", label: "Markets", index: "03" },
  { href: "/swap", label: "Swap", index: "04" },
  { href: "/wallet", label: "Wallet", index: "05" },
  { href: "/fees", label: "Fees", index: "06" },
  { href: "/gm", label: "GM / GN", index: "07" },
  { href: "/portfolio", label: "Portfolio", index: "08" },
];

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="app-shell">
      <BootPreloader />
      <div className="ambient" aria-hidden />
      <div className="ambient-noise" aria-hidden />

      <div className="sidebar-shell">
        <aside className="sidebar glass">
          <div className="brand-block">
            <Link href="/" className="brand-mark">
              <span className="brand-glyph" aria-hidden>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/giwalaunchpad-logo.png"
                  alt=""
                  width={112}
                  height={112}
                />
              </span>
              <BrandWordmark className="brand" />
            </Link>
            <p className="brand-sub">
              Built on Ammora · GIWA Sepolia
            </p>
          </div>

          <nav className="nav-list">
            {nav.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`nav-link ${active ? "active" : ""}`}
                >
                  <span>{item.label}</span>
                  <span className="nav-index">{item.index}</span>
                </Link>
              );
            })}
          </nav>

          <div className="sidebar-foot">
            <div className="sidebar-chip">
              <span>Network</span>
              <strong>GIWA 91342</strong>
            </div>
            <div className="sidebar-chip">
              <span>Status</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <span className="live-dot" />
                Live
              </span>
            </div>
            <div style={{ display: "flex", gap: 14, paddingTop: 4 }}>
              <a
                href="https://ammora.org/"
                target="_blank"
                rel="noreferrer"
                className="quiet-link"
              >
                ammora.org
              </a>
              <a
                href="https://docs.ammora.org/"
                target="_blank"
                rel="noreferrer"
                className="quiet-link"
              >
                docs
              </a>
            </div>
          </div>
        </aside>

        {/* Outer perimeter only: traveling dashed segments + color pass */}
        <svg className="sidebar-frame" aria-hidden>
          <defs>
            <linearGradient id="sidebarRimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0f5c45">
                <animate
                  attributeName="stop-color"
                  values="#0f5c45;#34d399;#e2c89a;#f0a35e;#0f5c45"
                  dur="4s"
                  repeatCount="indefinite"
                />
              </stop>
              <stop offset="35%" stopColor="#34d399">
                <animate
                  attributeName="stop-color"
                  values="#34d399;#e2c89a;#f0a35e;#1a8f6c;#34d399"
                  dur="4s"
                  repeatCount="indefinite"
                />
              </stop>
              <stop offset="65%" stopColor="#e2c89a">
                <animate
                  attributeName="stop-color"
                  values="#e2c89a;#f0a35e;#1a8f6c;#34d399;#e2c89a"
                  dur="4s"
                  repeatCount="indefinite"
                />
              </stop>
              <stop offset="100%" stopColor="#f0a35e">
                <animate
                  attributeName="stop-color"
                  values="#f0a35e;#1a8f6c;#34d399;#e2c89a;#f0a35e"
                  dur="4s"
                  repeatCount="indefinite"
                />
              </stop>
            </linearGradient>
            <filter
              id="sidebarRimGlow"
              x="-50%"
              y="-50%"
              width="200%"
              height="200%"
            >
              <feGaussianBlur stdDeviation="2" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect
            className="sidebar-frame-base"
            x="1.5"
            y="1.5"
            width="99%"
            height="99%"
            rx="26"
            ry="26"
            pathLength="100"
          />
          <rect
            className="sidebar-frame-glow"
            x="1.5"
            y="1.5"
            width="99%"
            height="99%"
            rx="26"
            ry="26"
            pathLength="100"
            stroke="url(#sidebarRimGrad)"
            filter="url(#sidebarRimGlow)"
          />
          <rect
            className="sidebar-frame-run"
            x="1.5"
            y="1.5"
            width="99%"
            height="99%"
            rx="26"
            ry="26"
            pathLength="100"
            stroke="url(#sidebarRimGrad)"
          />
        </svg>
      </div>

      <div className="main-column">
        <header className="topbar glass">
          <div>
            <p className="eyebrow">GIWA Sepolia · SDK 0.3.9</p>
            <p className="topbar-title">Giwa Launchpad</p>
          </div>
          <WalletButton />
        </header>
        <main className="content">{children}</main>
        <footer className="site-footer glass">
          <div className="site-footer-copy">
            <span className="site-footer-mark">Giwa Launchpad</span>
            <span className="site-footer-sep" aria-hidden>
              ·
            </span>
            <span>GIWA Sepolia</span>
          </div>
          <a
            className="site-footer-by"
            href="https://x.com/emir_ethh"
            target="_blank"
            rel="noreferrer"
          >
            <span>Made by</span>
            <span className="site-footer-handle">
              <svg className="wallet-x-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.74l7.73-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117z"
                />
              </svg>
              emir_ethh
            </span>
          </a>
        </footer>
      </div>

      <nav className="mobile-nav glass">
        {nav
          .filter((item) =>
            ["/", "/launch", "/markets", "/swap", "/wallet"].includes(item.href),
          )
          .map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`mobile-link ${active ? "active" : ""}`}
              >
                {item.label}
              </Link>
            );
          })}
      </nav>
    </div>
  );
}
