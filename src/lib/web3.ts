import { BrowserProvider, JsonRpcProvider, Contract, ethers } from "ethers";
import { CHAIN_ID, RPC_URL, WIREFLUID } from "@/config/network";
import {
  FAN_TOKEN_ABI,
  FAN_STAKING_ABI,
  PREDICTION_MARKET_ABI,
  PERFORMANCE_REWARDS_ABI,
  MOCK_USDT_ABI,
  WIRE_FAUCET_ABI,
  FAN_TOKEN_FAUCET_ABI,
  DEMO_SWAP_ABI,
} from "@/lib/abis";
import { CONTRACT_ADDRESSES } from "@/config/contracts";

// ─── EIP-1193 provider type ───────────────────────────────────────────────────

export interface EIP1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener: (event: string, handler: (...args: unknown[]) => void) => void;
  isMetaMask?: boolean;
  isOKXWallet?: boolean;
}

declare global {
  interface Window {
    ethereum?: EIP1193Provider & { providers?: EIP1193Provider[] };
    okxwallet?: EIP1193Provider;
  }
}

// ─── Wallet detection ────────────────────────────────────────────────────────

export type WalletType = "metamask" | "okx";

export function isMetaMaskInstalled(): boolean {
  if (typeof window === "undefined") return false;
  if (window.ethereum?.providers?.some((p) => p.isMetaMask && !p.isOKXWallet)) return true;
  return !!(window.ethereum?.isMetaMask && !window.ethereum?.isOKXWallet);
}

export function isOKXInstalled(): boolean {
  if (typeof window === "undefined") return false;
  if (window.okxwallet) return true;
  if (window.ethereum?.providers?.some((p) => p.isOKXWallet)) return true;
  return !!(window.ethereum?.isOKXWallet);
}

export function getProvider(wallet: WalletType): EIP1193Provider {
  if (typeof window === "undefined") throw new Error("Not in browser");

  if (wallet === "metamask") {
    // Prefer providers array (multiple wallets installed)
    const mm = window.ethereum?.providers?.find((p) => p.isMetaMask && !p.isOKXWallet);
    if (mm) return mm;
    if (window.ethereum?.isMetaMask && !window.ethereum?.isOKXWallet) return window.ethereum;
    throw new Error("MetaMask not installed. Please install MetaMask.");
  }

  // OKX: prefer its own namespace first
  if (window.okxwallet) return window.okxwallet;
  const okx = window.ethereum?.providers?.find((p) => p.isOKXWallet);
  if (okx) return okx;
  if (window.ethereum?.isOKXWallet) return window.ethereum;
  throw new Error("OKX Wallet not installed. Please install OKX Wallet.");
}

// ─── Provider helpers ────────────────────────────────────────────────────────

export function getReadProvider(): JsonRpcProvider {
  return new JsonRpcProvider(RPC_URL, { chainId: CHAIN_ID, name: WIREFLUID.name });
}

export async function getWriteProvider(wallet?: WalletType): Promise<BrowserProvider> {
  if (wallet) return new BrowserProvider(getProvider(wallet));
  // Auto-detect: try MetaMask then OKX
  if (isMetaMaskInstalled()) return new BrowserProvider(getProvider("metamask"));
  if (isOKXInstalled())      return new BrowserProvider(getProvider("okx"));
  throw new Error("No wallet detected. Please install MetaMask or OKX Wallet.");
}

// ─── Network helpers ─────────────────────────────────────────────────────────

export async function switchToWireFluid(wallet: WalletType): Promise<void> {
  const provider = getProvider(wallet);
  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: WIREFLUID.chainIdHex }],
    });
  } catch (err: unknown) {
    if ((err as { code?: number }).code === 4902) {
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId:          WIREFLUID.chainIdHex,
          chainName:        WIREFLUID.name,
          nativeCurrency: {
            name:     WIREFLUID.currencyName,
            symbol:   WIREFLUID.currencySymbol,
            decimals: WIREFLUID.currencyDecimals,
          },
          rpcUrls:           [WIREFLUID.rpcUrl],
          blockExplorerUrls: [WIREFLUID.explorerUrl],
        }],
      });
    } else {
      throw err;
    }
  }
}

export async function getChainId(wallet: WalletType): Promise<number> {
  try {
    const chainIdHex = (await getProvider(wallet).request({ method: "eth_chainId" })) as string;
    return parseInt(chainIdHex, 16);
  } catch {
    return 0;
  }
}

