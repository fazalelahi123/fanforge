"use client";

import { useState, useEffect, useCallback } from "react";
import NetworkGuard from "@/components/NetworkGuard";
import TxStatus, { TxState, IDLE } from "@/components/TxStatus";
import { useWallet } from "@/lib/WalletContext";
import { getWriteProvider, getFanStakingContract, formatToken, parseTxError } from "@/lib/web3";
import { isDeployed } from "@/config/contracts";
import { PSL_PLAYERS, getPlayerName, Player } from "@/config/players";

interface PlayerVote extends Player {
  votes: bigint;
  rank:  number;
}

export default function VotingPage() {
  return (
    <NetworkGuard>
      <VotingPanel />
    </NetworkGuard>
  );
}

function VotingPanel() {
  const { address } = useWallet();

  const [playerVotes,   setPlayerVotes]   = useState<PlayerVote[]>([]);
  const [userVote,      setUserVote]       = useState<number>(0);
  const [userStake,     setUserStake]      = useState<bigint>(0n);
  const [currentWeek,  setCurrentWeek]    = useState<number>(0);
  const [loading,       setLoading]        = useState(false);
  const [voteTx,        setVoteTx]         = useState<TxState>(IDLE);
  const [selectedPlayer, setSelectedPlayer] = useState<number>(0);

  const deployed = isDeployed();

  const loadData = useCallback(async () => {
    if (!deployed) return;
    setLoading(true);
    try {
      const staking = getFanStakingContract();
      const week    = Number(await staking.currentWeek());
      setCurrentWeek(week);

      const votesData = await Promise.all(
        PSL_PLAYERS.map(async (p) => ({
          ...p,
          votes: (await staking.getPlayerVotesCurrentWeek(p.id)) as bigint,
          rank:  0,
        }))
      );

      votesData.sort((a, b) => (b.votes > a.votes ? 1 : -1));
      votesData.forEach((p, i) => { p.rank = i + 1; });
      setPlayerVotes(votesData);

      if (address) {
        const stake = await staking.stakedBalance(address);
        setUserStake(stake as bigint);
        const vote  = Number(await staking.getUserVoteThisWeek(address));
        setUserVote(vote);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [deployed, address]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleVote = async () => {
    if (!selectedPlayer) return;
    setVoteTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const staking  = getFanStakingContract(signer);
      const tx = await staking.castVote(selectedPlayer);
      await tx.wait();
      setVoteTx({
        status:  "success",
        hash:    tx.hash,
        message: `Voted for ${getPlayerName(selectedPlayer)}!`,
      });
      setUserVote(selectedPlayer);
      await loadData();
    } catch (err) {
      setVoteTx({ status: "error", message: parseTxError(err) });
    }
  };

  const noStake = userStake === 0n;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-black text-white">Fan Voting</h1>
        <p className="text-slate-400 mt-1 text-sm">
          Vote for your favourite PSL player. Vote weight = your staked token balance.
          Results are on-chain and publicly verifiable.
        </p>
      </div>

      {!deployed && (
        <div className="card border-yellow-700 bg-yellow-950/30 text-yellow-300 text-sm">
          Contracts not deployed yet.
        </div>
      )}

      {/* Week + user stats */}
      <div className="grid grid-cols-3 gap-4">
        <div className="card">
          <p className="text-xs text-slate-500 uppercase tracking-wider">Current Week</p>
          <p className="font-bold text-xl text-white mt-1">{currentWeek}</p>
        </div>
        <div className="card">
          <p className="text-xs text-slate-500 uppercase tracking-wider">Your Vote Power</p>
          <p className="font-bold text-xl text-white mt-1">
            {formatToken(userStake, 18, 0)} tokens
          </p>
          {noStake && <p className="text-xs text-red-400 mt-0.5">Stake tokens to vote</p>}
        </div>
        <div className="card">
          <p className="text-xs text-slate-500 uppercase tracking-wider">Your Vote</p>
          <p className="font-bold text-xl text-white mt-1">
            {userVote ? getPlayerName(userVote) : "—"}
          </p>
          {userVote > 0 && <p className="text-xs text-green-400 mt-0.5">Voted this week</p>}
        </div>
      </div>

      {/* Vote form */}
      <div className="card space-y-4 max-w-md">
        <h2 className="font-bold text-white">Cast Your Vote</h2>

        {noStake ? (
          <div className="text-sm text-slate-400">
            You need staked tokens to vote.{" "}
            <a href="/staking" className="text-blue-400 hover:underline">
              Stake tokens →
            </a>
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              <label className="text-sm text-slate-400">Select PSL Player</label>
              <select
                className="select"
                value={selectedPlayer}
                onChange={(e) => setSelectedPlayer(Number(e.target.value))}
              >
                <option value={0} disabled>Choose a player…</option>
                {PSL_PLAYERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.team} ({p.role})
                  </option>
                ))}
              </select>
            </div>

            {selectedPlayer > 0 && (
              <div className="bg-slate-800 rounded-lg px-4 py-3 text-sm">
                <p className="text-slate-400">
                  Vote weight:{" "}
                  <span className="text-white font-semibold">{formatToken(userStake, 18, 0)} tokens</span>
                </p>
                {userVote > 0 && userVote !== selectedPlayer && (
                  <p className="text-yellow-400 text-xs mt-1">
                    This will replace your current vote for {getPlayerName(userVote)}.
                  </p>
                )}
              </div>
            )}

            <button
              onClick={handleVote}
              disabled={!selectedPlayer || voteTx.status === "pending"}
              className="btn-primary w-full"
            >
              {voteTx.status === "pending" ? (
                <><span className="spinner" /> Voting on-chain…</>
              ) : userVote > 0 ? (
                "Change Vote"
              ) : (
                "Cast Vote"
              )}
            </button>

            <TxStatus tx={voteTx} />
          </>
        )}
      </div>

      {/* Leaderboard */}
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-white">Fan Vote Leaderboard — Week {currentWeek}</h2>
          <button onClick={loadData} className="text-xs text-slate-500 hover:text-white">
            Refresh
          </button>
        </div>

        {loading && (
          <div className="text-slate-500 text-sm flex items-center gap-2">
            <span className="spinner" /> Loading votes…
          </div>
        )}

        {!loading && (
          <div className="space-y-2">
            {playerVotes.map((p) => {
              const isUserVote = userVote === p.id;
              const pct = playerVotes[0]?.votes > 0n
                ? Number((p.votes * 1000n) / playerVotes[0].votes) / 10
                : 0;

              return (
                <div
                  key={p.id}
                  className={`flex items-center gap-3 px-4 py-3 rounded-lg ${
                    isUserVote ? "bg-blue-950/40 border border-blue-800" : "bg-slate-800"
                  }`}
                >
                  <span className="text-slate-500 w-5 text-sm font-mono">{p.rank}</span>
                  <div className="flex-1">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-semibold text-white">
                        {p.name}
                        {isUserVote && (
                          <span className="ml-2 text-xs text-blue-400">← your vote</span>
                        )}
                      </span>
                      <span className="text-xs text-slate-400">
                        {p.team} · {p.role}
                      </span>
                    </div>
                    {/* Progress bar */}
                    <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-brand rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  <span className="text-sm font-mono text-slate-300 w-28 text-right">
                    {formatToken(p.votes, 18, 0)} votes
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {playerVotes.length > 0 && playerVotes[0].votes === 0n && !loading && (
          <p className="text-slate-500 text-sm text-center py-4">
            No votes yet this week. Be the first to vote!
          </p>
        )}
      </div>
    </div>
  );
}
