"use client";

import { useState, useEffect, useCallback } from "react";
import NetworkGuard from "@/components/NetworkGuard";
import {
  getReadProvider,
  getFanStakingContract,
  getPredictionMarketContract,
} from "@/lib/web3";
import { isDeployed } from "@/config/contracts";
import { shortAddress } from "@/config/network";
import { formatToken } from "@/lib/web3";

const BLOCK_RANGE = 5000;

interface PredictorEntry {
  address:  string;
  total:    number;
  correct:  number;
  accuracy: number;
}

interface StakerEntry {
  address: string;
  staked:  bigint;
}

async function safeQuery<T>(fn: () => Promise<T[]>): Promise<T[]> {
  try { return await fn(); } catch { return []; }
}

export default function LeaderboardPage() {
  return (
    <NetworkGuard>
      <LeaderboardPanel />
    </NetworkGuard>
  );
}

function LeaderboardPanel() {
  const deployed = isDeployed();
  const [predictors, setPredictors] = useState<PredictorEntry[]>([]);
  const [stakers,    setStakers]    = useState<StakerEntry[]>([]);
  const [loading,    setLoading]    = useState(false);
  const [tab,        setTab]        = useState<"predictors" | "stakers">("predictors");

  const load = useCallback(async () => {
    if (!deployed) return;
    setLoading(true);
    try {
      const provider = getReadProvider();
      const current  = await provider.getBlockNumber();
      const from     = Math.max(0, current - BLOCK_RANGE);

      const pm      = getPredictionMarketContract();
      const staking = getFanStakingContract();

      // ── Predictor leaderboard ──────────────────────────────────────────────
      const [predEvts, settledEvts] = await Promise.all([
        safeQuery(() => pm.queryFilter(pm.filters.PredictionSubmitted(), from) as Promise<import("ethers").EventLog[]>),
        safeQuery(() => pm.queryFilter(pm.filters.MarketSettled(),       from) as Promise<import("ethers").EventLog[]>),
      ]);

      // Map marketId → winningPlayerId
      const winners = new Map<number, bigint>();
      for (const e of settledEvts) {
        winners.set(Number(e.args[0]), e.args[1] as bigint);
      }

      // Map user → { total, correct }
      const predMap = new Map<string, { total: number; correct: number }>();
      for (const e of predEvts) {
        const user     = String(e.args[1]).toLowerCase();
        const marketId = Number(e.args[0]);
        const playerId = e.args[2] as bigint;
        const entry    = predMap.get(user) ?? { total: 0, correct: 0 };
        entry.total++;
        const winning = winners.get(marketId);
        if (winning !== undefined && winning === playerId) entry.correct++;
        predMap.set(user, entry);
      }

      const predictorList: PredictorEntry[] = Array.from(predMap.entries())
        .map(([address, { total, correct }]) => ({
          address,
          total,
          correct,
          accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
        }))
        .sort((a, b) => b.correct - a.correct || b.accuracy - a.accuracy);

      setPredictors(predictorList);

      // ── Staking leaderboard ───────────────────────────────────────────────
      const stakedEvts = await safeQuery(
        () => staking.queryFilter(staking.filters.Staked(), from) as Promise<import("ethers").EventLog[]>
      );

      // Collect unique addresses
      const stakerAddresses = [...new Set(stakedEvts.map((e) => String(e.args[0]).toLowerCase()))];

      // Read live staked balances
      const stakedBalances = await Promise.all(
        stakerAddresses.map((addr) => staking.stakedBalance(addr).catch(() => 0n))
      );

      const stakerList: StakerEntry[] = stakerAddresses
        .map((address, i) => ({ address, staked: stakedBalances[i] as bigint }))
        .filter((s) => s.staked > 0n)
        .sort((a, b) => (a.staked > b.staked ? -1 : 1));

      setStakers(stakerList);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [deployed]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-black text-white">Leaderboard</h1>
        <p className="text-slate-400 mt-1 text-sm">
          Top predictors and stakers from the last {BLOCK_RANGE.toLocaleString()} blocks.
        </p>
      </div>

      {!deployed && (
        <div className="card border-yellow-700 bg-yellow-950/30 text-yellow-300 text-sm">
          Contracts not deployed yet.
        </div>
      )}

      {/* Tab switcher */}
      <div className="flex gap-2">
        <button
          onClick={() => setTab("predictors")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            tab === "predictors"
              ? "bg-blue-600 text-white"
              : "bg-slate-800 text-slate-400 hover:text-white"
          }`}
        >
          Predictors
        </button>
        <button
          onClick={() => setTab("stakers")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            tab === "stakers"
              ? "bg-blue-600 text-white"
              : "bg-slate-800 text-slate-400 hover:text-white"
          }`}
        >
          Stakers
        </button>
        <button
          onClick={load}
          disabled={loading}
          className="ml-auto text-xs text-slate-500 hover:text-white transition-colors disabled:opacity-50"
        >
          {loading ? <span className="spinner" /> : "↻ Refresh"}
        </button>
      </div>

      {/* Predictors tab */}
      {tab === "predictors" && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-white">Top Predictors</h2>
            <span className="text-xs text-slate-500">{predictors.length} participants</span>
          </div>

          {loading && predictors.length === 0 && (
            <div className="flex items-center gap-2 text-slate-500 text-sm py-8 justify-center">
              <span className="spinner" /> Loading…
            </div>
          )}

          {!loading && predictors.length === 0 && (
            <p className="text-slate-500 text-sm text-center py-8">
              No prediction activity found in recent blocks.
            </p>
          )}

          {predictors.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-700">
                    <th className="pb-2 pr-4">#</th>
                    <th className="pb-2 pr-4">Address</th>
                    <th className="pb-2 pr-4 text-center">Predictions</th>
                    <th className="pb-2 pr-4 text-center">Correct</th>
                    <th className="pb-2 text-center">Accuracy</th>
                  </tr>
                </thead>
                <tbody>
                  {predictors.map((p, i) => (
                    <tr key={p.address} className="border-b border-slate-800 hover:bg-slate-800/50 transition-colors">
                      <td className="py-3 pr-4 text-slate-500 font-mono">
                        {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`}
                      </td>
                      <td className="py-3 pr-4 font-mono text-white">{shortAddress(p.address)}</td>
                      <td className="py-3 pr-4 text-center text-slate-300">{p.total}</td>
                      <td className="py-3 pr-4 text-center">
                        <span className={p.correct > 0 ? "text-green-400 font-semibold" : "text-slate-500"}>
                          {p.correct}
                        </span>
                      </td>
                      <td className="py-3 text-center">
                        <AccuracyBadge pct={p.accuracy} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Stakers tab */}
      {tab === "stakers" && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-white">Top Stakers</h2>
            <span className="text-xs text-slate-500">{stakers.length} active stakers</span>
          </div>

          {loading && stakers.length === 0 && (
            <div className="flex items-center gap-2 text-slate-500 text-sm py-8 justify-center">
              <span className="spinner" /> Loading…
            </div>
          )}

          {!loading && stakers.length === 0 && (
            <p className="text-slate-500 text-sm text-center py-8">
              No staking activity found in recent blocks.
            </p>
          )}

          {stakers.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-700">
                    <th className="pb-2 pr-4">#</th>
                    <th className="pb-2 pr-4">Address</th>
                    <th className="pb-2 text-right">Staked (BABAR)</th>
                  </tr>
                </thead>
                <tbody>
                  {stakers.map((s, i) => (
                    <tr key={s.address} className="border-b border-slate-800 hover:bg-slate-800/50 transition-colors">
                      <td className="py-3 pr-4 text-slate-500 font-mono">
                        {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`}
                      </td>
                      <td className="py-3 pr-4 font-mono text-white">{shortAddress(s.address)}</td>
                      <td className="py-3 text-right font-semibold text-green-400">
                        {formatToken(s.staked)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AccuracyBadge({ pct }: { pct: number }) {
  const color = pct >= 70 ? "text-green-400" : pct >= 40 ? "text-yellow-400" : "text-slate-500";
  return <span className={`font-semibold ${color}`}>{pct}%</span>;
}
