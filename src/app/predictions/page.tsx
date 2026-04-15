"use client";

import { useState, useEffect, useCallback } from "react";
import NetworkGuard from "@/components/NetworkGuard";
import TxStatus, { TxState, IDLE } from "@/components/TxStatus";
import { useWallet } from "@/lib/WalletContext";
import {
  getWriteProvider,
  getFanTokenContract,
  getPredictionMarketContract,
  formatToken,
  parseToken,
  parseTxError,
} from "@/lib/web3";
import { CONTRACT_ADDRESSES, isDeployed } from "@/config/contracts";
import { PSL_PLAYERS, getPlayerName } from "@/config/players";
import { ethers } from "ethers";

const PRED_TYPES = ["CENTURY (5x)", "HALF-CENTURY (2x)", "TOP SCORER (3x)"];
const STATUS_LABELS = ["Open", "Settled", "Cancelled"];
const STATUS_BADGES = ["badge-green", "badge-blue", "badge-red"];

interface Market {
  id:              number;
  description:     string;
  deadline:        bigint;
  predType:        number;
  status:          number;
  winningPlayerId: bigint;
  stakeAmount:     bigint;
  rewardPool:      bigint;
  totalStaked:     bigint;
  correctCount:    bigint;
}

interface UserPrediction {
  playerId: bigint;
  claimed:  boolean;
}

export default function PredictionsPage() {
  return (
    <NetworkGuard>
      <PredictionCenter />
    </NetworkGuard>
  );
}

