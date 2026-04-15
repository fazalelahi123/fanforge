"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import { ethers } from "ethers";
import {
  getProvider,
  getChainId,
  switchToWireFluid,
  isCorrectNetwork,
  parseTxError,
  isMetaMaskInstalled,
  isOKXInstalled,
  WalletType,
} from "@/lib/web3";
import { CHAIN_ID } from "@/config/network";

export type ConnectStep = "idle" | "connecting" | "signing";

interface WalletState {
  address:        string | null;
  chainId:        number;
  walletType:     WalletType | null;
  isConnected:    boolean;
  isCorrectChain: boolean;
  isConnecting:   boolean;
  connectStep:    ConnectStep;
  error:          string | null;
  showModal:      boolean;
  openModal:      () => void;
  closeModal:     () => void;
  connectWith:    (wallet: WalletType) => Promise<void>;
  switchNetwork:  () => Promise<void>;
  disconnect:     () => void;
}

const WalletContext = createContext<WalletState>({
  address:        null,
  chainId:        0,
  walletType:     null,
  isConnected:    false,
  isCorrectChain: false,
  isConnecting:   false,
  connectStep:    "idle",
  error:          null,
  showModal:      false,
  openModal:      () => {},
  closeModal:     () => {},
  connectWith:    async () => {},
  switchNetwork:  async () => {},
  disconnect:     () => {},
});

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address,      setAddress]      = useState<string | null>(null);
  const [chainId,      setChainId]      = useState<number>(0);
  const [walletType,   setWalletType]   = useState<WalletType | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectStep,  setConnectStep]  = useState<ConnectStep>("idle");
  const [error,        setError]        = useState<string | null>(null);
  const [showModal,    setShowModal]    = useState(false);

  const isConnected    = !!address;
  const isCorrectChain = chainId === CHAIN_ID;

  const openModal  = useCallback(() => { setError(null); setShowModal(true); }, []);
  const closeModal = useCallback(() => setShowModal(false), []);

  const connectWith = useCallback(async (wallet: WalletType) => {
    setShowModal(false);
    setError(null);
    setIsConnecting(true);
    setConnectStep("connecting");
    try {
      const provider = getProvider(wallet);

      // Step 1 — account access (wallet popup 1)
      const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
      if (!accounts || accounts.length === 0) throw new Error("No accounts returned");

      // Step 2 — ownership signature (wallet popup 2)
      setConnectStep("signing");
      const message =
        `Welcome to FanForge!\n\n` +
        `Sign to verify you own this wallet.\n\n` +
        `Address: ${accounts[0]}\n` +
        `Timestamp: ${Date.now()}`;
      const msgHex = ethers.hexlify(ethers.toUtf8Bytes(message));
      await provider.request({ method: "personal_sign", params: [msgHex, accounts[0]] });

      // Commit state
      setAddress(accounts[0]);
      setWalletType(wallet);
      const cid = await getChainId(wallet);
      setChainId(cid);
    } catch (err) {
      setError(parseTxError(err));
    } finally {
      setIsConnecting(false);
      setConnectStep("idle");
    }
  }, []);

  const switchNetwork = useCallback(async () => {
    if (!walletType) return;
    setError(null);
    try {
      await switchToWireFluid(walletType);
      const cid = await getChainId(walletType);
      setChainId(cid);
    } catch (err) {
      setError(parseTxError(err));
    }
  }, [walletType]);

  const disconnect = useCallback(() => {
    setAddress(null);
    setChainId(0);
    setWalletType(null);
    setError(null);
  }, []);

  // Auto-reconnect on page load (silent — no popup)
  useEffect(() => {
    if (typeof window === "undefined") return;

    async function tryAutoConnect(wallet: WalletType) {
      try {
        const provider = getProvider(wallet);
        const accounts = (await provider.request({ method: "eth_accounts" })) as string[];
        if (accounts && accounts.length > 0) {
          setAddress(accounts[0]);
          setWalletType(wallet);
          const cid = await getChainId(wallet);
          setChainId(cid);
          return true;
        }
      } catch { /* wallet not available */ }
      return false;
    }

    // Try previously-used wallet order: MetaMask first, then OKX
    (async () => {
      if (isMetaMaskInstalled()) {
        const ok = await tryAutoConnect("metamask");
        if (ok) return;
      }
      if (isOKXInstalled()) {
        await tryAutoConnect("okx");
      }
    })();
  }, []);

  // Listen for wallet events (chainChanged, accountsChanged)
  useEffect(() => {
    if (typeof window === "undefined" || !walletType) return;
    try {
      const provider = getProvider(walletType);

      const handleAccounts = (raw: unknown) => {
        const accs = raw as string[];
        if (!accs || accs.length === 0) disconnect();
        else setAddress(accs[0]);
      };
      const handleChain = (hex: unknown) => {
        setChainId(parseInt(hex as string, 16));
      };

      provider.on("accountsChanged", handleAccounts);
      provider.on("chainChanged", handleChain);
      return () => {
        provider.removeListener("accountsChanged", handleAccounts);
        provider.removeListener("chainChanged", handleChain);
      };
    } catch { /* provider gone */ }
  }, [walletType, disconnect]);

  return (
    <WalletContext.Provider value={{
      address, chainId, walletType,
      isConnected, isCorrectChain,
      isConnecting, connectStep,
      error, showModal,
      openModal, closeModal, connectWith,
      switchNetwork, disconnect,
    }}>
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletState {
  return useContext(WalletContext);
}
