"use client";

import { useState, useEffect, useCallback } from "react";
import NetworkGuard from "@/components/NetworkGuard";
import TxStatus, { TxState, IDLE } from "@/components/TxStatus";
import { useWallet } from "@/lib/WalletContext";
import {
  getWriteProvider,
  getReadProvider,
  getFanTokenContract,
  getMockUsdtContract,
  getFanTokenFaucetContract,
  formatToken,
  parseTxError,
} from "@/lib/web3";
import { CONTRACT_ADDRESSES, isDeployed, isPhase2Deployed } from "@/config/contracts";

function fmtCooldown(secs: bigint): string {
  if (secs === 0n) return "Ready to claim";
  const h = secs / 3600n;
  const m = (secs % 3600n) / 60n;
  const s = secs % 60n;
  if (h > 0n) return `${h}h ${m}m remaining`;
  if (m > 0n) return `${m}m ${s}s remaining`;
  return `${s}s remaining`;
}

type WireStatus = "idle" | "pending" | "success" | "error" | "rate_limited";

interface WireResponse {
  message?: string;
  error?:   string;
  reset?:   string; // e.g. "15/04/2026, 23:04:43"
  [key: string]: unknown;
}

export default function FaucetPage() {
  return (
    <NetworkGuard>
      <FaucetPanel />
    </NetworkGuard>
  );
}

