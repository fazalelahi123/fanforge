"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useWallet } from "@/lib/WalletContext";
import { CONTRACT_ADDRESSES, isDeployed, isPhase2Deployed, getMissingContracts } from "@/config/contracts";
import { ExplorerAddressLink } from "@/components/ExplorerLink";
import { getFanTokenContract, getFanStakingContract, getMockUsdtContract, formatToken, getReadProvider } from "@/lib/web3";
import { NETWORK_NAME, EXPLORER_URL } from "@/config/network";
import LiveTransactions from "@/components/LiveTransactions";

interface Stats {
  tokenName: string;
  tokenSymbol: string;
  playerName: string;
  totalSupply: string;
  userBalance: string;
  totalStaked: string;
  earned: string;
  marketCount: string;
  milestoneCount: string;
  wireBalance: string;
  usdtBalance: string;
}

const QUICK_LINKS = [
  { href: "/faucet",      label: "Token Faucet",        desc: "Claim WIRE, BABAR, and dUSDT daily",    color: "text-cyan-400"   },
  { href: "/swap",        label: "Swap Tokens",         desc: "Swap between WIRE, BABAR, and dUSDT",  color: "text-pink-400"   },
  { href: "/staking",     label: "Stake & Earn",        desc: "Stake tokens, earn season rewards",     color: "text-green-400"  },
  { href: "/predictions", label: "Predictions",         desc: "Predict match results on-chain",        color: "text-yellow-400" },
  { href: "/leaderboard", label: "Leaderboard",         desc: "Top predictors and stakers",            color: "text-purple-400" },
  { href: "/voting",      label: "Fan Voting",          desc: "Vote for your favourite PSL player",    color: "text-blue-400"   },
  { href: "/admin",       label: "Admin / Oracle",      desc: "Settle markets, submit milestones",     color: "text-orange-400" },
  { href: "/deploy",      label: "Deploy Fan Token",    desc: "Deploy a new PSL player token",         color: "text-slate-400"  },
];

