"use client";

import { useEffect, useState } from "react";
import { useAccount, usePublicClient, useWalletClient } from "wagmi";
import { GlassPanel, PageHeader } from "@/components/ui/GlassPanel";
import { APP_METADATA_URI } from "@/lib/addresses";
import { rememberAppTokens } from "@/lib/ammora/launches";
import { sendLaunch, loadConfig, launchContracts } from "@/lib/ammora/launch";
import type { Address } from "viem";
import {
  explorerAddress,
  explorerTx,
  formatEth,
  formatToken,
  shortAddress,
} from "@/lib/format";
import { GIWA_CHAIN_ID } from "@/lib/chain";

/** Default public Ammora config on GIWA Sepolia. */
const CONFIG_ID = 1n;

type ConfigView = {
  enabled: boolean;
  totalSupply: bigint;
  tokenDecimals: number;
  poolCreationFee: bigint;
};

export function LaunchForm() {
  const { address, isConnected, chainId } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const [name, setName] = useState("Giwa Launch Token");
  const [symbol, setSymbol] = useState("GLT");
  const [configView, setConfigView] = useState<ConfigView | null>(null);
  const [configLoading, setConfigLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    hash: string;
    token: string;
    curve: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!publicClient) {
      setConfigView(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setConfigLoading(true);
      setError(null);
      try {
        const selected = await loadConfig(publicClient, CONFIG_ID);
        if (cancelled) return;
        setConfigView({
          enabled: selected.enabled,
          totalSupply: selected.config.totalSupply,
          tokenDecimals: selected.config.tokenDecimals,
          poolCreationFee: selected.config.poolCreationFee,
        });
      } catch (e) {
        if (cancelled) return;
        setConfigView(null);
        setError(e instanceof Error ? e.message : "Couldn’t load config");
      } finally {
        if (!cancelled) setConfigLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [publicClient]);

  async function onLaunch() {
    if (!publicClient || !walletClient || !address) return;
    setBusy(true);
    setError(null);
    setStatus("Preparing launch…");
    setResult(null);
    try {
      const { hash, created } = await sendLaunch({
        publicClient,
        walletClient,
        account: address,
        name: name.trim(),
        symbol: symbol.trim(),
        metadataURI: APP_METADATA_URI,
        configId: CONFIG_ID,
      });
      rememberAppTokens([created.token as Address]);
      setResult({
        hash,
        token: created.token,
        curve: created.curve,
      });
      setStatus("Launch confirmed");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Launch failed");
      setStatus(null);
    } finally {
      setBusy(false);
    }
  }

  const ready =
    isConnected && chainId === GIWA_CHAIN_ID && !!walletClient && !!publicClient;
  const configOk = !!configView?.enabled;

  return (
    <div className="stack">
      <GlassPanel className="p-6">
        <PageHeader
          title="Launch"
          subtitle="Pick a name and symbol. Supply, decimals, and fees come from Ammora config #1."
        />
        <div className="grid-2">
          <div className="field">
            <label htmlFor="name">Name</label>
            <input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={32}
            />
          </div>
          <div className="field">
            <label htmlFor="symbol">Symbol</label>
            <input
              id="symbol"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              maxLength={10}
            />
          </div>
          <div className="field">
            <span className="field-label">Config</span>
            <div className="field-value">#{CONFIG_ID.toString()}</div>
          </div>
          <div className="field">
            <span className="field-label">Factory</span>
            <div className="field-value">
              <a
                href={explorerAddress(launchContracts.factory)}
                target="_blank"
                rel="noreferrer"
              >
                {shortAddress(launchContracts.factory)}
              </a>
            </div>
          </div>
        </div>

        <div className="config-snapshot">
          <p className="eyebrow">Locked in config #1</p>
          {configLoading && <p className="status">Loading config…</p>}
          {!configLoading && configView && (
            <div className="grid-3">
              <div className="field">
                <span className="field-label">Total supply</span>
                <div className="field-value">
                  {formatToken(configView.totalSupply, configView.tokenDecimals, 2)}
                </div>
              </div>
              <div className="field">
                <span className="field-label">Decimals</span>
                <div className="field-value">{configView.tokenDecimals}</div>
              </div>
              <div className="field">
                <span className="field-label">Creation fee</span>
                <div className="field-value">
                  {formatEth(configView.poolCreationFee)} ETH
                </div>
              </div>
            </div>
          )}
          {!configLoading && configView && !configView.enabled && (
            <p className="status error">Config #1 is disabled on-chain right now.</p>
          )}
        </div>

        <div className="flex flex-wrap gap-3 mt-5">
          <button
            className="btn btn-primary"
            type="button"
            disabled={!ready || busy || !name || !symbol || !configOk}
            onClick={onLaunch}
          >
            {busy ? "Launching…" : "Launch token"}
          </button>
        </div>
        {!ready && (
          <p className="status mt-4">Connect a wallet on GIWA Sepolia to launch.</p>
        )}
        {status && <p className="status ok mt-4">{status}</p>}
        {error && <p className="status error mt-4">{error}</p>}
        {result && (
          <div className="status ok mt-4 stack" style={{ gap: 8 }}>
            <a href={explorerTx(result.hash)} target="_blank" rel="noreferrer">
              Tx {shortAddress(result.hash)}
            </a>
            <a href={explorerAddress(result.token)} target="_blank" rel="noreferrer">
              Token {shortAddress(result.token)}
            </a>
            <a href={explorerAddress(result.curve)} target="_blank" rel="noreferrer">
              Curve {shortAddress(result.curve)}
            </a>
          </div>
        )}
      </GlassPanel>
    </div>
  );
}
