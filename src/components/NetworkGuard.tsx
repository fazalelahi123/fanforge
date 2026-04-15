"use client";

import { useWallet } from "@/lib/WalletContext";
import { NETWORK_NAME } from "@/config/network";

interface Props {
  children: React.ReactNode;
}

export default function NetworkGuard({ children }: Props) {
  const { isConnected, isCorrectChain, isConnecting, openModal, switchNetwork } = useWallet();

  if (!isConnected) {
    return (
      <div className="card text-center py-16 space-y-4">
        <div className="text-4xl">🔒</div>
        <h2 className="text-xl font-bold text-white">Connect Your Wallet</h2>
        <p className="text-slate-400 text-sm">
          Connect MetaMask or OKX Wallet to WireFluid Network to use FanForge.
        </p>
        <button onClick={openModal} disabled={isConnecting} className="btn-primary mx-auto">
          {isConnecting ? <><span className="spinner" /> Connecting…</> : "Connect Wallet"}
        </button>
      </div>
    );
  }

  if (!isCorrectChain) {
    return (
      <div className="card text-center py-16 space-y-4">
        <div className="text-4xl">🔗</div>
        <h2 className="text-xl font-bold text-white">Wrong Network</h2>
        <p className="text-slate-400 text-sm">
          Please switch to <strong className="text-white">{NETWORK_NAME}</strong> to continue.
        </p>
        <button onClick={switchNetwork} className="btn-primary mx-auto">
          Switch to {NETWORK_NAME}
        </button>
      </div>
    );
  }

  return <>{children}</>;
}
