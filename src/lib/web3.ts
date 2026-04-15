import { BrowserProvider, JsonRpcProvider, Contract, ethers } from "ethers";
import { CHAIN_ID, RPC_URL, WIREFLUID } from "@/config/network";
import {
  FAN_TOKEN_ABI,
  FAN_STAKING_ABI,
  PREDICTION_MARKET_ABI,
  PERFORMANCE_REWARDS_ABI,
} from "@/lib/abis";
import { CONTRACT_ADDRESSES } from "@/config/contracts";

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on: (event: string, handler: (...args: unknown[]) => void) => void;
      removeListener: (event: string, handler: (...args: unknown[]) => void) => void;
      isMetaMask?: boolean;
      providers?: Array<{
        request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
        on: (event: string, handler: (...args: unknown[]) => void) => void;
        removeListener: (event: string, handler: (...args: unknown[]) => void) => void;
        isMetaMask?: boolean;
      }>;
    };
  }
}

// ─── Provider helpers ────────────────────────────────────────────────────────

export function getReadProvider(): JsonRpcProvider {
  return new JsonRpcProvider(RPC_URL, {
    chainId: CHAIN_ID,
    name: WIREFLUID.name,
  });
}

/** Returns the MetaMask provider specifically, even when multiple wallets are installed. */
export function getMetaMaskProvider() {
  if (typeof window === "undefined" || !window.ethereum) {
    throw new Error("MetaMask not detected. Please install MetaMask.");
  }
  // Multiple wallets installed (e.g. MetaMask + OKX) — find MetaMask specifically
  if (window.ethereum.providers) {
    const mm = window.ethereum.providers.find((p) => p.isMetaMask);
    if (mm) return mm;
  }
  if (!window.ethereum.isMetaMask) {
    throw new Error("MetaMask not detected. Please install MetaMask.");
  }
  return window.ethereum;
}

export async function getWriteProvider(): Promise<BrowserProvider> {
  return new BrowserProvider(getMetaMaskProvider());
}

// ─── Network helpers ─────────────────────────────────────────────────────────

export async function switchToWireFluid(): Promise<void> {
  const provider = getMetaMaskProvider();

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: WIREFLUID.chainIdHex }],
    });
  } catch (err: unknown) {
    // Chain not added — add it
    if ((err as { code?: number }).code === 4902) {
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId:           WIREFLUID.chainIdHex,
            chainName:         WIREFLUID.name,
            nativeCurrency: {
              name:     WIREFLUID.currencyName,
              symbol:   WIREFLUID.currencySymbol,
              decimals: WIREFLUID.currencyDecimals,
            },
            rpcUrls:            [WIREFLUID.rpcUrl],
            blockExplorerUrls:  [WIREFLUID.explorerUrl],
          },
        ],
      });
    } else {
      throw err;
    }
  }
}

export async function requestAccounts(): Promise<string[]> {
  const provider = getMetaMaskProvider();
  const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
  return accounts;
}

export async function getChainId(): Promise<number> {
  try {
    const provider = getMetaMaskProvider();
    const chainIdHex = (await provider.request({ method: "eth_chainId" })) as string;
    return parseInt(chainIdHex, 16);
  } catch {
    return 0;
  }
}

export function isCorrectNetwork(chainId: number): boolean {
  return chainId === CHAIN_ID;
}

// ─── Contract factory ────────────────────────────────────────────────────────

export function getFanTokenContract(address: string, signer?: ethers.Signer) {
  const provider = signer ?? getReadProvider();
  return new Contract(address, FAN_TOKEN_ABI, provider);
}

export function getFanStakingContract(signer?: ethers.Signer) {
  const provider = signer ?? getReadProvider();
  return new Contract(CONTRACT_ADDRESSES.fanStaking, FAN_STAKING_ABI, provider);
}

export function getPredictionMarketContract(signer?: ethers.Signer) {
  const provider = signer ?? getReadProvider();
  return new Contract(CONTRACT_ADDRESSES.predictionMarket, PREDICTION_MARKET_ABI, provider);
}

export function getPerformanceRewardsContract(signer?: ethers.Signer) {
  const provider = signer ?? getReadProvider();
  return new Contract(CONTRACT_ADDRESSES.performanceRewards, PERFORMANCE_REWARDS_ABI, provider);
}

// ─── Formatting helpers ──────────────────────────────────────────────────────

export function formatToken(wei: bigint, decimals = 18, dp = 2): string {
  const val = Number(ethers.formatUnits(wei, decimals));
  return val.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: dp });
}

export function parseToken(amount: string, decimals = 18): bigint {
  return ethers.parseUnits(amount, decimals);
}

// ─── Tx error parser ────────────────────────────────────────────────────────

export function parseTxError(err: unknown): string {
  if (!err) return "Unknown error";
  const e = err as { code?: string | number; reason?: string; message?: string; shortMessage?: string };
  if (e.code === "ACTION_REJECTED" || e.code === 4001) return "Transaction rejected by user.";
  if (e.reason) return e.reason;
  if (e.shortMessage) return e.shortMessage;
  if (e.message) {
    // Try to extract revert reason
    const match = e.message.match(/revert with reason "(.+?)"/);
    if (match) return match[1];
    const match2 = e.message.match(/execution reverted: (.+?)(?:"|$)/);
    if (match2) return match2[1];
    return e.message.slice(0, 120);
  }
  return "Transaction failed.";
}
