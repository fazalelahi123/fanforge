"use client";

import { useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";
import NetworkGuard from "@/components/NetworkGuard";
import TxStatus, { TxState, IDLE } from "@/components/TxStatus";
import { useWallet } from "@/lib/WalletContext";
import {
  getWriteProvider,
  getReadProvider,
  getFanTokenContract,
  getMockUsdtContract,
  getDemoSwapContract,
  formatToken,
  parseToken,
  parseTxError,
} from "@/lib/web3";
import { CONTRACT_ADDRESSES, isDeployed, isPhase2Deployed } from "@/config/contracts";

type Token = "WIRE" | "FAN" | "USDT";

const TOKEN_META: Record<Token, { label: string; symbol: string; color: string; decimals: number }> = {
  WIRE: { label: "WIRE",  symbol: "WIRE",  color: "text-blue-400",   decimals: 18 },
  FAN:  { label: "BABAR", symbol: "BABAR", color: "text-green-400",  decimals: 18 },
  USDT: { label: "dUSDT", symbol: "dUSDT", color: "text-yellow-400", decimals: 6  },
};

function calcOut(amount: string, from: Token, to: Token): string {
  const n = parseFloat(amount);
  if (!n || n <= 0 || from === to) return "";
  if (from === "WIRE" && to === "FAN")  return (n * 1000).toLocaleString("en", { maximumFractionDigits: 2 });
  if (from === "FAN"  && to === "WIRE") return (n / 1000).toFixed(6);
  if (from === "USDT" && to === "FAN")  return (n * 100).toLocaleString("en", { maximumFractionDigits: 2 });
  if (from === "FAN"  && to === "USDT") return (n / 100).toFixed(6);
  return "";
}

const DIRECT_PAIRS: [Token, Token][] = [
  ["WIRE", "FAN"], ["FAN", "WIRE"],
  ["USDT", "FAN"], ["FAN", "USDT"],
];

function isDirectPair(a: Token, b: Token) {
  return DIRECT_PAIRS.some(([x, y]) => x === a && y === b);
}

interface Balances  { wire: bigint; fan: bigint; usdt: bigint }
interface Liquidity { wireReserve: bigint; fanReserve: bigint; usdtReserve: bigint }

export default function SwapPage() {
  return <NetworkGuard><SwapPanel /></NetworkGuard>;
}

function SwapPanel() {
  const { address } = useWallet();
  const p2   = isPhase2Deployed();
  const core = isDeployed();

  const [tokenIn,      setTokenIn]      = useState<Token>("WIRE");
  const [tokenOut,     setTokenOut]     = useState<Token>("FAN");
  const [amountIn,     setAmountIn]     = useState("");
  const [tx,           setTx]           = useState<TxState>(IDLE);
  const [approveTx,    setApproveTx]    = useState<TxState>(IDLE);
  const [balances,     setBalances]     = useState<Balances>({ wire: 0n, fan: 0n, usdt: 0n });
  const [liquidity,    setLiquidity]    = useState<Liquidity>({ wireReserve: 0n, fanReserve: 0n, usdtReserve: 0n });
  const [fanAllowance, setFanAllowance] = useState<bigint>(0n);
  const [usdtAllowance,setUsdtAllowance]= useState<bigint>(0n);
  const [loading,      setLoading]      = useState(false);

  const loadInfo = useCallback(async () => {
    if (!p2) return;
    setLoading(true);
    try {
      const provider  = getReadProvider();
      const swap      = getDemoSwapContract();
      const fanToken  = getFanTokenContract(CONTRACT_ADDRESSES.fanToken);
      const usdtToken = getMockUsdtContract();

      const liq = await swap.liquidity() as [bigint, bigint, bigint];
      setLiquidity({ wireReserve: liq[0], fanReserve: liq[1], usdtReserve: liq[2] });

      if (address) {
        const [wireBal, fanBal, usdtBal, fanAllow, usdtAllow] = await Promise.all([
          provider.getBalance(address),
          fanToken.balanceOf(address),
          usdtToken.balanceOf(address),
          fanToken.allowance(address, CONTRACT_ADDRESSES.demoSwap),
          usdtToken.allowance(address, CONTRACT_ADDRESSES.demoSwap),
        ]);
        setBalances({ wire: wireBal as bigint, fan: fanBal as bigint, usdt: usdtBal as bigint });
        setFanAllowance(fanAllow as bigint);
        setUsdtAllowance(usdtAllow as bigint);
      }
    } catch { /* ignore */ } finally { setLoading(false); }
  }, [address, p2]);

  useEffect(() => { loadInfo(); }, [loadInfo]);

  const getBalance = (t: Token): bigint =>
    t === "WIRE" ? balances.wire : t === "FAN" ? balances.fan : balances.usdt;

  const fmtBal = (t: Token) =>
    formatToken(getBalance(t), TOKEN_META[t].decimals);

  const amountOut = calcOut(amountIn, tokenIn, tokenOut);
  const direct    = isDirectPair(tokenIn, tokenOut);
  const samePair  = tokenIn === tokenOut;

  const needsApproval = (): boolean => {
    if (!amountIn || parseFloat(amountIn) <= 0) return false;
    try {
      if (tokenIn === "FAN")  return fanAllowance  < parseToken(amountIn, 18);
      if (tokenIn === "USDT") return usdtAllowance < parseToken(amountIn, 6);
    } catch { /* ignore */ }
    return false;
  };

  const flip = () => {
    setTokenIn(tokenOut); setTokenOut(tokenIn);
    setAmountIn(""); setTx(IDLE); setApproveTx(IDLE);
  };

  const setMax = () => {
    const bal = getBalance(tokenIn);
    const decimals = TOKEN_META[tokenIn].decimals;
    const formatted = ethers.formatUnits(bal, decimals);
    // Leave a small buffer for WIRE gas
    if (tokenIn === "WIRE") {
      const n = parseFloat(formatted);
      setAmountIn(n > 0.01 ? (n - 0.01).toFixed(6) : "0");
    } else {
      setAmountIn(formatted);
    }
    setTx(IDLE); setApproveTx(IDLE);
  };

  const handleApprove = async () => {
    setApproveTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const appTx = tokenIn === "FAN"
        ? await getFanTokenContract(CONTRACT_ADDRESSES.fanToken, signer).approve(CONTRACT_ADDRESSES.demoSwap, ethers.MaxUint256, { gasLimit: 100_000 })
        : await getMockUsdtContract(signer).approve(CONTRACT_ADDRESSES.demoSwap, ethers.MaxUint256, { gasLimit: 100_000 });
      await appTx.wait();
      setApproveTx({ status: "success", hash: appTx.hash, message: "Approved!" });
      await loadInfo();
    } catch (err) { setApproveTx({ status: "error", message: parseTxError(err) }); }
  };

  const handleSwap = async () => {
    if (!amountIn || parseFloat(amountIn) <= 0 || !direct) return;
    setTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const swap     = getDemoSwapContract(signer);
      let swapTx;

      if (tokenIn === "WIRE" && tokenOut === "FAN")
        swapTx = await swap.swapWireForFan({ value: ethers.parseEther(amountIn), gasLimit: 120_000 });
      else if (tokenIn === "FAN"  && tokenOut === "WIRE")
        swapTx = await swap.swapFanForWire(parseToken(amountIn), { gasLimit: 120_000 });
      else if (tokenIn === "USDT" && tokenOut === "FAN")
        swapTx = await swap.swapUsdtForFan(parseToken(amountIn, 6), { gasLimit: 120_000 });
      else if (tokenIn === "FAN"  && tokenOut === "USDT")
        swapTx = await swap.swapFanForUsdt(parseToken(amountIn), { gasLimit: 120_000 });
      else throw new Error("Unsupported pair");

      await swapTx.wait();
      setTx({ status: "success", hash: swapTx.hash, message: `Swapped ${amountIn} ${TOKEN_META[tokenIn].symbol} → ${amountOut} ${TOKEN_META[tokenOut].symbol}` });
      setAmountIn("");
      await loadInfo();
    } catch (err) { setTx({ status: "error", message: parseTxError(err) }); }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-black text-white">Swap</h1>
        <p className="text-slate-400 mt-1 text-sm">Fixed-rate DEX · 1 WIRE = 1,000 BABAR · 1 dUSDT = 100 BABAR</p>
      </div>

      {!core && (
        <div className="card border-yellow-700 bg-yellow-950/30 text-yellow-300 text-sm">
          Contracts not deployed yet.
        </div>
      )}
      {core && !p2 && (
        <div className="card border-yellow-700 bg-yellow-950/30 text-yellow-300 text-sm">
          Swap contract not deployed. Run <code className="bg-slate-800 px-1 rounded">npm run deploy:new</code>.
        </div>
      )}

      <div className="grid md:grid-cols-[1fr_300px] gap-6 items-start">

        {/* ── Swap card ── */}
        <div className="card space-y-1">

          {/* YOU PAY */}
          <div className="bg-slate-800 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 uppercase tracking-wider">You Pay</span>
              {address && (
                <button
                  onClick={setMax}
                  className="text-xs text-slate-500 hover:text-white transition-colors"
                >
                  Balance: <span className={TOKEN_META[tokenIn].color}>{fmtBal(tokenIn)}</span>
                  <span className="ml-1 underline">Max</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-3">
              <input
                className="flex-1 bg-transparent text-2xl font-bold text-white placeholder-slate-600 outline-none min-w-0"
                type="number"
                placeholder="0"
                min="0"
                value={amountIn}
                onChange={(e) => { setAmountIn(e.target.value); setTx(IDLE); setApproveTx(IDLE); }}
              />
              {/* Token selector */}
              <div className="relative shrink-0">
                <select
                  className="appearance-none bg-slate-700 hover:bg-slate-600 text-white font-bold text-sm pl-3 pr-8 py-2 rounded-xl border border-slate-600 cursor-pointer outline-none transition-colors"
                  value={tokenIn}
                  onChange={(e) => { setTokenIn(e.target.value as Token); setTx(IDLE); setApproveTx(IDLE); }}
                >
                  <option value="WIRE">WIRE</option>
                  <option value="FAN">BABAR</option>
                  <option value="USDT">dUSDT</option>
                </select>
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 text-xs">▼</span>
              </div>
            </div>
            {/* Quick amount presets */}
            {p2 && address && (
              <div className="flex gap-2 flex-wrap pt-1">
                {["25%", "50%", "75%", "Max"].map((pct) => {
                  const bal    = getBalance(tokenIn);
                  const dec    = TOKEN_META[tokenIn].decimals;
                  const total  = parseFloat(ethers.formatUnits(bal, dec));
                  const factor = pct === "Max" ? 1 : parseInt(pct) / 100;
                  const val    = tokenIn === "WIRE"
                    ? Math.max(0, total * factor - 0.01).toFixed(6)
                    : (total * factor).toFixed(dec === 6 ? 4 : 2);
                  return (
                    <button
                      key={pct}
                      onClick={() => { setAmountIn(val); setTx(IDLE); setApproveTx(IDLE); }}
                      className="text-xs px-2 py-1 bg-slate-700 hover:bg-slate-600 text-slate-400 hover:text-white rounded-lg border border-slate-600 transition-colors"
                    >
                      {pct}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Flip button */}
          <div className="flex justify-center py-1">
            <button
              onClick={flip}
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition-all hover:rotate-180 duration-300"
            >
              ↕
            </button>
          </div>

          {/* YOU RECEIVE */}
          <div className="bg-slate-800 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 uppercase tracking-wider">You Receive</span>
              {address && (
                <span className="text-xs text-slate-500">
                  Balance: <span className={TOKEN_META[tokenOut].color}>{fmtBal(tokenOut)}</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <div className="flex-1 text-2xl font-bold text-slate-300 min-w-0 truncate">
                {amountOut || <span className="text-slate-600">0</span>}
              </div>
              <div className="relative shrink-0">
                <select
                  className="appearance-none bg-slate-700 hover:bg-slate-600 text-white font-bold text-sm pl-3 pr-8 py-2 rounded-xl border border-slate-600 cursor-pointer outline-none transition-colors"
                  value={tokenOut}
                  onChange={(e) => { setTokenOut(e.target.value as Token); setTx(IDLE); setApproveTx(IDLE); }}
                >
                  <option value="WIRE">WIRE</option>
                  <option value="FAN">BABAR</option>
                  <option value="USDT">dUSDT</option>
                </select>
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 text-xs">▼</span>
              </div>
            </div>
          </div>

          {/* Rate info */}
          {!samePair && amountIn && parseFloat(amountIn) > 0 && direct && (
            <div className="flex items-center justify-between text-xs text-slate-500 px-1 pt-1">
              <span>Rate</span>
              <span>
                1 {TOKEN_META[tokenIn].symbol} = {calcOut("1", tokenIn, tokenOut)} {TOKEN_META[tokenOut].symbol}
              </span>
            </div>
          )}

          {/* Warnings */}
          {samePair && (
            <p className="text-xs text-red-400 px-1">Select two different tokens.</p>
          )}
          {!samePair && !direct && (
            <div className="bg-yellow-950/30 border border-yellow-800 rounded-xl px-4 py-3 text-xs text-yellow-300">
              WIRE ↔ dUSDT has no direct pool. Swap in two steps: WIRE → BABAR first, then BABAR → dUSDT.
            </div>
          )}

          {/* Action button */}
          <div className="pt-2 space-y-2">
            {!address ? (
              <div className="bg-slate-800 rounded-xl px-4 py-4 text-center text-slate-500 text-sm">
                Connect your wallet to swap
              </div>
            ) : needsApproval() ? (
              <>
                <button
                  onClick={handleApprove}
                  disabled={!p2 || approveTx.status === "pending"}
                  className="btn-secondary w-full py-3 text-base font-bold rounded-xl"
                >
                  {approveTx.status === "pending"
                    ? <><span className="spinner" /> Approving…</>
                    : `Approve ${TOKEN_META[tokenIn].symbol}`}
                </button>
                <TxStatus tx={approveTx} />
              </>
            ) : (
              <>
                <button
                  onClick={handleSwap}
                  disabled={!p2 || !amountIn || parseFloat(amountIn) <= 0 || samePair || !direct || tx.status === "pending"}
                  className="btn-primary w-full py-3 text-base font-bold rounded-xl"
                >
                  {tx.status === "pending"
                    ? <><span className="spinner" /> Swapping…</>
                    : samePair
                    ? "Select tokens"
                    : !direct
                    ? "No direct pool"
                    : !amountIn || parseFloat(amountIn) <= 0
                    ? "Enter an amount"
                    : `Swap ${TOKEN_META[tokenIn].symbol} → ${TOKEN_META[tokenOut].symbol}`}
                </button>
                <TxStatus tx={tx} />
              </>
            )}
          </div>
        </div>

        {/* ── Side panel: balances + liquidity ── */}
        <div className="space-y-4">
          {/* Your balances */}
          {address && (
            <div className="card space-y-3">
              <h2 className="text-sm font-bold text-white">Your Balances</h2>
              {(["WIRE", "FAN", "USDT"] as Token[]).map((t) => (
                <div key={t} className="flex items-center justify-between">
                  <span className="text-sm text-slate-400">{TOKEN_META[t].label}</span>
                  <span className={`font-semibold text-sm ${TOKEN_META[t].color}`}>
                    {loading ? "…" : `${fmtBal(t)} ${TOKEN_META[t].symbol}`}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Pool reserves */}
          <div className="card space-y-3">
            <h2 className="text-sm font-bold text-white">Pool Reserves</h2>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">WIRE</span>
                <span className="text-blue-400 font-semibold">
                  {loading ? "…" : `${formatToken(liquidity.wireReserve)} WIRE`}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">BABAR</span>
                <span className="text-green-400 font-semibold">
                  {loading ? "…" : `${formatToken(liquidity.fanReserve)} BABAR`}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">dUSDT</span>
                <span className="text-yellow-400 font-semibold">
                  {loading ? "…" : `${formatToken(liquidity.usdtReserve, 6)} dUSDT`}
                </span>
              </div>
            </div>
          </div>

          {/* Fixed rates */}
          <div className="card space-y-2 text-sm">
            <h2 className="text-sm font-bold text-white">Exchange Rates</h2>
            <div className="flex items-center justify-between text-slate-400">
              <span>1 WIRE</span><span className="text-white">= 1,000 BABAR</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>1 dUSDT</span><span className="text-white">= 100 BABAR</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>1 BABAR</span><span className="text-white">= 0.001 WIRE</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>1 BABAR</span><span className="text-white">= 0.01 dUSDT</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
