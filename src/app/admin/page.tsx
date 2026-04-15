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
  getPredictionMarketContract,
  getPerformanceRewardsContract,
  formatToken,
  parseToken,
  parseTxError,
} from "@/lib/web3";
import { CONTRACT_ADDRESSES, isDeployed } from "@/config/contracts";
import { PSL_PLAYERS, getPlayerName } from "@/config/players";

const PRED_TYPES = ["CENTURY (0)", "HALF-CENTURY (1)", "TOP SCORER (2)"];
const MILESTONE_TYPES = ["HALF_CENTURY", "CENTURY", "WICKETS_3", "WICKETS_5", "PLAYER_OF_MATCH"];
const STATUS_LABELS = ["Open", "Settled", "Cancelled"];

export default function AdminPage() {
  return (
    <NetworkGuard>
      <AdminPanel />
    </NetworkGuard>
  );
}

function AdminPanel() {
  const { address } = useWallet();
  const [isOwner,   setIsOwner]   = useState<boolean | null>(null);
  const [deployed] = useState(isDeployed());

  // Check if connected wallet is owner
  useEffect(() => {
    if (!address || !deployed) return;
    async function check() {
      try {
        const staking = getFanStakingContract();
        const owner   = await staking.owner();
        setIsOwner((owner as string).toLowerCase() === address!.toLowerCase());
      } catch { setIsOwner(false); }
    }
    check();
  }, [address, deployed]);

  if (!deployed) {
    return (
      <div className="card border-yellow-700 bg-yellow-950/30 text-yellow-300 text-sm">
        Contracts not deployed yet.
      </div>
    );
  }

  if (isOwner === null) {
    return <div className="text-slate-500 text-sm">Checking permissions…</div>;
  }

  if (isOwner === false) {
    return (
      <div className="card text-center py-12 space-y-2">
        <p className="text-xl">🔒</p>
        <p className="font-bold text-white">Admin Access Only</p>
        <p className="text-sm text-slate-400">
          This panel is restricted to the contract owner/oracle.
          Your wallet is not the owner.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-black text-white">Admin / Oracle Panel</h1>
          <span className="badge badge-yellow">Owner</span>
        </div>
        <p className="text-slate-400 mt-1 text-sm">
          Create markets, settle results, submit milestones, and fund reward pools.
        </p>
      </div>

      <FundStakingSection />
      <CreateMarketSection />
      <SettleMarketSection />
      <FundPerformanceSection />
      <SubmitMilestoneSection />
      <AdminVotingSection />
    </div>
  );
}

// ─── Fund Staking Rewards ────────────────────────────────────────────────────

function FundStakingSection() {
  const [amount, setAmount] = useState("100000");
  const [tx, setTx]         = useState<TxState>(IDLE);

  const handle = async () => {
    setTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const token    = getFanTokenContract(CONTRACT_ADDRESSES.fanToken, signer);
      const staking  = getFanStakingContract(signer);
      const parsed   = parseToken(amount);

      const approveTx = await token.approve(CONTRACT_ADDRESSES.fanStaking, parsed);
      await approveTx.wait();
      const fundTx = await staking.fundReward(parsed);
      await fundTx.wait();
      setTx({ status: "success", hash: fundTx.hash, message: `Funded ${amount} tokens into staking pool.` });
    } catch (err) {
      setTx({ status: "error", message: parseTxError(err) });
    }
  };

  return (
    <Section title="Fund Staking Reward Pool">
      <div className="flex gap-3">
        <input className="input flex-1" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <button onClick={handle} disabled={tx.status === "pending"} className="btn-primary whitespace-nowrap">
          {tx.status === "pending" ? <span className="spinner" /> : "Fund Pool"}
        </button>
      </div>
      <TxStatus tx={tx} />
    </Section>
  );
}

// ─── Create Market ───────────────────────────────────────────────────────────