export default function DashboardPage() {
  const { address, isConnected, isCorrectChain } = useWallet();
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(false);

  const [loadError, setLoadError] = useState<string | null>(null);
  const deployed = isDeployed();
  const p2       = isPhase2Deployed();
  const missing  = getMissingContracts();

  useEffect(() => {
    if (!deployed) return;
    setLoadError(null);
    setLoading(true);

    async function load() {
      try {
        const tokenAddr   = CONTRACT_ADDRESSES.fanToken;
        const stakingAddr = CONTRACT_ADDRESSES.fanStaking;

        const token   = getFanTokenContract(tokenAddr);
        const staking = getFanStakingContract();

        const [name, symbol, playerName, totalSupply, totalStaked] = await Promise.all([
          token.name(),
          token.symbol(),
          token.playerName(),
          token.totalSupply(),
          staking.totalStaked(),
        ]);

        let userBalance = "0";
        let earned      = "0";
        let wireBalance = "—";
        let usdtBalance = "—";

        if (isConnected && address) {
          const provider = getReadProvider();
          const promises: Promise<unknown>[] = [
            token.balanceOf(address),
            staking.earned(address),
            provider.getBalance(address),
          ];

          if (p2 && CONTRACT_ADDRESSES.mockUsdt) {
            try {
              const usdtContract = getMockUsdtContract();
              promises.push(usdtContract.balanceOf(address));
            } catch {
              promises.push(Promise.resolve(null));
            }
          } else {
            promises.push(Promise.resolve(null));
          }

          const [bal, earn, wireBal, usdtBal] = await Promise.all(promises);
          userBalance = formatToken(bal as bigint);
          earned      = formatToken(earn as bigint);
          wireBalance = `${formatToken(wireBal as bigint)} WIRE`;
          if (usdtBal !== null) {
            usdtBalance = `${formatToken(usdtBal as bigint, 6)} dUSDT`;
          }
        }

        setStats({
          tokenName:      name as string,
          tokenSymbol:    symbol as string,
          playerName:     playerName as string,
          totalSupply:    formatToken(totalSupply as bigint),
          userBalance,
          totalStaked:    formatToken(totalStaked as bigint),
          earned,
          marketCount:    "—",
          milestoneCount: "—",
          wireBalance,
          usdtBalance,
        });
      } catch (err: unknown) {
        const msg = (err as { shortMessage?: string; message?: string })?.shortMessage
          ?? (err as { message?: string })?.message
          ?? "Failed to load contract data.";
        setLoadError(msg.slice(0, 150));
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [deployed, isConnected, address]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <div className="flex items-center gap-3 mb-1">
          <span className="text-3xl font-black text-white">FanForge</span>
          <span className="badge badge-blue">PSL Fan Tokens</span>
        </div>
        <p className="text-slate-400">
          CreatorX DApp — Built on {NETWORK_NAME} Network · Predict. Vote. Own. Earn.
        </p>
      </div>

      {/* Deployment Warning */}
      {!deployed && (
        <div className="card border-yellow-700 bg-yellow-950/30">
          <div className="flex items-start gap-3">
            <span className="text-xl">⚠</span>
            <div>
              <p className="font-semibold text-yellow-300">Contracts not deployed yet</p>
              <p className="text-sm text-yellow-200/70 mt-1">
                Missing: <span className="font-mono">{missing.join(", ")}</span>
              </p>
              <p className="text-sm text-yellow-200/60 mt-1">
                Run <code className="bg-slate-800 px-1 rounded">npm run deploy</code> in
                the contracts directory, then paste the addresses into{" "}
                <code className="bg-slate-800 px-1 rounded">frontend/.env.local</code>.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Network / Wallet */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard
          label="Network"
          value={NETWORK_NAME}
          sub="Chain ID 92533"
          color="text-blue-400"
        />
        <StatCard
          label="Wallet"
          value={isConnected ? "Connected" : "Not Connected"}
          sub={isConnected && address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "—"}
          color={isConnected ? "text-green-400" : "text-slate-500"}
        />
        <StatCard
          label="WIRE Balance"
          value={stats?.wireBalance ?? "—"}
          sub="Native gas token"
          color="text-blue-300"
          loading={loading}
        />
        <StatCard
          label="Fan Token (BABAR)"
          value={stats ? `${stats.userBalance} ${stats.tokenSymbol}` : "—"}
          sub={stats?.playerName}
          color="text-white"
          loading={loading}
        />
        <StatCard
          label="dUSDT Balance"
          value={stats?.usdtBalance ?? "—"}
          sub="Demo stablecoin"
          color="text-yellow-300"
          loading={loading}
        />
        <StatCard
          label="Pending Rewards"
          value={stats ? `${stats.earned} ${stats.tokenSymbol}` : "—"}
          sub="From staking"
          color="text-green-400"
          loading={loading}
        />
      </div>

      {/* Balance load error */}
      {loadError && (
        <div className="card border-red-800 bg-red-950/30 text-red-400 text-sm">
          Could not load contract data: {loadError}
        </div>
      )}

      {/* Token Stats */}
      {deployed && (
        <div className="card space-y-4">
          <h2 className="font-bold text-white text-lg">Deployed Contracts</h2>
          <div className="grid md:grid-cols-2 gap-3 text-sm">
            {Object.entries(CONTRACT_ADDRESSES).map(([name, addr]) => (
              <div key={name} className="flex items-center justify-between bg-slate-800 rounded-lg px-4 py-3">
                <span className="text-slate-400 capitalize">{name.replace(/([A-Z])/g, " $1")}</span>
                {addr ? (
                  <ExplorerAddressLink address={addr} />
                ) : (
                  <span className="text-slate-600 font-mono text-xs">not set</span>
                )}
              </div>
            ))}
          </div>
          {stats && (
            <div className="grid grid-cols-3 gap-3 pt-2">
              <MiniStat label="Player"       value={stats.playerName}  />
              <MiniStat label="Total Supply" value={`${stats.totalSupply} ${stats.tokenSymbol}`} />
              <MiniStat label="Total Staked" value={`${stats.totalStaked} ${stats.tokenSymbol}`} />
            </div>
          )}
        </div>
      )}

      {/* Quick links */}
      <div>
        <h2 className="font-bold text-white text-lg mb-4">What do you want to do?</h2>
        <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-4">
          {QUICK_LINKS.map(({ href, label, desc, color }) => (
            <Link key={href} href={href} className="card hover:border-slate-600 transition-colors group">
              <p className={`font-bold ${color} group-hover:underline`}>{label}</p>
              <p className="text-sm text-slate-400 mt-1">{desc}</p>
            </Link>
          ))}
        </div>
      </div>

      {/* Live Transactions */}
      <LiveTransactions />

      {/* Explorer link */}
      <div className="text-sm text-slate-500">
        Explorer:{" "}
        <a href={EXPLORER_URL} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">
          {EXPLORER_URL}
        </a>
      </div>
    </div>
  );
}

function StatCard({
  label, value, sub, color = "text-white", loading,
}: {
  label: string; value: string; sub?: string; color?: string; loading?: boolean;
}) {
  return (
    <div className="card">
      <p className="text-xs text-slate-500 uppercase tracking-wider">{label}</p>
      {loading ? (
        <div className="h-6 bg-slate-800 animate-pulse rounded mt-1 w-3/4" />
      ) : (
        <p className={`font-bold text-lg mt-1 ${color}`}>{value}</p>
      )}
      {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-center">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-sm font-semibold text-white mt-0.5">{value}</p>
    </div>
  );
}
