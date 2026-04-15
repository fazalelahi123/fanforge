"use client";

import { useEffect } from "react";
import { useWallet } from "@/lib/WalletContext";
import { isMetaMaskInstalled, isOKXInstalled } from "@/lib/web3";

export default function ConnectModal() {
  const { showModal, closeModal, connectWith, isConnecting, connectStep, error } = useWallet();

  // Close on Escape key
  useEffect(() => {
    if (!showModal) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") closeModal(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [showModal, closeModal]);

  if (!showModal) return null;

  const mmInstalled  = isMetaMaskInstalled();
  const okxInstalled = isOKXInstalled();

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}
    >
      <div className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <h2 className="font-bold text-white text-lg">Connect Wallet</h2>
          <button
            onClick={closeModal}
            className="text-slate-500 hover:text-white transition-colors text-xl leading-none"
          >
            ✕
          </button>
        </div>

        {/* Wallet options */}
        <div className="p-6 space-y-3">
          <p className="text-sm text-slate-400 mb-4">
            Choose your wallet. You'll approve two MetaMask prompts:
            <span className="text-white"> ① Account access</span> then
            <span className="text-white"> ② Sign to verify ownership</span>.
          </p>

          {/* MetaMask */}
          <button
            onClick={() => connectWith("metamask")}
            disabled={isConnecting || !mmInstalled}
            className="w-full flex items-center gap-4 px-5 py-4 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl border border-slate-700 hover:border-orange-500 transition-all group"
          >
            <img
              src="https://upload.wikimedia.org/wikipedia/commons/3/36/MetaMask_Fox.svg"
              alt="MetaMask"
              className="w-9 h-9"
            />
            <div className="text-left flex-1">
              <p className="font-semibold text-white group-hover:text-orange-400 transition-colors">
                MetaMask
                {connectStep === "connecting" && <span className="ml-2 text-xs text-orange-400 animate-pulse">Connecting…</span>}
                {connectStep === "signing"    && <span className="ml-2 text-xs text-orange-400 animate-pulse">Sign in MetaMask ↗</span>}
              </p>
              <p className="text-xs text-slate-500">
                {mmInstalled ? "Browser extension detected" : "Not installed"}
              </p>
            </div>
            <svg className="w-4 h-4 text-slate-600 group-hover:text-orange-400 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>

          {/* OKX Wallet */}
          <button
            onClick={() => connectWith("okx")}
            disabled={isConnecting || !okxInstalled}
            className="w-full flex items-center gap-4 px-5 py-4 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl border border-slate-700 hover:border-blue-500 transition-all group"
          >
            <div className="w-9 h-9 bg-black rounded-lg flex items-center justify-center text-white font-black text-sm">
              OKX
            </div>
            <div className="text-left flex-1">
              <p className="font-semibold text-white group-hover:text-blue-400 transition-colors">
                OKX Wallet
                {connectStep === "connecting" && <span className="ml-2 text-xs text-blue-400 animate-pulse">Connecting…</span>}
                {connectStep === "signing"    && <span className="ml-2 text-xs text-blue-400 animate-pulse">Sign in OKX ↗</span>}
              </p>
              <p className="text-xs text-slate-500">
                {okxInstalled ? "Browser extension detected" : "Not installed"}
              </p>
            </div>
            <svg className="w-4 h-4 text-slate-600 group-hover:text-blue-400 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>

          {/* Error */}
          {error && (
            <p className="text-xs text-red-400 bg-red-950/30 border border-red-800 rounded-lg px-3 py-2 mt-2">
              {error}
            </p>
          )}

          <p className="text-xs text-slate-600 text-center pt-1">
            FanForge uses WireFluid Network (Chain ID 92533)
          </p>
        </div>
      </div>
    </div>
  );
}
