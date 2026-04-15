"use client";

import { useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";
import NetworkGuard from "@/components/NetworkGuard";
import TxStatus, { TxState, IDLE } from "@/components/TxStatus";
import { useWallet } from "@/lib/WalletContext";
import {
  getWriteProvider,
  getFanTokenContract,
  getFanStakingContract,
  formatToken,
  parseToken,
  parseTxError,
} from "@/lib/web3";
import { CONTRACT_ADDRESSES, isDeployed } from "@/config/contracts";
import { ExplorerTxLink } from "@/components/ExplorerLink";

interface StakingInfo {
  tokenBalance:  bigint;
  tokenSymbol:   string;
  stakedBalance: bigint;
  totalStaked:   bigint;
  earned:        bigint;
  allowance:     bigint;
  rewardRate:    bigint;
  periodFinish:  bigint;
}

export default function StakingPage() {
  return (
    <NetworkGuard>
      <StakingPanel />
    </NetworkGuard>
  );
}

function StakingPanel() {
  const { address } = useWallet();

  const [info,     setInfo]     = useState<StakingInfo | null>(null);
  const [loading,  setLoading]  = useState(false);
  const [stakeAmt, setStakeAmt] = useState("");
  const [unstakeAmt, setUnstakeAmt] = useState("");

  const [approveTx, setApproveTx] = useState<TxState>(IDLE);
  const [stakeTx,   setStakeTx]   = useState<TxState>(IDLE);
  const [unstakeTx, setUnstakeTx] = useState<TxState>(IDLE);
  const [claimTx,   setClaimTx]   = useState<TxState>(IDLE);

  const deployed = isDeployed();

  const loadInfo = useCallback(async () => {
    if (!address || !deployed) return;
    setLoading(true);
    try {
      const token   = getFanTokenContract(CONTRACT_ADDRESSES.fanToken);
      const staking = getFanStakingContract();

      const [bal, symbol, staked, total, earn, allow, rate, finish] = await Promise.all([
        token.balanceOf(address),
        token.symbol(),
        staking.stakedBalance(address),
        staking.totalStaked(),
        staking.earned(address),
        token.allowance(address, CONTRACT_ADDRESSES.fanStaking),
        staking.rewardRate(),
        staking.periodFinish(),
      ]);

      setInfo({
        tokenBalance:  bal,
        tokenSymbol:   symbol as string,
        stakedBalance: staked,
        totalStaked:   total,
        earned:        earn,
        allowance:     allow,
        rewardRate:    rate,
        periodFinish:  finish,
      });
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [address, deployed]);

  useEffect(() => { loadInfo(); }, [loadInfo]);

  const needsApproval = (amount: string): boolean => {
    if (!info || !amount) return false;
    try {
      return info.allowance < parseToken(amount);
    } catch { return false; }
  };

  const handleApprove = async () => {
    setApproveTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const token    = getFanTokenContract(CONTRACT_ADDRESSES.fanToken, signer);
      const tx = await token.approve(
        CONTRACT_ADDRESSES.fanStaking,
        ethers.MaxUint256,
        { gasLimit: 100_000 }
      );
      await tx.wait();
      setApproveTx({ status: "success", hash: tx.hash, message: "Approval confirmed." });
      await loadInfo();
    } catch (err) {
      setApproveTx({ status: "error", message: parseTxError(err) });
    }
  };

  const handleStake = async () => {
    if (!stakeAmt || Number(stakeAmt) <= 0) return;
    setStakeTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const staking  = getFanStakingContract(signer);
      const tx = await staking.stake(parseToken(stakeAmt), { gasLimit: 200_000 });
      await tx.wait();
      setStakeTx({ status: "success", hash: tx.hash, message: `Staked ${stakeAmt} tokens.` });
      setStakeAmt("");
      await loadInfo();
    } catch (err) {
      setStakeTx({ status: "error", message: parseTxError(err) });
    }
  };

  const handleUnstake = async () => {
    if (!unstakeAmt || Number(unstakeAmt) <= 0) return;
    setUnstakeTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const staking  = getFanStakingContract(signer);
      const tx = await staking.unstake(parseToken(unstakeAmt), { gasLimit: 200_000 });
      await tx.wait();
      setUnstakeTx({ status: "success", hash: tx.hash, message: `Unstaked ${unstakeAmt} tokens.` });
      setUnstakeAmt("");
      await loadInfo();
    } catch (err) {
      setUnstakeTx({ status: "error", message: parseTxError(err) });
    }
  };

  const handleClaim = async () => {
    setClaimTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const staking  = getFanStakingContract(signer);
      const tx = await staking.claimReward({ gasLimit: 150_000 });
      await tx.wait();
      setClaimTx({ status: "success", hash: tx.hash, message: "Rewards claimed!" });
      await loadInfo();
    } catch (err) {
      setClaimTx({ status: "error", message: parseTxError(err) });
    }
  };

  const sym = info?.tokenSymbol ?? "TOKEN";
  const rewardActive = info && info.periodFinish > BigInt(Math.floor(Date.now() / 1000));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-black text-white">Stake & Earn</h1>
        <p className="text-slate-400 mt-1 text-sm">
          Stake your fan tokens for the PSL season and earn proportional rewards.
        </p>
      </div>

      {!deployed && (
        <div className="card border-yellow-700 bg-yellow-950/30 text-yellow-300 text-sm">
          Contracts not deployed yet. Deploy first.
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Wallet Balance",    value: info ? `${formatToken(info.tokenBalance)} ${sym}` : "—" },
          { label: "Your Staked",       value: info ? `${formatToken(info.stakedBalance)} ${sym}` : "—" },
          { label: "Total Staked",      value: info ? `${formatToken(info.totalStaked)} ${sym}` : "—" },
          { label: "Pending Rewards",   value: info ? `${formatToken(info.earned)} ${sym}` : "—", highlight: true },
        ].map(({ label, value, highlight }) => (
          <div key={label} className="card">
            <p className="text-xs text-slate-500 uppercase tracking-wider">{label}</p>
            <p className={`font-bold text-lg mt-1 ${highlight ? "text-green-400" : "text-white"}`}>
              {loading ? <span className="text-slate-600">Loading…</span> : value}
            </p>
          </div>
        ))}
      </div>

      {/* Reward status */}
      {info && (
        <div className="card flex items-center gap-3">
          <span className={`w-2 h-2 rounded-full ${rewardActive ? "bg-green-400" : "bg-slate-600"}`} />
          <span className="text-sm text-slate-300">
            {rewardActive
              ? `Reward pool active — ends ${new Date(Number(info.periodFinish) * 1000).toLocaleDateString()}`
              : "Reward period not active. Admin must fund the pool."}
          </span>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        {/* Stake */}
        <div className="card space-y-4">
          <h2 className="font-bold text-white">Stake Tokens</h2>
          <div className="space-y-2">
            <label className="text-sm text-slate-400">Amount to stake</label>
            <div className="flex gap-2">
              <input
                className="input"
                type="number"
                placeholder="Enter any amount"
                min="0"
                value={stakeAmt}
                onChange={(e) => setStakeAmt(e.target.value)}
              />
              {info && (
                <button
                  className="btn-secondary whitespace-nowrap text-xs"
                  onClick={() => setStakeAmt(formatToken(info.tokenBalance, 18, 0).replace(/,/g, ""))}
                >
                  Max
                </button>
              )}
            </div>
            {info && (
              <div className="flex gap-2 flex-wrap">
                {["100", "500", "1000", "10000", "100000"].map((preset) => (
                  <button
                    key={preset}
                    className="text-xs px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded border border-slate-700 transition-colors"
                    onClick={() => setStakeAmt(preset)}
                  >
                    {Number(preset).toLocaleString()}
                  </button>
                ))}
              </div>
            )}
          </div>

          {needsApproval(stakeAmt) ? (
            <>
              <button onClick={handleApprove} disabled={!deployed} className="btn-secondary w-full">
                {approveTx.status === "pending" ? <><span className="spinner" /> Approving…</> : "Approve Tokens First"}
              </button>
              <TxStatus tx={approveTx} />
            </>
          ) : (
            <>
              <button
                onClick={handleStake}
                disabled={!deployed || !stakeAmt || stakeTx.status === "pending"}
                className="btn-primary w-full"
              >
                {stakeTx.status === "pending" ? <><span className="spinner" /> Staking…</> : "Stake"}
              </button>
              <TxStatus tx={stakeTx} />
            </>
          )}
        </div>

        {/* Unstake */}
        <div className="card space-y-4">
          <h2 className="font-bold text-white">Unstake Tokens</h2>
          <div className="space-y-2">
            <label className="text-sm text-slate-400">Amount to unstake</label>
            <div className="flex gap-2">
              <input
                className="input"
                type="number"
                placeholder="Enter any amount"
                min="0"
                value={unstakeAmt}
                onChange={(e) => setUnstakeAmt(e.target.value)}
              />
              {info && (
                <button
                  className="btn-secondary whitespace-nowrap text-xs"
                  onClick={() => setUnstakeAmt(formatToken(info.stakedBalance, 18, 0).replace(/,/g, ""))}
                >
                  Max
                </button>
              )}
            </div>
            {info && (
              <div className="flex gap-2 flex-wrap">
                {["25%", "50%", "75%"].map((pct) => {
                  const val = Math.floor(Number(formatToken(info.stakedBalance, 18, 0).replace(/,/g, "")) * parseInt(pct) / 100);
                  return val > 0 ? (
                    <button
                      key={pct}
                      className="text-xs px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded border border-slate-700 transition-colors"
                      onClick={() => setUnstakeAmt(String(val))}
                    >
                      {pct}
                    </button>
                  ) : null;
                })}
              </div>
            )}
          </div>
          <button
            onClick={handleUnstake}
            disabled={!deployed || !unstakeAmt || unstakeTx.status === "pending"}
            className="btn-secondary w-full"
          >
            {unstakeTx.status === "pending" ? <><span className="spinner" /> Unstaking…</> : "Unstake"}
          </button>
          <TxStatus tx={unstakeTx} />
        </div>
      </div>

      {/* Claim rewards */}
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-white">Claim Rewards</h2>
          {info && (
            <span className="text-green-400 font-bold">
              {formatToken(info.earned)} {sym} available
            </span>
          )}
        </div>
        <button
          onClick={handleClaim}
          disabled={!deployed || !info || info.earned === 0n || claimTx.status === "pending"}
          className="btn-primary"
        >
          {claimTx.status === "pending" ? <><span className="spinner" /> Claiming…</> : "Claim All Rewards"}
        </button>
        <TxStatus tx={claimTx} />
      </div>
    </div>
  );
}
