"use client";

import { useEffect, useState } from "react";
import { BrandWordmark } from "./BrandWordmark";

const SESSION_KEY = "giwa-launchpad:booted";

export function BootPreloader() {
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (sessionStorage.getItem(SESSION_KEY)) return;

    setVisible(true);
    const leaveAt = window.setTimeout(() => setLeaving(true), 1600);
    const hideAt = window.setTimeout(() => {
      setVisible(false);
      sessionStorage.setItem(SESSION_KEY, "1");
    }, 2200);

    return () => {
      window.clearTimeout(leaveAt);
      window.clearTimeout(hideAt);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      className={`boot-preloader ${leaving ? "is-leaving" : ""}`}
      role="status"
      aria-live="polite"
      aria-label="Loading Giwa Launchpad"
    >
      <div className="boot-preloader-glow" aria-hidden />
      <div className="boot-preloader-card">
        <div className="boot-logo-ring" aria-hidden />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="boot-logo"
          src="/giwalaunchpad-logo.png"
          alt=""
          width={128}
          height={128}
        />
        <BrandWordmark className="boot-brand" />
        <p className="boot-sub">Ammora · GIWA Sepolia</p>
        <div className="boot-bar" aria-hidden>
          <span />
        </div>
      </div>
    </div>
  );
}
