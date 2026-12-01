import Link from "next/link";
import { BrandWordmark } from "@/components/shell/BrandWordmark";

const tiles = [
  {
    href: "/launch",
    title: "Launch",
    body: "Create a token + bonding curve with an Ammora config.",
    meta: "New token",
    icon: "L",
    tone: "wide",
  },
  {
    href: "/swap",
    title: "Swap",
    body: "Quote and swap on Ammora pools. Approvals included.",
    meta: "Trade",
    icon: "S",
    tone: "tall",
  },
  {
    href: "/markets",
    title: "Markets",
    body: "Browse every recent Ammora launch on GIWA — not just yours.",
    meta: "Browse",
    icon: "M",
    tone: "mid",
  },
  {
    href: "/fees",
    title: "Fees",
    body: "Claim creator / partner fees from the FeeVault.",
    meta: "Claim",
    icon: "F",
    tone: "sm",
  },
  {
    href: "/gm",
    title: "GM / GN",
    body: "Drop a quick on-chain hello. Small fee, real tx.",
    meta: "Say hi",
    icon: "G",
    tone: "sm",
  },
  {
    href: "/wallet",
    title: "Wallet",
    body: "Look up any GIWA address — balance, tokens, and recent txs.",
    meta: "Stats",
    icon: "W",
    tone: "sm",
  },
  {
    href: "/portfolio",
    title: "Portfolio",
    body: "Your launches, partner spots, and claimable WETH.",
    meta: "Yours",
    icon: "P",
    tone: "sm",
  },
];

export default function HomePage() {
  return (
    <div className="stack">
      <section className="hero-stage">
        <div className="glass glass-shine hero-copy">
          <div>
            <div className="hero-kicker">
              <span className="live-dot" />
              Ammora · GIWA Sepolia
            </div>
            <div className="hero-brand-row">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/giwalaunchpad-logo.png"
                alt="GIWA Launchpad logo"
                width={112}
                height={112}
                className="hero-logo"
              />
              <BrandWordmark as="h1" className="hero-title" />
            </div>
            <p className="hero-lead">
              Launch, swap, claim fees, and say GM on Ammora · GIWA testnet.
            </p>
          </div>
          <div className="hero-actions">
            <Link href="/launch" className="btn btn-primary">
              Launch a token
            </Link>
            <Link href="/gm" className="btn btn-ghost">
              Say GM
            </Link>
          </div>
        </div>

        <div className="glass hero-visual">
          <div className="liquid-ring" aria-hidden />
          <div className="liquid-orb" aria-hidden />
          <div className="orb-caption">
            <div>
              <strong>GIWA Sepolia</strong>
              <span>Chain 91342</span>
            </div>
            <div style={{ textAlign: "right" }}>
              <strong>0.3.9</strong>
              <span>Ammora SDK</span>
            </div>
          </div>
        </div>
      </section>

      <section className="bento">
        {tiles.map((tile) => (
          <Link
            key={tile.href}
            href={tile.href}
            className={`glass bento-tile ${tile.tone}`}
          >
            <div className="tile-top">
              <div className="tile-icon">{tile.icon}</div>
              <span className="tile-meta">{tile.meta}</span>
            </div>
            <div>
              <h2 className="tile-title">{tile.title}</h2>
              <p className="tile-body">{tile.body}</p>
            </div>
            {tile.href === "/launch" && (
              <div className="curve-mini" aria-hidden>
                <svg viewBox="0 0 320 72" preserveAspectRatio="none">
                  <path
                    d="M0 58 C40 58 48 20 90 24 C130 28 140 52 180 46 C230 38 250 12 320 18"
                    fill="none"
                    stroke="rgba(15,92,69,0.7)"
                    strokeWidth="3"
                  />
                  <path
                    d="M0 58 C40 58 48 20 90 24 C130 28 140 52 180 46 C230 38 250 12 320 18 V72 H0 Z"
                    fill="rgba(26,143,108,0.14)"
                  />
                </svg>
              </div>
            )}
          </Link>
        ))}
      </section>
    </div>
  );
}
