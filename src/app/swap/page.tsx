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

type TokenIn  = "WIRE" | "FAN" | "USDT";
type TokenOut = "WIRE" | "FAN" | "USDT";

const TOKEN_LABELS: Record<string, string> = {
  WIRE: "WIRE (native)",
  FAN:  "BABAR Fan Token",
  USDT: "dUSDT",
};

// Rates: 1 WIRE = 1000 FAN, 1 dUSDT = 100 FAN
function calcOut(amountStr: string, from: TokenIn, to: TokenOut): string {
  const n = parseFloat(amountStr);
  if (!n || n <= 0 || from === to) return "";

  if (from === "WIRE"  && to === "FAN")  return (n * 1000).toLocaleString();
  if (from === "FAN"   && to === "WIRE") return (n / 1000).toFixed(6);
  if (from === "USDT"  && to === "FAN")  return (n * 100).toLocaleString();
  if (from === "FAN"   && to === "USDT") return (n / 100).toFixed(6);
  // WIRE ↔ USDT: route via FAN (show estimate only)
  if (from === "WIRE"  && to === "USDT") return ((n * 1000) / 100).toFixed(6);
  if (from === "USDT"  && to === "WIRE") return ((n * 100) / 1000).toFixed(6);
  return "";
}

interface Balances {
  wire: bigint;
  fan:  bigint;
  usdt: bigint;
}

interface Liquidity {
  wireReserve: bigint;
  fanReserve:  bigint;
  usdtReserve: bigint;
}

export default function SwapPage() {
  return (
    <NetworkGuard>
      <SwapPanel />
    </NetworkGuard>
  );
}