function PredictionCenter() {
  const { address } = useWallet();
  const [markets,     setMarkets]     = useState<Market[]>([]);
  const [userPreds,   setUserPreds]   = useState<Record<number, UserPrediction>>({});
  const [loading,     setLoading]     = useState(false);
  const [selectedId,  setSelectedId]  = useState<number | null>(null);
  const [playerId,    setPlayerId]    = useState("1");
  const [submitTx,    setSubmitTx]    = useState<TxState>(IDLE);
  const [approveTx,   setApproveTx]   = useState<TxState>(IDLE);
  const [claimTxs,    setClaimTxs]    = useState<Record<number, TxState>>({});
  const [allowance,    setAllowance]    = useState<bigint>(0n);
  const [tokenBalance, setTokenBalance] = useState<bigint>(0n);

  const deployed = isDeployed();

  const loadMarkets = useCallback(async () => {
    if (!deployed) return;
    setLoading(true);
    try {
      const pm = getPredictionMarketContract();
      const count = Number(await pm.marketCount());
      const fetched: Market[] = [];

      for (let i = 0; i < count; i++) {
        const m = await pm.getMarket(i);
        fetched.push({
          id:              i,
          description:     m.description,
          deadline:        m.deadline,
          predType:        Number(m.predType),
          status:          Number(m.status),
          winningPlayerId: m.winningPlayerId,
          stakeAmount:     m.stakeAmount,
          rewardPool:      m.rewardPool,
          totalStaked:     m.totalStaked,
          correctCount:    m.correctCount,
        });
      }
      setMarkets(fetched);

      if (address) {
        const preds: Record<number, UserPrediction> = {};
        for (let i = 0; i < count; i++) {
          const hasPred = await pm.hasPredicted(i, address);
          if (hasPred) {
            const p = await pm.getUserPrediction(i, address);
            preds[i] = { playerId: p.playerId, claimed: p.claimed };
          }
        }
        setUserPreds(preds);

        const token   = getFanTokenContract(CONTRACT_ADDRESSES.fanToken);
        const [allow, bal] = await Promise.all([
          token.allowance(address, CONTRACT_ADDRESSES.predictionMarket),
          token.balanceOf(address),
        ]);
        setAllowance(allow as bigint);
        setTokenBalance(bal as bigint);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [deployed, address]);

  useEffect(() => { loadMarkets(); }, [loadMarkets]);

  const handleApprove = async () => {
    setApproveTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const token    = getFanTokenContract(CONTRACT_ADDRESSES.fanToken, signer);
      const tx = await token.approve(CONTRACT_ADDRESSES.predictionMarket, ethers.MaxUint256, { gasLimit: 100_000 });
      await tx.wait();
      setApproveTx({ status: "success", hash: tx.hash, message: "Approved." });
      await loadMarkets();
    } catch (err) {
      setApproveTx({ status: "error", message: parseTxError(err) });
    }
  };

  const handleSubmit = async (market: Market) => {
    setSubmitTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const pm       = getPredictionMarketContract(signer);
      const tx = await pm.submitPrediction(market.id, BigInt(playerId), { gasLimit: 200_000 });
      await tx.wait();
      setSubmitTx({ status: "success", hash: tx.hash, message: "Prediction submitted on-chain!" });
      setSelectedId(null);
      await loadMarkets();
    } catch (err) {
      setSubmitTx({ status: "error", message: parseTxError(err) });
    }
  };

  const handleClaim = async (marketId: number) => {
    setClaimTxs((prev) => ({ ...prev, [marketId]: { status: "pending" } }));
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const pm       = getPredictionMarketContract(signer);
      const tx = await pm.claimReward(marketId, { gasLimit: 150_000 });
      await tx.wait();
      setClaimTxs((prev) => ({
        ...prev,
        [marketId]: { status: "success", hash: tx.hash, message: "Reward claimed!" },
      }));
      await loadMarkets();
    } catch (err) {
      setClaimTxs((prev) => ({
        ...prev,
        [marketId]: { status: "error", message: parseTxError(err) },
      }));
    }
  };

  const needsApproval    = (stakeAmount: bigint) => allowance < stakeAmount;
  const insufficientBal  = (stakeAmount: bigint) => tokenBalance < stakeAmount;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-black text-white">Prediction Center</h1>
        <p className="text-slate-400 mt-1 text-sm">
          Submit on-chain predictions before match deadlines. Correct calls earn token rewards automatically.
        </p>
      </div>

      {!deployed && (
        <div className="card border-yellow-700 bg-yellow-950/30 text-yellow-300 text-sm">
          Contracts not deployed yet.
        </div>
      )}

      {loading && (
        <div className="text-slate-500 text-sm flex items-center gap-2">
          <span className="spinner" /> Loading markets…
        </div>
      )}

      {!loading && markets.length === 0 && deployed && (
        <div className="card text-center py-12 text-slate-500">
          No prediction markets yet. Admin creates markets from the Admin panel.
        </div>
      )}

      <div className="space-y-4">
        {markets.map((market) => {
          const deadlinePassed = market.deadline <= BigInt(Math.floor(Date.now() / 1000));
          const userPred       = userPreds[market.id];
          const canClaim       = userPred && !userPred.claimed &&
                                 market.status === 1 &&
                                 userPred.playerId === market.winningPlayerId;

          return (
            <div key={market.id} className="card space-y-4">
              {/* Market header */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-white">{market.description}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Market #{market.id} · {PRED_TYPES[market.predType]}
                  </p>
                </div>
                <span className={STATUS_BADGES[market.status]}>
                  {STATUS_LABELS[market.status]}
                </span>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div className="bg-slate-800 rounded-lg px-3 py-2">
                  <p className="text-xs text-slate-500">Stake</p>
                  <p className="font-semibold text-white">{formatToken(market.stakeAmount)} tokens</p>
                </div>
                <div className="bg-slate-800 rounded-lg px-3 py-2">
                  <p className="text-xs text-slate-500">Reward Pool</p>
                  <p className="font-semibold text-green-400">{formatToken(market.rewardPool)} tokens</p>
                </div>
                <div className="bg-slate-800 rounded-lg px-3 py-2">
                  <p className="text-xs text-slate-500">Deadline</p>
                  <p className="font-semibold text-white text-xs">
                    {deadlinePassed ? "Passed" : new Date(Number(market.deadline) * 1000).toLocaleString()}
                  </p>
                </div>
              </div>

              {/* Winner */}
              {market.status === 1 && (
                <div className="bg-blue-950/40 border border-blue-800 rounded-lg px-4 py-3 text-sm">
                  <span className="text-blue-300 font-semibold">
                    Result: {getPlayerName(Number(market.winningPlayerId))}
                  </span>
                  {market.correctCount > 0n && (
                    <span className="text-slate-400 ml-2">({String(market.correctCount)} correct predictions)</span>
                  )}
                </div>
              )}

              {/* User prediction */}
              {userPred && (
                <div className="bg-slate-800 rounded-lg px-4 py-3 text-sm flex items-center justify-between">
                  <span className="text-slate-400">
                    Your prediction: <span className="text-white font-semibold">
                      {getPlayerName(Number(userPred.playerId))}
                    </span>
                  </span>
                  {market.status === 1 && userPred.playerId === market.winningPlayerId && (
                    <span className="badge badge-green">Correct!</span>
                  )}
                  {market.status === 1 && userPred.playerId !== market.winningPlayerId && (
                    <span className="badge badge-red">Incorrect</span>
                  )}
                  {userPred.claimed && <span className="badge badge-gray">Claimed</span>}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap gap-2">
                {/* Submit prediction */}
                {market.status === 0 && !deadlinePassed && !userPred && (
                  <>
                    {selectedId === market.id ? (
                      <div className="w-full space-y-3">
                        <p className="text-xs text-slate-500">
                          Stake: <span className="text-white font-semibold">{formatToken(market.stakeAmount)} tokens</span>
                          <span className="ml-1 text-slate-600">(fixed by market rules — same for all participants)</span>
                        </p>
                      <div className="flex items-center gap-2 w-full flex-wrap">
                        <select
                          className="select flex-1"
                          value={playerId}
                          onChange={(e) => setPlayerId(e.target.value)}
                        >
                          {PSL_PLAYERS.map((p) => (
                            <option key={p.id} value={p.id}>{p.name} — {p.team}</option>
                          ))}
                        </select>
                        {insufficientBal(market.stakeAmount) ? (
                          <div className="text-xs text-red-400 bg-red-950/30 border border-red-800 rounded-lg px-3 py-2">
                            You need {formatToken(market.stakeAmount)} tokens to predict.{" "}
                            <a href="/staking" className="underline">Get tokens →</a>
                          </div>
                        ) : needsApproval(market.stakeAmount) ? (
                          <button onClick={handleApprove} className="btn-secondary">
                            {approveTx.status === "pending" ? <span className="spinner" /> : "Approve Tokens First"}
                          </button>
                        ) : (
                          <button
                            onClick={() => handleSubmit(market)}
                            disabled={submitTx.status === "pending"}
                            className="btn-primary"
                          >
                            {submitTx.status === "pending" ? <><span className="spinner" /> Submitting…</> : "Submit Prediction"}
                          </button>
                        )}
                        <button onClick={() => setSelectedId(null)} className="btn-secondary">Cancel</button>
                      </div>
                      </div>
                    ) : (
                      <button onClick={() => setSelectedId(market.id)} className="btn-primary text-sm">
                        Make Prediction
                      </button>
                    )}
                  </>
                )}

                {/* Claim reward */}
                {canClaim && (
                  <button
                    onClick={() => handleClaim(market.id)}
                    disabled={claimTxs[market.id]?.status === "pending"}
                    className="btn-primary text-sm"
                  >
                    {claimTxs[market.id]?.status === "pending" ? <><span className="spinner" /> Claiming…</> : "Claim Reward"}
                  </button>
                )}
              </div>

              {selectedId === market.id && <TxStatus tx={submitTx} />}
              {claimTxs[market.id] && <TxStatus tx={claimTxs[market.id]} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