function CreateMarketSection() {
  const [desc,       setDesc]       = useState("PSZ vs KKR - Match 5");
  const [deadline,   setDeadline]   = useState("");
  const [predType,   setPredType]   = useState("0");
  const [stakeAmt,   setStakeAmt]   = useState("100");
  const [rewardAmt,  setRewardAmt]  = useState("50000");
  const [tx,         setTx]         = useState<TxState>(IDLE);

  const handle = async () => {
    setTx({ status: "pending" });
    try {
      const provider   = await getWriteProvider();
      const signer     = await provider.getSigner();
      const pm         = getPredictionMarketContract(signer);
      const token      = getFanTokenContract(CONTRACT_ADDRESSES.fanToken, signer);
      const deadlineTs = Math.floor(new Date(deadline).getTime() / 1000);
      if (!deadlineTs || deadlineTs <= 0) throw new Error("Invalid deadline date.");

      const createTx = await pm.createMarket(desc, BigInt(deadlineTs), Number(predType), parseToken(stakeAmt));
      const receipt  = await createTx.wait();

      // Get market count to determine new market ID
      const count = Number(await pm.marketCount());
      const newId = count - 1;

      // Fund the market reward pool
      if (Number(rewardAmt) > 0) {
        const parsed = parseToken(rewardAmt);
        const appTx  = await token.approve(CONTRACT_ADDRESSES.predictionMarket, parsed);
        await appTx.wait();
        const fundTx = await pm.fundMarket(newId, parsed);
        await fundTx.wait();
        setTx({ status: "success", hash: fundTx.hash, message: `Market #${newId} created and funded!` });
      } else {
        setTx({ status: "success", hash: createTx.hash, message: `Market #${newId} created!` });
      }
    } catch (err) {
      setTx({ status: "error", message: parseTxError(err) });
    }
  };

  return (
    <Section title="Create Prediction Market">
      <div className="grid md:grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-slate-400">Description</label>
          <input className="input mt-1" value={desc} onChange={(e) => setDesc(e.target.value)} />
        </div>
        <div>
          <label className="text-xs text-slate-400">Deadline (datetime-local)</label>
          <input className="input mt-1" type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </div>
        <div>
          <label className="text-xs text-slate-400">Prediction Type</label>
          <select className="select mt-1" value={predType} onChange={(e) => setPredType(e.target.value)}>
            {PRED_TYPES.map((t, i) => <option key={i} value={i}>{t}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs text-slate-400">Stake Amount (tokens)</label>
          <input className="input mt-1" type="number" value={stakeAmt} onChange={(e) => setStakeAmt(e.target.value)} />
        </div>
        <div className="md:col-span-2">
          <label className="text-xs text-slate-400">Reward Pool to Fund (tokens, 0 = skip)</label>
          <input className="input mt-1" type="number" value={rewardAmt} onChange={(e) => setRewardAmt(e.target.value)} />
        </div>
      </div>
      <button onClick={handle} disabled={!desc || !deadline || tx.status === "pending"} className="btn-primary mt-3">
        {tx.status === "pending" ? <><span className="spinner" /> Creating…</> : "Create Market"}
      </button>
      <TxStatus tx={tx} />
    </Section>
  );
}

// ─── Settle Market ───────────────────────────────────────────────────────────

function SettleMarketSection() {
  const [marketId,      setMarketId]      = useState("0");
  const [winningPlayer, setWinningPlayer] = useState("1");
  const [correctCount,  setCorrectCount]  = useState("1");
  const [tx,            setTx]            = useState<TxState>(IDLE);

  const handle = async () => {
    setTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const pm       = getPredictionMarketContract(signer);
      const settleTx = await pm.settleMarket(BigInt(marketId), BigInt(winningPlayer), BigInt(correctCount));
      await settleTx.wait();
      setTx({ status: "success", hash: settleTx.hash, message: `Market #${marketId} settled!` });
    } catch (err) {
      setTx({ status: "error", message: parseTxError(err) });
    }
  };

  return (
    <Section title="Settle Prediction Market (Oracle)">
      <p className="text-xs text-slate-500 mb-3">
        Only call after deadline has passed and verified match data is available.
      </p>
      <div className="grid md:grid-cols-3 gap-3">
        <div>
          <label className="text-xs text-slate-400">Market ID</label>
          <input className="input mt-1" type="number" value={marketId} onChange={(e) => setMarketId(e.target.value)} />
        </div>
        <div>
          <label className="text-xs text-slate-400">Winning Player</label>
          <select className="select mt-1" value={winningPlayer} onChange={(e) => setWinningPlayer(e.target.value)}>
            {PSL_PLAYERS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs text-slate-400">Correct Predictions Count</label>
          <input className="input mt-1" type="number" value={correctCount} onChange={(e) => setCorrectCount(e.target.value)} />
        </div>
      </div>
      <button onClick={handle} disabled={tx.status === "pending"} className="btn-primary mt-3">
        {tx.status === "pending" ? <><span className="spinner" /> Settling…</> : "Settle Market"}
      </button>
      <TxStatus tx={tx} />
    </Section>
  );
}

// ─── Fund Performance Rewards ────────────────────────────────────────────────

function FundPerformanceSection() {
  const [amount, setAmount] = useState("100000");
  const [tx, setTx]         = useState<TxState>(IDLE);

  const handle = async () => {
    setTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const token    = getFanTokenContract(CONTRACT_ADDRESSES.fanToken, signer);
      const pr       = getPerformanceRewardsContract(signer);
      const parsed   = parseToken(amount);
      const appTx    = await token.approve(CONTRACT_ADDRESSES.performanceRewards, parsed);
      await appTx.wait();
      const fundTx   = await pr.fundPool(parsed);
      await fundTx.wait();
      setTx({ status: "success", hash: fundTx.hash, message: `Funded ${amount} tokens into performance rewards pool.` });
    } catch (err) {
      setTx({ status: "error", message: parseTxError(err) });
    }
  };

  return (
    <Section title="Fund Performance Rewards Pool">
      <div className="flex gap-3">
        <input className="input flex-1" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <button onClick={handle} disabled={tx.status === "pending"} className="btn-primary whitespace-nowrap">
          {tx.status === "pending" ? <span className="spinner" /> : "Fund Pool"}
        </button>
      </div>
      <TxStatus tx={tx} />
    </Section>
  );
}

// ─── Submit Milestone ────────────────────────────────────────────────────────

function SubmitMilestoneSection() {
  const [playerId,   setPlayerId]   = useState("1");
  const [mType,      setMType]      = useState("1");
  const [alloc,      setAlloc]      = useState("0");
  const [desc,       setDesc]       = useState("");
  const [tx,         setTx]         = useState<TxState>(IDLE);

  const handle = async () => {
    setTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const pr       = getPerformanceRewardsContract(signer);
      const allocBig = alloc === "0" ? 0n : parseToken(alloc);
      const milTx    = await pr.submitMilestone(Number(playerId), Number(mType), allocBig, desc);
      await milTx.wait();
      setTx({ status: "success", hash: milTx.hash, message: "Milestone submitted and rewards distributed!" });
    } catch (err) {
      setTx({ status: "error", message: parseTxError(err) });
    }
  };

  return (
    <Section title="Submit Player Milestone (Oracle)">
      <p className="text-xs text-slate-500 mb-3">
        Fund the performance pool first. Alloc = 0 uses the entire pending pool.
      </p>
      <div className="grid md:grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-slate-400">Player</label>
          <select className="select mt-1" value={playerId} onChange={(e) => setPlayerId(e.target.value)}>
            {PSL_PLAYERS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs text-slate-400">Milestone Type</label>
          <select className="select mt-1" value={mType} onChange={(e) => setMType(e.target.value)}>
            {MILESTONE_TYPES.map((t, i) => <option key={i} value={i}>{t}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs text-slate-400">Allocate from Pool (0 = all)</label>
          <input className="input mt-1" type="number" value={alloc} onChange={(e) => setAlloc(e.target.value)} />
        </div>
        <div>
          <label className="text-xs text-slate-400">Description</label>
          <input className="input mt-1" placeholder="Babar scores century - Match 5" value={desc} onChange={(e) => setDesc(e.target.value)} />
        </div>
      </div>
      <button onClick={handle} disabled={!desc || tx.status === "pending"} className="btn-primary mt-3">
        {tx.status === "pending" ? <><span className="spinner" /> Submitting…</> : "Submit Milestone"}
      </button>
      <TxStatus tx={tx} />
    </Section>
  );
}

// ─── Admin Voting Controls ───────────────────────────────────────────────────

function AdminVotingSection() {
  const [tx, setTx] = useState<TxState>(IDLE);

  const handleAdvanceWeek = async () => {
    setTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const staking  = getFanStakingContract(signer);
      const advTx    = await staking.advanceWeek();
      await advTx.wait();
      setTx({ status: "success", hash: advTx.hash, message: "Week advanced. New voting week started." });
    } catch (err) {
      setTx({ status: "error", message: parseTxError(err) });
    }
  };

  return (
    <Section title="Voting Admin">
      <p className="text-xs text-slate-500 mb-3">
        Advance to the next vote week. Previous results remain on-chain for history.
      </p>
      <button onClick={handleAdvanceWeek} disabled={tx.status === "pending"} className="btn-secondary">
        {tx.status === "pending" ? <><span className="spinner" /> Advancing…</> : "Advance Vote Week"}
      </button>
      <TxStatus tx={tx} />
    </Section>
  );
}

// ─── Shared Section wrapper ──────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card space-y-3">
      <h2 className="font-bold text-white">{title}</h2>
      {children}
    </div>
  );
}
