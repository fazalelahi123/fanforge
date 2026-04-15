"use client";

import { useEffect, useState, useCallback } from "react";
import {
  getReadProvider,
  getFanStakingContract,
  getPredictionMarketContract,
  getPerformanceRewardsContract,
  formatToken,
} from "@/lib/web3";
import { CONTRACT_ADDRESSES, isDeployed } from "@/config/contracts";
import { shortAddress, explorerTxLink } from "@/config/network";
import { getPlayerName } from "@/config/players";

interface TxItem {
  key: string;
  badge: string;
  badgeClass: string;
  description: string;
  txHash: string;
  blockNumber: number;
}

const REFRESH_MS   = 30_000;
const BLOCK_RANGE  = 1000;

async function safeQuery<T>(fn: () => Promise<T[]>): Promise<T[]> {
  try { return await fn(); } catch { return []; }
}

export default function LiveTransactions() {
  const [items,     setItems]     = useState<TxItem[]>([]);
  const [loading,   setLoading]   = useState(false);
  const [lastBlock, setLastBlock] = useState<number>(0);

  const refresh = useCallback(async () => {
    if (!isDeployed()) return;
    setLoading(true);
    try {
      const provider = getReadProvider();
      const current  = await provider.getBlockNumber();
      const from     = Math.max(0, current - BLOCK_RANGE);

      const staking = getFanStakingContract();
      const pm      = getPredictionMarketContract();
      const pr      = getPerformanceRewardsContract();

      const [
        stakedEvts, unstakedEvts, rewardEvts, voteEvts,
        predEvts, marketCreatedEvts, settledEvts, predRewardEvts,
        milestoneEvts,
      ] = await Promise.all([
        safeQuery(() => staking.queryFilter(staking.filters.Staked(),              from) as Promise<import("ethers").EventLog[]>),
        safeQuery(() => staking.queryFilter(staking.filters.Unstaked(),            from) as Promise<import("ethers").EventLog[]>),
        safeQuery(() => staking.queryFilter(staking.filters.RewardClaimed(),       from) as Promise<import("ethers").EventLog[]>),
        safeQuery(() => staking.queryFilter(staking.filters.VoteCast(),            from) as Promise<import("ethers").EventLog[]>),
        safeQuery(() => pm.queryFilter(pm.filters.PredictionSubmitted(),           from) as Promise<import("ethers").EventLog[]>),
        safeQuery(() => pm.queryFilter(pm.filters.MarketCreated(),                 from) as Promise<import("ethers").EventLog[]>),
        safeQuery(() => pm.queryFilter(pm.filters.MarketSettled(),                 from) as Promise<import("ethers").EventLog[]>),
        safeQuery(() => pm.queryFilter(pm.filters.RewardClaimed(),                 from) as Promise<import("ethers").EventLog[]>),
        safeQuery(() => pr.queryFilter(pr.filters.MilestoneSubmitted(),            from) as Promise<import("ethers").EventLog[]>),
      ]);

      const all: TxItem[] = [];

      // Staked
      for (const e of stakedEvts) {
        all.push({
          key:         `staked-${e.transactionHash}-${e.index}`,
          badge:       "Staked",
          badgeClass:  "badge-green",
          description: `${shortAddress(String(e.args[0]))} staked ${formatToken(e.args[1] as bigint)} tokens`,
          txHash:      e.transactionHash,
          blockNumber: e.blockNumber,
        });
      }

      // Unstaked
      for (const e of unstakedEvts) {
        all.push({
          key:         `unstaked-${e.transactionHash}-${e.index}`,
          badge:       "Unstaked",
          badgeClass:  "badge-red",
          description: `${shortAddress(String(e.args[0]))} unstaked ${formatToken(e.args[1] as bigint)} tokens`,
          txHash:      e.transactionHash,
          blockNumber: e.blockNumber,
        });
      }

      // Staking rewards claimed
      for (const e of rewardEvts) {
        all.push({
          key:         `reward-${e.transactionHash}-${e.index}`,
          badge:       "Reward",
          badgeClass:  "badge-yellow",
          description: `${shortAddress(String(e.args[0]))} claimed ${formatToken(e.args[1] as bigint)} staking rewards`,
          txHash:      e.transactionHash,
          blockNumber: e.blockNumber,
        });
      }

      // Votes cast
      for (const e of voteEvts) {
        all.push({
          key:         `vote-${e.transactionHash}-${e.index}`,
          badge:       "Vote",
          badgeClass:  "badge-blue",
          description: `${shortAddress(String(e.args[0]))} voted for ${getPlayerName(Number(e.args[1]))} (${formatToken(e.args[2] as bigint, 18, 0)} weight)`,
          txHash:      e.transactionHash,
          blockNumber: e.blockNumber,
        });
      }

      // Predictions submitted
      for (const e of predEvts) {
        all.push({
          key:         `pred-${e.transactionHash}-${e.index}`,
          badge:       "Predicted",
          badgeClass:  "badge-purple",
          description: `${shortAddress(String(e.args[1]))} predicted ${getPlayerName(Number(e.args[2]))} on Market #${e.args[0]}`,
          txHash:      e.transactionHash,
          blockNumber: e.blockNumber,
        });
      }

      // Markets created
      for (const e of marketCreatedEvts) {
        all.push({
          key:         `mktcreate-${e.transactionHash}-${e.index}`,
          badge:       "New Market",
          badgeClass:  "badge-orange",
          description: `Market #${e.args[0]} created: "${String(e.args[1]).slice(0, 50)}"`,
          txHash:      e.transactionHash,
          blockNumber: e.blockNumber,
        });
      }

      // Markets settled
      for (const e of settledEvts) {
        all.push({
          key:         `settled-${e.transactionHash}-${e.index}`,
          badge:       "Settled",
          badgeClass:  "badge-blue",
          description: `Market #${e.args[0]} settled — winner: ${getPlayerName(Number(e.args[1]))}`,
          txHash:      e.transactionHash,
          blockNumber: e.blockNumber,
        });
      }

      // Prediction rewards claimed
      for (const e of predRewardEvts) {
        all.push({
          key:         `predreward-${e.transactionHash}-${e.index}`,
          badge:       "Won",
          badgeClass:  "badge-green",
          description: `${shortAddress(String(e.args[1]))} claimed prediction reward on Market #${e.args[0]}`,
          txHash:      e.transactionHash,
          blockNumber: e.blockNumber,
        });
      }

      // Milestones submitted
      for (const e of milestoneEvts) {
        all.push({
          key:         `milestone-${e.transactionHash}-${e.index}`,
          badge:       "Milestone",
          badgeClass:  "badge-yellow",
          description: `Milestone #${e.args[0]} — ${getPlayerName(Number(e.args[1]))}: "${String(e.args[7]).slice(0, 40)}"`,
          txHash:      e.transactionHash,
          blockNumber: e.blockNumber,
        });
      }

      all.sort((a, b) => b.blockNumber - a.blockNumber);
      setItems(all.slice(0, 20));
      setLastBlock(current);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(id);
  }, [refresh]);

  if (!isDeployed()) return null;

  return (
    <div className="card space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="font-bold text-white text-lg">Live Transactions</h2>
          <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
        </div>
        <div className="flex items-center gap-3">
          {lastBlock > 0 && (
            <span className="text-xs text-slate-500">Block #{lastBlock.toLocaleString()}</span>
          )}
          <button
            onClick={refresh}
            disabled={loading}
            className="text-xs text-slate-500 hover:text-white transition-colors disabled:opacity-50"
          >
            {loading ? <span className="spinner" /> : "↻ Refresh"}
          </button>
        </div>
      </div>

      {loading && items.length === 0 && (
        <div className="flex items-center gap-2 text-slate-500 text-sm py-6 justify-center">
          <span className="spinner" /> Loading transactions…
        </div>
      )}

      {!loading && items.length === 0 && (
        <p className="text-slate-500 text-sm text-center py-6">
          No activity in the last {BLOCK_RANGE.toLocaleString()} blocks. Transactions will appear here once users interact.
        </p>
      )}

      <div className="space-y-2">
        {items.map((item) => (
          <div key={item.key} className="flex items-center gap-3 bg-slate-800 rounded-lg px-4 py-3 min-w-0">
            <span className={`${item.badgeClass} shrink-0`}>{item.badge}</span>
            <span className="text-sm text-slate-300 flex-1 min-w-0 truncate">{item.description}</span>
            <div className="flex items-center gap-3 shrink-0 text-xs">
              <span className="text-slate-600 hidden sm:block">#{item.blockNumber.toLocaleString()}</span>
              <a
                href={explorerTxLink(item.txHash)}
                target="_blank"
                rel="noreferrer"
                className="text-blue-400 hover:underline font-mono"
              >
                {item.txHash.slice(0, 8)}…↗
              </a>
            </div>
          </div>
        ))}
      </div>

      {items.length > 0 && (
        <p className="text-xs text-slate-600 text-center">
          Auto-refreshes every 30s · Showing last {items.length} of recent blocks
        </p>
      )}
    </div>
  );
}