function SwapPanel() {
  const { address } = useWallet();
  const p2   = isPhase2Deployed();
  const core = isDeployed();

  const [tokenIn,   setTokenIn]   = useState<TokenIn>("WIRE");
  const [tokenOut,  setTokenOut]  = useState<TokenOut>("FAN");
  const [amountIn,  setAmountIn]  = useState("");
  const [tx,        setTx]        = useState<TxState>(IDLE);
  const [approveTx, setApproveTx] = useState<TxState>(IDLE);
  const [balances,  setBalances]  = useState<Balances>({ wire: 0n, fan: 0n, usdt: 0n });
  const [liquidity, setLiquidity] = useState<Liquidity>({ wireReserve: 0n, fanReserve: 0n, usdtReserve: 0n });
  const [fanAllowance,  setFanAllowance]  = useState<bigint>(0n);
  const [usdtAllowance, setUsdtAllowance] = useState<bigint>(0n);
  const [loading,   setLoading]   = useState(false);

  const loadInfo = useCallback(async () => {
    if (!p2) return;
    setLoading(true);
    try {
      const provider   = getReadProvider();
      const swap       = getDemoSwapContract();
      const fanToken   = getFanTokenContract(CONTRACT_ADDRESSES.fanToken);
      const usdtToken  = getMockUsdtContract();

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
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [address, p2]);

  useEffect(() => { loadInfo(); }, [loadInfo]);

  const amountOut = calcOut(amountIn, tokenIn, tokenOut);

  // Determine if approval is needed
  const needsApproval = (): boolean => {
    if (!amountIn || parseFloat(amountIn) <= 0) return false;
    if (tokenIn === "FAN") {
      try { return fanAllowance < parseToken(amountIn); } catch { return false; }
    }
    if (tokenIn === "USDT") {
      try { return usdtAllowance < parseToken(amountIn, 6); } catch { return false; }
    }
    return false;
  };

  const handleApprove = async () => {
    setApproveTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      let appTx;
      if (tokenIn === "FAN") {
        const fan = getFanTokenContract(CONTRACT_ADDRESSES.fanToken, signer);
        appTx = await fan.approve(CONTRACT_ADDRESSES.demoSwap, ethers.MaxUint256);
      } else {
        const usdt = getMockUsdtContract(signer);
        appTx = await usdt.approve(CONTRACT_ADDRESSES.demoSwap, ethers.MaxUint256);
      }
      await appTx.wait();
      setApproveTx({ status: "success", hash: appTx.hash, message: "Approved." });
      await loadInfo();
    } catch (err) {
      setApproveTx({ status: "error", message: parseTxError(err) });
    }
  };

  const handleSwap = async () => {
    if (!amountIn || parseFloat(amountIn) <= 0) return;
    setTx({ status: "pending" });
    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const swap     = getDemoSwapContract(signer);
      let swapTx;

      if (tokenIn === "WIRE" && tokenOut === "FAN") {
        const value = ethers.parseEther(amountIn);
        swapTx = await swap.swapWireForFan({ value });
      } else if (tokenIn === "FAN" && tokenOut === "WIRE") {
        swapTx = await swap.swapFanForWire(parseToken(amountIn));
      } else if (tokenIn === "USDT" && tokenOut === "FAN") {
        swapTx = await swap.swapUsdtForFan(parseToken(amountIn, 6));
      } else if (tokenIn === "FAN" && tokenOut === "USDT") {
        swapTx = await swap.swapFanForUsdt(parseToken(amountIn));
      } else {
        throw new Error("This swap pair is not directly supported. Try swapping via FAN as intermediary.");
      }

      await swapTx.wait();
      setTx({ status: "success", hash: swapTx.hash, message: `Swapped ${amountIn} ${tokenIn} → ~${amountOut} ${tokenOut}` });
      setAmountIn("");
      await loadInfo();
    } catch (err) {
      setTx({ status: "error", message: parseTxError(err) });
    }
  };

  const getBalance = (token: TokenIn | TokenOut): string => {
    if (token === "WIRE") return `${formatToken(balances.wire)} WIRE`;
    if (token === "FAN")  return `${formatToken(balances.fan)} BABAR`;
    return `${formatToken(balances.usdt, 6)} dUSDT`;
  };

  const directPair = (tokenIn === "WIRE" && tokenOut === "FAN") ||
                     (tokenIn === "FAN"  && tokenOut === "WIRE") ||
                     (tokenIn === "USDT" && tokenOut === "FAN")  ||
                     (tokenIn === "FAN"  && tokenOut === "USDT");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-black text-white">Swap Tokens</h1>
        <p className="text-slate-400 mt-1 text-sm">
          Fixed-rate demo DEX. Swap WIRE, BABAR fan tokens, and dUSDT.
        </p>
      </div>

      {!core && (
        <div className="card border-yellow-700 bg-yellow-950/30 text-yellow-300 text-sm">
          Core contracts not deployed yet.
        </div>
      )}

      {core && !p2 && (
        <div className="card border-yellow-700 bg-yellow-950/30 text-yellow-300 text-sm">
          Swap contract not deployed yet. Run <code className="bg-slate-800 px-1 rounded">npm run deploy:new</code>.
        </div>
      )}

      {/* Rates */}
      <div className="grid grid-cols-2 gap-4">
        <div className="card text-center">
          <p className="text-xs text-slate-500 uppercase tracking-wider">Rate</p>
          <p className="text-white font-bold mt-1">1 WIRE = 1,000 BABAR</p>
        </div>
        <div className="card text-center">
          <p className="text-xs text-slate-500 uppercase tracking-wider">Rate</p>
          <p className="text-white font-bold mt-1">1 dUSDT = 100 BABAR</p>
        </div>
      </div>

      {/* Liquidity */}
      <div className="card space-y-2">
        <h2 className="font-bold text-white text-sm">DEX Liquidity</h2>
        <div className="grid grid-cols-3 gap-3 text-sm">
          <div className="bg-slate-800 rounded-lg px-3 py-2">
            <p className="text-xs text-slate-500">WIRE Reserve</p>
            <p className="font-semibold text-blue-400">{loading ? "…" : `${formatToken(liquidity.wireReserve)} WIRE`}</p>
          </div>
          <div className="bg-slate-800 rounded-lg px-3 py-2">
            <p className="text-xs text-slate-500">FAN Reserve</p>
            <p className="font-semibold text-green-400">{loading ? "…" : `${formatToken(liquidity.fanReserve)} BABAR`}</p>
          </div>
          <div className="bg-slate-800 rounded-lg px-3 py-2">
            <p className="text-xs text-slate-500">dUSDT Reserve</p>
            <p className="font-semibold text-yellow-400">{loading ? "…" : `${formatToken(liquidity.usdtReserve, 6)} dUSDT`}</p>
          </div>
        </div>
      </div>

      {/* Swap box */}
      <div className="card space-y-4 max-w-lg">
        {/* From */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-sm text-slate-400">You Send</label>
            {address && <span className="text-xs text-slate-500">Balance: {getBalance(tokenIn)}</span>}
          </div>
          <div className="flex gap-2">
            <input
              className="input flex-1"
              type="number"
              placeholder="0.0"
              min="0"
              value={amountIn}
              onChange={(e) => { setAmountIn(e.target.value); setTx(IDLE); setApproveTx(IDLE); }}
            />
            <select
              className="select w-32"
              value={tokenIn}
              onChange={(e) => { setTokenIn(e.target.value as TokenIn); setTx(IDLE); setApproveTx(IDLE); }}
            >
              <option value="WIRE">WIRE</option>
              <option value="FAN">BABAR</option>
              <option value="USDT">dUSDT</option>
            </select>
          </div>
        </div>

        {/* Arrow */}
        <div className="flex items-center justify-center">
          <button
            className="text-slate-400 hover:text-white transition-colors text-xl"
            onClick={() => {
              const prev = tokenIn;
              setTokenIn(tokenOut as TokenIn);
              setTokenOut(prev as TokenOut);
              setAmountIn("");
              setTx(IDLE);
              setApproveTx(IDLE);
            }}
          >
            ⇅
          </button>
        </div>

        {/* To */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-sm text-slate-400">You Receive (estimate)</label>
            {address && <span className="text-xs text-slate-500">Balance: {getBalance(tokenOut)}</span>}
          </div>
          <div className="flex gap-2">
            <div className="input flex-1 bg-slate-700 text-slate-300 cursor-not-allowed">
              {amountOut || "0.0"}
            </div>
            <select
              className="select w-32"
              value={tokenOut}
              onChange={(e) => { setTokenOut(e.target.value as TokenOut); setTx(IDLE); setApproveTx(IDLE); }}
            >
              <option value="WIRE">WIRE</option>
              <option value="FAN">BABAR</option>
              <option value="USDT">dUSDT</option>
            </select>
          </div>
        </div>

        {tokenIn === tokenOut && (
          <p className="text-xs text-red-400">Select different tokens to swap.</p>
        )}

        {!directPair && tokenIn !== tokenOut && (
          <p className="text-xs text-yellow-400">
            WIRE ↔ dUSDT is not a direct pair. Swap via BABAR as an intermediary (two steps).
          </p>
        )}

        {/* Action */}
        {!address ? (
          <p className="text-sm text-slate-500 text-center">Connect wallet to swap.</p>
        ) : needsApproval() ? (
          <>
            <button
              onClick={handleApprove}
              disabled={!p2 || approveTx.status === "pending"}
              className="btn-secondary w-full"
            >
              {approveTx.status === "pending" ? <><span className="spinner" /> Approving…</> : `Approve ${tokenIn === "FAN" ? "BABAR" : "dUSDT"} First`}
            </button>
            <TxStatus tx={approveTx} />
          </>
        ) : (
          <>
            <button
              onClick={handleSwap}
              disabled={!p2 || !amountIn || parseFloat(amountIn) <= 0 || tokenIn === tokenOut || !directPair || tx.status === "pending"}
              className="btn-primary w-full"
            >
              {tx.status === "pending" ? <><span className="spinner" /> Swapping…</> : "Swap"}
            </button>
            <TxStatus tx={tx} />
          </>
        )}
      </div>
    </div>
  );
}
