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
import { EXPLORER_URL } from "@/config/network";

// ── Change this to the real WireFluid faucet URL once confirmed ───────────────
const WIRE_FAUCET_URL = "https://faucet.wirefluid.com";

function fmtCooldown(secs: bigint): string {
  if (secs === 0n) return "Ready to claim";
  const h = secs / 3600n;
  const m = (secs % 3600n) / 60n;
  const s = secs % 60n;
  if (h > 0n) return `${h}h ${m}m remaining`;
  if (m > 0n) return `${m}m ${s}s remaining`;
  return `${s}s remaining`;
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

  const [wireBalance,  setWireBalance]  = useState<bigint>(0n);
  const [fanBalance,   setFanBalance]   = useState<bigint>(0n);
  const [usdtBalance,  setUsdtBalance]  = useState<bigint>(0n);
  const [fanCooldown,  setFanCooldown]  = useState<bigint>(0n);
  const [usdtCooldown, setUsdtCooldown] = useState<bigint>(0n);
  const [fanReserve,   setFanReserve]   = useState<bigint>(0n);
  const [loading,      setLoading]      = useState(false);
  const [copied,       setCopied]       = useState(false);

  const [fanTx,  setFanTx]  = useState<TxState>(IDLE);
  const [usdtTx, setUsdtTx] = useState<TxState>(IDLE);

  const loadInfo = useCallback(async () => {
    if (!address) return;
    setLoading(true);
    try {
      const provider = getReadProvider();
      const [wireBal] = await Promise.all([provider.getBalance(address)]);
      setWireBalance(wireBal as bigint);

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

  const copyAddress = () => {
    if (!address) return;
    navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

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
          Get testnet tokens to use on FanForge. Claim WIRE from the official faucet, BABAR and dUSDT directly here.
        </p>
      </div>

      {/* Wallet address box — always visible, big and clear */}
      <div className="card space-y-3">
        <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Your Wallet Address</p>
        {address ? (
          <div className="flex items-center gap-3">
            <code className="flex-1 bg-slate-800 rounded-xl px-4 py-3 text-sm text-white font-mono break-all border border-slate-700">
              {address}
            </code>
            <button
              onClick={copyAddress}
              className={`shrink-0 px-4 py-3 rounded-xl text-sm font-semibold transition-all border ${
                copied
                  ? "bg-green-900/40 border-green-700 text-green-400"
                  : "bg-slate-800 border-slate-700 text-slate-400 hover:text-white hover:border-slate-500"
              }`}
            >
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
        ) : (
          <div className="bg-slate-800 rounded-xl px-4 py-3 text-slate-500 text-sm">
            Connect your wallet to see your address
          </div>
        )}
        {/* Live balances */}
        {address && (
          <div className="grid grid-cols-3 gap-3 pt-1">
            {[
              { label: "WIRE",  val: `${formatToken(wireBalance)} WIRE`,  color: "text-blue-400"   },
              { label: "BABAR", val: `${formatToken(fanBalance)} BABAR`,   color: "text-green-400"  },
              { label: "dUSDT", val: `${formatToken(usdtBalance, 6)} dUSDT`, color: "text-yellow-400" },
            ].map(({ label, val, color }) => (
              <div key={label} className="bg-slate-800 rounded-xl px-3 py-2 text-center">
                <p className="text-xs text-slate-500">{label}</p>
                <p className={`font-bold text-sm mt-0.5 ${color}`}>
                  {loading ? "…" : val}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Faucet cards */}
      <div className="grid md:grid-cols-3 gap-6">

        {/* ── WIRE — Official Faucet ── */}
        <div className="card space-y-4 border-blue-800/50">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-bold text-white">WIRE Faucet</h2>
              <p className="text-xs text-slate-500 mt-0.5">Official WireFluid faucet</p>
            </div>
            <span className="badge badge-blue shrink-0">0.5 WIRE / day</span>
          </div>

          <p className="text-sm text-slate-400">
            WIRE is the native gas token. Claim from the official WireFluid faucet — copy your wallet address above and paste it there.
          </p>

          <div className="bg-slate-800 rounded-xl px-3 py-2 text-xs text-slate-400 space-y-1">
            <p className="font-semibold text-slate-300">How to claim:</p>
            <ol className="list-decimal list-inside space-y-1">
              <li>Copy your wallet address above</li>
              <li>Click the button below to open the faucet</li>
              <li>Paste your address and submit</li>
              <li>WIRE arrives in your wallet within seconds</li>
            </ol>
          </div>

          <a
            href={WIRE_FAUCET_URL}
            target="_blank"
            rel="noreferrer"
            className="btn-primary w-full text-center block py-2.5"
          >
            Open Official WIRE Faucet ↗
          </a>

          <a
            href={`${EXPLORER_URL}/address/${address ?? ""}`}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-slate-500 hover:text-slate-300 transition-colors text-center block"
          >
            View wallet on explorer ↗
          </a>
        </div>

        {/* ── BABAR Fan Token ── */}
        <div className="card space-y-4 border-green-800/50">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-bold text-white">Fan Token Faucet</h2>
              <p className="text-xs text-slate-500 mt-0.5">On-chain · 24h cooldown</p>
            </div>
            <span className="badge badge-green shrink-0">1,000 BABAR / day</span>
          </div>

          <p className="text-sm text-slate-400">
            BABAR fan tokens for staking, predictions, and swaps. Claim once every 24 hours directly to your wallet.
          </p>

          <div className="bg-slate-800 rounded-xl px-3 py-2 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Reserve: <span className="text-white font-semibold">{loading ? "…" : `${formatToken(fanReserve)} BABAR`}</span>
            </span>
            <span className={fanCooldown === 0n ? "text-green-400 font-semibold" : "text-yellow-400"}>
              {loading ? "…" : fmtCooldown(fanCooldown)}
            </span>
          </div>

          {!address ? (
            <div className="bg-slate-800 rounded-xl px-4 py-3 text-center text-slate-500 text-sm">
              Connect wallet to claim
            </div>
          ) : !p2 ? (
            <div className="bg-yellow-950/30 border border-yellow-800 rounded-xl px-4 py-3 text-yellow-300 text-xs">
              Contract not deployed yet.
            </div>
          ) : (
            <button
              onClick={handleFanClaim}
              disabled={fanTx.status === "pending" || fanCooldown > 0n}
              className={`w-full py-2.5 rounded-xl font-bold text-sm transition-all ${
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

        {/* ── dUSDT ── */}
        <div className="card space-y-4 border-yellow-800/50">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-bold text-white">dUSDT Faucet</h2>
              <p className="text-xs text-slate-500 mt-0.5">On-chain · 24h cooldown</p>
            </div>
            <span className="badge badge-yellow shrink-0">1,000 dUSDT / day</span>
          </div>

          <p className="text-sm text-slate-400">
            Demo stablecoin for testing swaps. Mintable on-chain — claim once every 24 hours.
          </p>

          <div className="bg-slate-800 rounded-xl px-3 py-2 flex items-center justify-between text-xs">
            <span className="text-slate-500">Unlimited mint supply</span>
            <span className={usdtCooldown === 0n ? "text-green-400 font-semibold" : "text-yellow-400"}>
              {loading ? "…" : fmtCooldown(usdtCooldown)}
            </span>
          </div>

          {!address ? (
            <div className="bg-slate-800 rounded-xl px-4 py-3 text-center text-slate-500 text-sm">
              Connect wallet to claim
            </div>
          ) : !p2 ? (
            <div className="bg-yellow-950/30 border border-yellow-800 rounded-xl px-4 py-3 text-yellow-300 text-xs">
              Contract not deployed yet.
            </div>
          ) : (
            <button
              onClick={handleUsdtClaim}
              disabled={usdtTx.status === "pending" || usdtCooldown > 0n}
              className={`w-full py-2.5 rounded-xl font-bold text-sm transition-all ${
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

      {/* Bottom tip */}
      <div className="card bg-slate-800/50 text-sm text-slate-400 flex items-start gap-3">
        <span className="text-blue-400 text-lg shrink-0">i</span>
        <p>
          Need more tokens? Use the <a href="/swap" className="text-blue-400 underline">Swap page</a> to exchange between WIRE, BABAR, and dUSDT.
          After claiming WIRE from the official faucet, you can swap it for BABAR tokens instantly.
        </p>
      </div>
    </div>
  );
}
