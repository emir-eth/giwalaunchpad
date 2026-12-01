"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  useAccount,
  useConnect,
  useDisconnect,
  useSwitchChain,
} from "wagmi";
import { GIWA_CHAIN_ID } from "@/lib/chain";
import { shortAddress } from "@/lib/format";

export function WalletButton() {
  const { address, isConnected, chainId } = useAccount();
  const { connectAsync, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connector = useMemo(() => {
    return (
      connectors.find((c) => /metamask/i.test(c.id) || /metamask/i.test(c.name)) ??
      connectors.find((c) => c.id === "injected" || /injected/i.test(c.name)) ??
      connectors[0]
    );
  }, [connectors]);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function confirmConnect() {
    setError(null);
    if (!connector) {
      setError("No wallet connector found. Install MetaMask and refresh.");
      return;
    }
    if (typeof window !== "undefined" && !window.ethereum) {
      setError("MetaMask not detected. Install the extension, then refresh.");
      return;
    }
    try {
      await connectAsync({ connector });
      setOpen(false);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Connection failed. Try again in MetaMask.",
      );
    }
  }

  if (!mounted) {
    return <button className="btn btn-primary">Connect wallet</button>;
  }

  const modal =
    open &&
    createPortal(
      <div
        className="wallet-modal-backdrop"
        role="presentation"
        onClick={() => setOpen(false)}
      >
        <div
          className="wallet-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wallet-warning-title"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            className="wallet-modal-close"
            type="button"
            aria-label="Close"
            onClick={() => setOpen(false)}
          >
            ×
          </button>

          <div className="wallet-modal-badge">Warning</div>
          <h2 id="wallet-warning-title" className="wallet-modal-title">
            Read this first
          </h2>
          <p className="wallet-modal-lead">
            Giwa Launchpad runs on <strong>GIWA Sepolia</strong> testnet and was
            built with the Ammora SDK. No affiliation with AmmoraHQ — this is an
            independent build. Connect with <strong>MetaMask</strong>, use a
            burn wallet, and keep real funds out.
          </p>

              <div className="wallet-modal-grid">
            <div className="wallet-modal-item">
              <span className="wallet-item-label">Wallet</span>
              <strong>MetaMask</strong>
            </div>
            <div className="wallet-modal-item">
              <span className="wallet-item-label">Funds</span>
              <strong>No real money</strong>
            </div>
            <div className="wallet-modal-item">
              <span className="wallet-item-label">Network</span>
              <strong>GIWA · 91342</strong>
            </div>
            <a
              className="wallet-modal-item wallet-builder-card"
              href="https://x.com/emir_ethh"
              target="_blank"
              rel="noreferrer"
            >
              <span className="wallet-item-label">Built by</span>
              <span className="wallet-builder-link">
                <svg
                  className="wallet-x-icon"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="currentColor"
                    d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.74l7.73-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117z"
                  />
                </svg>
                <span className="wallet-builder-name">emir_ethh</span>
              </span>
            </a>
          </div>

          {error && <p className="wallet-modal-error">{error}</p>}

          <div className="wallet-modal-actions">
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
            <button
              className="btn btn-primary"
              type="button"
              disabled={isPending || !connector}
              onClick={confirmConnect}
            >
              {isPending ? "Connecting…" : "Connect MetaMask"}
            </button>
          </div>
        </div>
      </div>,
      document.body,
    );

  if (!isConnected) {
    return (
      <>
        <button
          className="btn btn-primary"
          type="button"
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
        >
          Connect wallet
        </button>
        {modal}
      </>
    );
  }

  if (chainId !== GIWA_CHAIN_ID) {
    return (
      <button
        className="btn btn-accent"
        disabled={isSwitching}
        onClick={() => switchChain({ chainId: GIWA_CHAIN_ID })}
      >
        Switch to GIWA
      </button>
    );
  }

  return (
    <button className="btn btn-ghost" onClick={() => disconnect()}>
      {shortAddress(address)}
    </button>
  );
}

declare global {
  interface Window {
    ethereum?: unknown;
  }
}
