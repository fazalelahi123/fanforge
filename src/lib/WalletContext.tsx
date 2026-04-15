"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import {
  requestAccounts,
  getChainId,
  getMetaMaskProvider,
  switchToWireFluid,
  isCorrectNetwork,
  parseTxError,
} from "@/lib/web3";
import { CHAIN_ID } from "@/config/network";

interface WalletState {
  address:          string | null;
  chainId:          number;
  isConnected:      boolean;
  isCorrectChain:   boolean;
  isConnecting:     boolean;
  connectStep:      "idle" | "connecting" | "signing";
  error:            string | null;
  connect:          () => Promise<void>;
  switchNetwork:    () => Promise<void>;
  disconnect:       () => void;
}

const WalletContext = createContext<WalletState>({
  address:        null,
  chainId:        0,
  isConnected:    false,
  isCorrectChain: false,
  isConnecting:   false,
  connectStep:    "idle",
  error:          null,
  connect:        async () => {},
  switchNetwork:  async () => {},
  disconnect:     () => {},
});

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address,       setAddress]       = useState<string | null>(null);
  const [chainId,       setChainId]       = useState<number>(0);
  const [isConnecting,  setIsConnecting]  = useState(false);
  const [connectStep,   setConnectStep]   = useState<"idle" | "connecting" | "signing">("idle");
  const [error,         setError]         = useState<string | null>(null);

  const isConnected    = !!address;
  const isCorrectChain = chainId === CHAIN_ID;

  const refreshChainId = useCallback(async () => {
    const cid = await getChainId();
    setChainId(cid);
  }, []);

  const connect = useCallback(async () => {
    setError(null);
    setIsConnecting(true);
    setConnectStep("connecting");
    try {
      // Step 1 — request account access via MetaMask (popup 1)
      const accounts = await requestAccounts();
      if (accounts.length === 0) throw new Error("No accounts returned");

      // Step 2 — request ownership signature via MetaMask (popup 2)
      setConnectStep("signing");
      const message =
        `Welcome to FanForge!\n\n` +
        `Sign this message to verify you own this wallet.\n\n` +
        `Address: ${accounts[0]}\n` +
        `Timestamp: ${Date.now()}`;
      const mm = getMetaMaskProvider();
      await mm.request({
        method: "personal_sign",
        params: [message, accounts[0]],
      });

      setAddress(accounts[0]);
      await refreshChainId();
    } catch (err) {
      setError(parseTxError(err));
    } finally {
      setIsConnecting(false);
      setConnectStep("idle");
    }
  }, [refreshChainId]);

  const switchNetwork = useCallback(async () => {
    setError(null);
    try {
      await switchToWireFluid();
      await refreshChainId();
    } catch (err) {
      setError(parseTxError(err));
    }
  }, [refreshChainId]);

  const disconnect = useCallback(() => {
    setAddress(null);
    setChainId(0);
    setError(null);
  }, []);

  // Listen for MetaMask events
  useEffect(() => {
    if (typeof window === "undefined" || !window.ethereum) return;

    const handleAccountsChanged = (accounts: unknown) => {
      const accs = accounts as string[];
      if (!accs || accs.length === 0) {
        setAddress(null);
      } else {
        setAddress(accs[0]);
      }
    };

    const handleChainChanged = (chainIdHex: unknown) => {
      setChainId(parseInt(chainIdHex as string, 16));
    };

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged",    handleChainChanged);

    // Auto-connect if already connected (silent — no MetaMask popup)
    try {
      const mm = getMetaMaskProvider();
      getChainId().then(setChainId).catch(() => {});
      (mm.request({ method: "eth_accounts" }) as Promise<string[]>)
        .then((accs) => { if (accs.length > 0) setAddress(accs[0]); })
        .catch(() => {});
    } catch { /* MetaMask not available */ }

    return () => {
      window.ethereum?.removeListener("accountsChanged", handleAccountsChanged);
      window.ethereum?.removeListener("chainChanged",    handleChainChanged);
    };
  }, []);

  return (
    <WalletContext.Provider
      value={{
        address,
        chainId,
        isConnected,
        isCorrectChain,
        isConnecting,
        connectStep,
        error,
        connect,
        switchNetwork,
        disconnect,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletState {
  return useContext(WalletContext);
}
