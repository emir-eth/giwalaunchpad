"use client";

import { useEffect, useState } from "react";
import { BrandWordmark } from "./BrandWordmark";

const SESSION_KEY = "giwa-launchpad:booted-v2";

export function BootPreloader() {
  const [phase, setPhase] = useState<"off" | "in" | "hold" | "out">("off");

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (sessionStorage.getItem(SESSION_KEY)) return;

    setPhase("in");
    const hold = window.setTimeout(() => setPhase("hold"), 400);
    const out = window.setTimeout(() => setPhase("out"), 2600);
    const done = window.setTimeout(() => {
      setPhase("off");
      sessionStorage.setItem(SESSION_KEY, "1");
    }, 3400);

    return () => {
      window.clearTimeout(hold);
      window.clearTimeout(out);
      window.clearTimeout(done);
    };
  }, []);

  if (phase === "off") return null;

  return (
    <div
      className={`boot-screen boot-phase-${phase}`}
      role="status"
      aria-live="polite"
      aria-label="Loading Giwa Launchpad"
    >
      <div className="boot-bg" aria-hidden>
        <span className="boot-bg-orb boot-bg-orb-a" />
        <span className="boot-bg-orb boot-bg-orb-b" />
        <span className="boot-bg-orb boot-bg-orb-c" />
        <span className="boot-bg-grid" />
      </div>

      <div className="boot-stage">
        <div className="boot-orbit boot-orbit-outer" aria-hidden />
        <div className="boot-orbit boot-orbit-mid" aria-hidden />
        <div className="boot-orbit boot-orbit-inner" aria-hidden />

        <div className="boot-mark">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="boot-mark-logo"
            src="/giwalaunchpad-logo.png"
            alt="Giwa Launchpad"
            width={168}
            height={168}
          />
          <span className="boot-mark-shine" aria-hidden />
        </div>

        <BrandWordmark as="h1" className="boot-title" />
        <p className="boot-kicker">Launch · Swap · Trade on GIWA</p>

        <div className="boot-progress" aria-hidden>
          <span className="boot-progress-fill" />
        </div>
      </div>
    </div>
  );
}