function FaucetPanel() {
  const { address } = useWallet();
  const p2   = isPhase2Deployed();
  const core = isDeployed();

  // WIRE faucet state
  const [wireAddress,  setWireAddress]  = useState("");
  const [wireStatus,   setWireStatus]   = useState<WireStatus>("idle");
  const [wireMessage,  setWireMessage]  = useState("");
  const [wireReset,    setWireReset]    = useState<string | null>(null);

  // On-chain faucet state
  const [fanCooldown,  setFanCooldown]  = useState<bigint>(0n);
  const [usdtCooldown, setUsdtCooldown] = useState<bigint>(0n);
  const [fanReserve,   setFanReserve]   = useState<bigint>(0n);
  const [wireBalance,  setWireBalance]  = useState<bigint>(0n);
  const [fanBalance,   setFanBalance]   = useState<bigint>(0n);
  const [usdtBalance,  setUsdtBalance]  = useState<bigint>(0n);
  const [loading,      setLoading]      = useState(false);

  const [fanTx,  setFanTx]  = useState<TxState>(IDLE);
  const [usdtTx, setUsdtTx] = useState<TxState>(IDLE);

  // Pre-fill wire address input when wallet connects
  useEffect(() => {
    if (address && !wireAddress) setWireAddress(address);
  }, [address]);

  const loadInfo = useCallback(async () => {
    if (!address) return;
    setLoading(true);
    try {
      const provider = getReadProvider();
      setWireBalance(await provider.getBalance(address) as bigint);

      if (p2) {
        const fanContract  = getFanTokenContract(CONTRACT_ADDRESSES.fanToken);
        const usdtContract = getMockUsdtContract();
        const fanFaucet    = getFanTokenFaucetContract();

        const [fanBal, usdtBal, fanCd, usdtCd, fanRes] = await Promise.all([
          fanContract.balanceOf(address),
          usdtContract.balanceOf(address),
          fanFaucet.cooldownRemaining(address),
          usdtContract.cooldownRemaining(address),
          fanFaucet.reserveBalance(),
        ]);

        setFanBalance(fanBal as bigint);
        setUsdtBalance(usdtBal as bigint);
        setFanCooldown(fanCd as bigint);
        setUsdtCooldown(usdtCd as bigint);
        setFanReserve(fanRes as bigint);
      }
    } catch { /* ignore */ } finally { setLoading(false); }
  }, [address, p2]);

  useEffect(() => { loadInfo(); }, [loadInfo]);

  // ── WIRE: call our server proxy → official faucet ──────────────────────────
  const handleWireRequest = async () => {
    const addr = wireAddress.trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) {
      setWireStatus("error");
      setWireMessage("Please enter a valid wallet address (0x…).");
      return;
    }

    setWireStatus("pending");
    setWireMessage("");
    setWireReset(null);

    try {
      const res  = await fetch("/api/wire-faucet", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ address: addr }),
      });
      const data = await res.json() as WireResponse;
      const raw  = JSON.stringify(data).toLowerCase();

      if (res.status === 429 || /rate.limit|already.claimed|too.many/i.test(raw)) {
        setWireStatus("rate_limited");
        setWireMessage(data.message ?? data.error ?? "Rate limit exceeded.");
        setWireReset(data.reset ?? null);
      } else if (res.ok) {
        setWireStatus("success");
        setWireMessage(data.message ?? "10 WIRE has been sent to your wallet!");
        setWireReset(null);
        await loadInfo();
      } else {
        setWireStatus("error");
        setWireMessage(data.message ?? data.error ?? "Request failed. Try again shortly.");
        setWireReset(data.reset ?? null);
      }
    } catch {
      setWireStatus("error");
      setWireMessage("Could not reach the faucet. Check your connection and try again.");
    }
  };

  // ── FAN token faucet ───────────────────────────────────────────────────────
  const handleFanClaim = async () => {
    setFanTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const faucet   = getFanTokenFaucetContract(signer);
      const tx = await faucet.claim({ gasLimit: 120_000 });
      await tx.wait();
      setFanTx({ status: "success", hash: tx.hash, message: "Claimed 1,000 BABAR!" });
      await loadInfo();
    } catch (err) {
      setFanTx({ status: "error", message: parseTxError(err) });
    }
  };

  // ── dUSDT faucet ───────────────────────────────────────────────────────────
  const handleUsdtClaim = async () => {
    setUsdtTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const usdt     = getMockUsdtContract(signer);
      const tx = await usdt.faucet({ gasLimit: 80_000 });
      await tx.wait();
      setUsdtTx({ status: "success", hash: tx.hash, message: "Claimed 1,000 dUSDT!" });
      await loadInfo();
    } catch (err) {
      setUsdtTx({ status: "error", message: parseTxError(err) });
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-black text-white">Token Faucet</h1>
        <p className="text-slate-400 mt-1 text-sm">
          Get testnet tokens. Enter your wallet address below and claim WIRE, BABAR, and dUSDT — all without leaving this page.
        </p>
      </div>

      {/* Balance strip — shown when connected */}
      {address && (
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "WIRE",  val: `${formatToken(wireBalance)} WIRE`,     color: "text-blue-400"   },
            { label: "BABAR", val: `${formatToken(fanBalance)} BABAR`,     color: "text-green-400"  },
            { label: "dUSDT", val: `${formatToken(usdtBalance, 6)} dUSDT`, color: "text-yellow-400" },
          ].map(({ label, val, color }) => (
            <div key={label} className="card text-center py-3">
              <p className="text-xs text-slate-500">{label}</p>
              <p className={`font-bold text-sm mt-0.5 ${color}`}>{loading ? "…" : val}</p>
            </div>
          ))}
        </div>
      )}

      {/* ── WIRE faucet ─────────────────────────────────────────────────────── */}
      <div className="card space-y-4 border-blue-800/50">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-bold text-white text-lg">WIRE Faucet</h2>
            <p className="text-xs text-slate-500 mt-0.5">Native gas token · Powered by official WireFluid faucet</p>
          </div>
          <span className="badge badge-blue shrink-0">10 WIRE / 12h</span>
        </div>

        <p className="text-sm text-slate-400">
          Enter your wallet address below. We send your request directly to the official WireFluid faucet — you never leave this page.
        </p>

        {/* Official faucet info */}
        <div className="bg-slate-800/60 border border-slate-700 rounded-xl px-4 py-3 text-xs text-slate-400 space-y-1">
          <p className="font-semibold text-slate-300 mb-1">Official faucet rules</p>
          <p>• <span className="text-white">10 WIRE</span> test tokens per request</p>
          <p>• <span className="text-white">1 request per 12 hours</span> per address</p>
          <p>• Only valid EVM addresses accepted</p>
        </div>

        {/* Address input */}
        <div className="space-y-2">
          <label className="text-xs text-slate-500 uppercase tracking-wider">Wallet Address</label>
          <div className="flex gap-2">
            <input
              className="input flex-1 font-mono text-sm"
              placeholder="0x..."
              value={wireAddress}
              onChange={(e) => { setWireAddress(e.target.value); setWireStatus("idle"); }}
            />
            {address && wireAddress !== address && (
              <button
                onClick={() => setWireAddress(address)}
                className="btn-secondary text-xs px-3 whitespace-nowrap"
              >
                Use Mine
              </button>
            )}
          </div>
        </div>

        {/* Status feedback */}
        {wireStatus === "success" && (
          <div className="flex items-start gap-3 bg-green-950/40 border border-green-800 rounded-xl px-4 py-3">
            <span className="text-green-400 text-lg shrink-0">✓</span>
            <p className="text-green-300 text-sm">{wireMessage}</p>
          </div>
        )}
        {wireStatus === "rate_limited" && (
          <div className="bg-yellow-950/40 border border-yellow-800 rounded-xl px-4 py-3 space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-yellow-400">⏳</span>
              <p className="text-yellow-300 text-sm font-semibold">{wireMessage}</p>
            </div>
            {wireReset && (
              <p className="text-yellow-400/70 text-xs pl-6">
                Reset: <span className="text-yellow-300 font-mono">{wireReset}</span>
              </p>
            )}
          </div>
        )}
        {wireStatus === "error" && (
          <div className="flex items-start gap-3 bg-red-950/40 border border-red-800 rounded-xl px-4 py-3">
            <span className="text-red-400 text-lg shrink-0">✗</span>
            <p className="text-red-300 text-sm">{wireMessage}</p>
          </div>
        )}

        <button
          onClick={handleWireRequest}
          disabled={wireStatus === "pending" || wireStatus === "rate_limited"}
          className="btn-primary w-full py-3 text-base font-bold"
        >
          {wireStatus === "pending"      ? <><span className="spinner" /> Requesting…</>                              : null}
          {wireStatus === "rate_limited" ? `Rate Limited — Resets ${wireReset ?? "in 12h"}`                         : null}
          {wireStatus === "success"      ? "Request Again"                                                           : null}
          {(wireStatus === "idle" || wireStatus === "error") ? "Request 10 WIRE" : null}
        </button>
      </div>

      {/* ── On-chain faucets ─────────────────────────────────────────────────── */}
      <div className="grid md:grid-cols-2 gap-6">

        {/* BABAR */}
        <div className="card space-y-4 border-green-800/50">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-bold text-white text-lg">Fan Token Faucet</h2>
              <p className="text-xs text-slate-500 mt-0.5">On-chain · 24h cooldown</p>
            </div>
            <span className="badge badge-green shrink-0">1,000 BABAR / day</span>
          </div>

          <p className="text-sm text-slate-400">
            BABAR fan tokens for staking, predictions, and swaps. Sent directly to your connected wallet.
          </p>

          <div className="bg-slate-800 rounded-xl px-4 py-3 space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Reserve</span>
              <span className="text-white font-semibold">{loading ? "…" : `${formatToken(fanReserve)} BABAR`}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Your wallet</span>
              <span className="text-white font-mono text-xs">{address ? `${address.slice(0,8)}…${address.slice(-6)}` : "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Status</span>
              <span className={fanCooldown === 0n ? "text-green-400 font-semibold" : "text-yellow-400"}>
                {loading ? "…" : fmtCooldown(fanCooldown)}
              </span>
            </div>
          </div>

          {!address ? (
            <div className="bg-slate-800 rounded-xl px-4 py-3 text-center text-slate-500 text-sm">Connect wallet to claim</div>
          ) : !p2 ? (
            <div className="bg-yellow-950/30 border border-yellow-800 rounded-xl px-4 py-3 text-yellow-300 text-xs">Contract not deployed yet.</div>
          ) : (
            <button
              onClick={handleFanClaim}
              disabled={fanTx.status === "pending" || fanCooldown > 0n}
              className={`w-full py-3 rounded-xl font-bold text-sm transition-all ${
                fanCooldown > 0n
                  ? "bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700"
                  : "btn-primary"
              }`}
            >
              {fanTx.status === "pending"
                ? <><span className="spinner" /> Claiming…</>
                : fanCooldown > 0n
                ? fmtCooldown(fanCooldown)
                : "Claim 1,000 BABAR"}
            </button>
          )}
          <TxStatus tx={fanTx} />
        </div>

        {/* dUSDT */}
        <div className="card space-y-4 border-yellow-800/50">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-bold text-white text-lg">dUSDT Faucet</h2>
              <p className="text-xs text-slate-500 mt-0.5">On-chain · 24h cooldown</p>
            </div>
            <span className="badge badge-yellow shrink-0">1,000 dUSDT / day</span>
          </div>

          <p className="text-sm text-slate-400">
            Demo stablecoin for swap testing. Minted directly to your connected wallet.
          </p>

          <div className="bg-slate-800 rounded-xl px-4 py-3 space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Supply</span>
              <span className="text-white font-semibold">Unlimited mint</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Your wallet</span>
              <span className="text-white font-mono text-xs">{address ? `${address.slice(0,8)}…${address.slice(-6)}` : "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Status</span>
              <span className={usdtCooldown === 0n ? "text-green-400 font-semibold" : "text-yellow-400"}>
                {loading ? "…" : fmtCooldown(usdtCooldown)}
              </span>
            </div>
          </div>

          {!address ? (
            <div className="bg-slate-800 rounded-xl px-4 py-3 text-center text-slate-500 text-sm">Connect wallet to claim</div>
          ) : !p2 ? (
            <div className="bg-yellow-950/30 border border-yellow-800 rounded-xl px-4 py-3 text-yellow-300 text-xs">Contract not deployed yet.</div>
          ) : (
            <button
              onClick={handleUsdtClaim}
              disabled={usdtTx.status === "pending" || usdtCooldown > 0n}
              className={`w-full py-3 rounded-xl font-bold text-sm transition-all ${
                usdtCooldown > 0n
                  ? "bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700"
                  : "btn-primary"
              }`}
            >
              {usdtTx.status === "pending"
                ? <><span className="spinner" /> Claiming…</>
                : usdtCooldown > 0n
                ? fmtCooldown(usdtCooldown)
                : "Claim 1,000 dUSDT"}
            </button>
          )}
          <TxStatus tx={usdtTx} />
        </div>
      </div>

      {/* Tip */}
      <div className="card bg-slate-800/50 text-sm text-slate-400 flex items-start gap-3">
        <span className="text-blue-400 shrink-0">💡</span>
        <p>
          After claiming WIRE, go to the <a href="/swap" className="text-blue-400 underline">Swap page</a> to exchange it for BABAR fan tokens instantly.
        </p>
      </div>
    </div>
  );
}