export function isCorrectNetwork(chainId: number): boolean {
  return chainId === CHAIN_ID;
}

// ─── Contract factory ────────────────────────────────────────────────────────

function requireAddress(addr: string, name: string): string {
  if (!addr || addr === "0x0000000000000000000000000000000000000000") {
    throw new Error(`${name} contract not deployed. Set the address in environment variables.`);
  }
  return addr;
}

export function getFanTokenContract(address: string, signer?: ethers.Signer) {
  return new Contract(requireAddress(address, "FanToken"), FAN_TOKEN_ABI, signer ?? getReadProvider());
}

export function getFanStakingContract(signer?: ethers.Signer) {
  return new Contract(requireAddress(CONTRACT_ADDRESSES.fanStaking, "FanStaking"), FAN_STAKING_ABI, signer ?? getReadProvider());
}

export function getPredictionMarketContract(signer?: ethers.Signer) {
  return new Contract(requireAddress(CONTRACT_ADDRESSES.predictionMarket, "PredictionMarket"), PREDICTION_MARKET_ABI, signer ?? getReadProvider());
}

export function getPerformanceRewardsContract(signer?: ethers.Signer) {
  return new Contract(requireAddress(CONTRACT_ADDRESSES.performanceRewards, "PerformanceRewards"), PERFORMANCE_REWARDS_ABI, signer ?? getReadProvider());
}

export function getMockUsdtContract(signer?: ethers.Signer) {
  return new Contract(requireAddress(CONTRACT_ADDRESSES.mockUsdt, "MockUSDT"), MOCK_USDT_ABI, signer ?? getReadProvider());
}

export function getWireFaucetContract(signer?: ethers.Signer) {
  return new Contract(requireAddress(CONTRACT_ADDRESSES.wireFaucet, "WireFaucet"), WIRE_FAUCET_ABI, signer ?? getReadProvider());
}

export function getFanTokenFaucetContract(signer?: ethers.Signer) {
  return new Contract(requireAddress(CONTRACT_ADDRESSES.fanTokenFaucet, "FanTokenFaucet"), FAN_TOKEN_FAUCET_ABI, signer ?? getReadProvider());
}

export function getDemoSwapContract(signer?: ethers.Signer) {
  return new Contract(requireAddress(CONTRACT_ADDRESSES.demoSwap, "DemoSwap"), DEMO_SWAP_ABI, signer ?? getReadProvider());
}

// ─── Formatting helpers ──────────────────────────────────────────────────────

export function formatToken(wei: bigint, decimals = 18, dp = 2): string {
  const val = Number(ethers.formatUnits(wei, decimals));
  return val.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: dp });
}

export function parseToken(amount: string, decimals = 18): bigint {
  return ethers.parseUnits(amount, decimals);
}

// ─── Tx error parser ─────────────────────────────────────────────────────────

export function parseTxError(err: unknown): string {
  if (!err) return "Unknown error";
  const e = err as { code?: string | number; reason?: string; message?: string; shortMessage?: string; data?: string };

  if (e.code === "ACTION_REJECTED" || e.code === 4001) return "Transaction rejected by user.";
  if (e.reason) return e.reason;

  // Decode common OpenZeppelin v5 custom errors by 4-byte selector
  const data = e.data ?? (e as { error?: { data?: string } }).error?.data ?? "";
  if (typeof data === "string") {
    if (data.startsWith("0xe450d38c")) return "Insufficient token balance.";
    if (data.startsWith("0xfb8f41b2")) return "Insufficient token allowance — approve first.";
    if (data.startsWith("0x5274afe7")) return "Token transfer failed (SafeERC20).";
  }

  const msg = e.shortMessage ?? e.message ?? "";
  if (/insufficient.*balance/i.test(msg))  return "Insufficient token balance.";
  if (/insufficient.*allowance/i.test(msg)) return "Insufficient allowance — approve first.";
  if (/unknown custom error/i.test(msg))    return "Transaction failed — check you have enough tokens and approved the contract.";

  if (e.shortMessage) return e.shortMessage;
  if (e.message) {
    const match = e.message.match(/revert with reason "(.+?)"/);
    if (match) return match[1];
    const match2 = e.message.match(/execution reverted: (.+?)(?:"|$)/);
    if (match2) return match2[1];
    return e.message.slice(0, 120);
  }
  return "Transaction failed.";
}
