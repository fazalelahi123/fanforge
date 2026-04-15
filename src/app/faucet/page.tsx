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
  getWireFaucetContract,
  getFanTokenFaucetContract,
  formatToken,
  parseTxError,
} from "@/lib/web3";
import { CONTRACT_ADDRESSES, isDeployed, isPhase2Deployed } from "@/config/contracts";
import { ethers } from "ethers";

interface CooldownState {
  wire: bigint;
  fan:  bigint;
  usdt: bigint;
}

interface BalanceState {
  wire: bigint;
  fan:  bigint;
  usdt: bigint;
}

function fmtCooldown(secs: bigint): string {
  if (secs === 0n) return "Ready";
  const h = secs / 3600n;
  const m = (secs % 3600n) / 60n;
  return h > 0n ? `${h}h ${m}m` : `${m}m`;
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
  const p2 = isPhase2Deployed();
  const core = isDeployed();

  const [cooldown,  setCooldown]  = useState<CooldownState>({ wire: 0n, fan: 0n, usdt: 0n });
  const [balances,  setBalances]  = useState<BalanceState>({ wire: 0n, fan: 0n, usdt: 0n });
  const [reserves,  setReserves]  = useState({ wireFaucet: 0n, fanFaucet: 0n });
  const [loading,   setLoading]   = useState(false);

  const [wireTx,  setWireTx]  = useState<TxState>(IDLE);
  const [fanTx,   setFanTx]   = useState<TxState>(IDLE);
  const [usdtTx,  setUsdtTx]  = useState<TxState>(IDLE);

  const loadInfo = useCallback(async () => {
    if (!address || !p2) return;
    setLoading(true);
    try {
      const provider      = getReadProvider();
      const wireFaucet    = getWireFaucetContract();
      const fanFaucet     = getFanTokenFaucetContract();
      const usdtContract  = getMockUsdtContract();
      const fanContract   = getFanTokenContract(CONTRACT_ADDRESSES.fanToken);

      const [
        wireBal, wireCd, wireFaucetBal,
        fanBal,  fanCd,  fanFaucetBal,
        usdtBal, usdtCd,
      ] = await Promise.all([
        provider.getBalance(address),
        wireFaucet.cooldownRemaining(address),
        wireFaucet.balance(),
        fanContract.balanceOf(address),
        fanFaucet.cooldownRemaining(address),
        fanFaucet.reserveBalance(),
        usdtContract.balanceOf(address),
        usdtContract.cooldownRemaining(address),
      ]);

      setCooldown({ wire: wireCd as bigint, fan: fanCd as bigint, usdt: usdtCd as bigint });
      setBalances({ wire: wireBal as bigint, fan: fanBal as bigint, usdt: usdtBal as bigint });
      setReserves({ wireFaucet: wireFaucetBal as bigint, fanFaucet: fanFaucetBal as bigint });
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [address, p2]);

  useEffect(() => { loadInfo(); }, [loadInfo]);

  const handleWireClaim = async () => {
    setWireTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const faucet   = getWireFaucetContract(signer);
      const tx = await faucet.claim({ gasLimit: 80_000 });
      await tx.wait();
      setWireTx({ status: "success", hash: tx.hash, message: "Claimed 0.5 WIRE!" });
      await loadInfo();
    } catch (err) {
      setWireTx({ status: "error", message: parseTxError(err) });
    }
  };

  const handleFanClaim = async () => {
    setFanTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const faucet   = getFanTokenFaucetContract(signer);
      const tx = await faucet.claim({ gasLimit: 120_000 });
      await tx.wait();
      setFanTx({ status: "success", hash: tx.hash, message: "Claimed 1,000 fan tokens!" });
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
      <div>
        <h1 className="text-2xl font-black text-white">Token Faucet</h1>
        <p className="text-slate-400 mt-1 text-sm">
          Claim testnet tokens once every 24 hours. Use them to stake, predict, and swap on FanForge.
        </p>
      </div>

      {!core && (
        <div className="card border-yellow-700 bg-yellow-950/30 text-yellow-300 text-sm">
          Core contracts not deployed yet.
        </div>
      )}

      {core && !p2 && (
        <div className="card border-yellow-700 bg-yellow-950/30 text-yellow-300 text-sm">
          Phase 2 contracts (faucets) not deployed yet. Run <code className="bg-slate-800 px-1 rounded">npm run deploy:new</code> in the contracts directory.
        </div>
      )}

      {/* Your balances */}
      {address && (
        <div className="grid grid-cols-3 gap-4">
          <div className="card">
            <p className="text-xs text-slate-500 uppercase tracking-wider">WIRE Balance</p>
            <p className="font-bold text-lg text-white mt-1">
              {loading ? <span className="text-slate-600">…</span> : `${formatToken(balances.wire)} WIRE`}
            </p>
          </div>
          <div className="card">
            <p className="text-xs text-slate-500 uppercase tracking-wider">Fan Token Balance</p>
            <p className="font-bold text-lg text-white mt-1">
              {loading ? <span className="text-slate-600">…</span> : `${formatToken(balances.fan)} BABAR`}
            </p>
          </div>
          <div className="card">
            <p className="text-xs text-slate-500 uppercase tracking-wider">dUSDT Balance</p>
            <p className="font-bold text-lg text-white mt-1">
              {loading ? <span className="text-slate-600">…</span> : `${formatToken(balances.usdt, 6)} dUSDT`}
            </p>
          </div>
        </div>
      )}

      {/* Faucet cards */}
      <div className="grid md:grid-cols-3 gap-6">
        {/* WIRE faucet */}
        <FaucetCard
          title="WIRE Faucet"
          description="0.5 WIRE per claim — native gas token for WireFluid Network"
          amount="0.5 WIRE"
          badge="badge-blue"
          cooldownSecs={cooldown.wire}
          reserveLabel={`Reserve: ${formatToken(reserves.wireFaucet)} WIRE`}
          onClaim={handleWireClaim}
          tx={wireTx}
          disabled={!p2 || !address}
          loading={loading}
        />

        {/* Fan Token faucet */}
        <FaucetCard
          title="Fan Token Faucet"
          description="1,000 BABAR tokens per claim — use for staking, predictions, and swaps"
          amount="1,000 BABAR"
          badge="badge-green"
          cooldownSecs={cooldown.fan}
          reserveLabel={`Reserve: ${formatToken(reserves.fanFaucet)} BABAR`}
          onClaim={handleFanClaim}
          tx={fanTx}
          disabled={!p2 || !address}
          loading={loading}
        />

        {/* dUSDT faucet */}
        <FaucetCard
          title="dUSDT Faucet"
          description="1,000 demo USDT per claim — swap for fan tokens on the DEX"
          amount="1,000 dUSDT"
          badge="badge-yellow"
          cooldownSecs={cooldown.usdt}
          reserveLabel="Unlimited mint"
          onClaim={handleUsdtClaim}
          tx={usdtTx}
          disabled={!p2 || !address}
          loading={loading}
        />
      </div>

      {!address && (
        <div className="card text-center py-8 text-slate-500">
          Connect your wallet to claim tokens.
        </div>
      )}
    </div>
  );
}

function FaucetCard({
  title, description, amount, badge, cooldownSecs, reserveLabel,
  onClaim, tx, disabled, loading,
}: {
  title: string;
  description: string;
  amount: string;
  badge: string;
  cooldownSecs: bigint;
  reserveLabel: string;
  onClaim: () => void;
  tx: TxState;
  disabled: boolean;
  loading: boolean;
}) {
  const ready     = cooldownSecs === 0n;
  const isPending = tx.status === "pending";

  return (
    <div className="card space-y-4">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-bold text-white">{title}</h2>
        <span className={badge}>{amount}</span>
      </div>

      <p className="text-sm text-slate-400">{description}</p>

      <div className="bg-slate-800 rounded-lg px-3 py-2 text-xs flex items-center justify-between">
        <span className="text-slate-500">{reserveLabel}</span>
        <span className={`font-semibold ${ready ? "text-green-400" : "text-yellow-400"}`}>
          {loading ? "…" : ready ? "Ready" : `Next: ${fmtCooldown(cooldownSecs)}`}
        </span>
      </div>

      <button
        onClick={onClaim}
        disabled={disabled || isPending || !ready}
        className="btn-primary w-full"
      >
        {isPending
          ? <><span className="spinner" /> Claiming…</>
          : ready
          ? `Claim ${amount}`
          : `Wait ${fmtCooldown(cooldownSecs)}`
        }
      </button>

      <TxStatus tx={tx} />
    </div>
  );
}
