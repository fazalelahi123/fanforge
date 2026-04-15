/**
 * Multi-wallet provider detection for FanForge.
 * Supports: MetaMask, OKX Wallet, Coinbase Wallet, and any injected EIP-1193 wallet.
 */

export interface WalletOption {
  id:          string;
  name:        string;
  icon:        string;          // inline SVG or emoji for dependency-free icons
  description: string;
  detect:      () => boolean;
  getProvider: () => EIP1193Provider | null;
}

export interface EIP1193Provider {
  request:        (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on:             (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener: (event: string, handler: (...args: unknown[]) => void) => void;
  isMetaMask?:    boolean;
  isOKExWallet?:  boolean;
  isCoinbaseWallet?: boolean;
}

declare global {
  interface Window {
    ethereum?:    EIP1193Provider & { providers?: EIP1193Provider[] };
    okxwallet?:   EIP1193Provider;
    coinbaseWalletExtension?: EIP1193Provider;
  }
}

// ─── MetaMask ────────────────────────────────────────────────────────────────

const metamaskOption: WalletOption = {
  id:   "metamask",
  name: "MetaMask",
  icon: `<svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect width="40" height="40" rx="8" fill="#F6851B"/>
    <path d="M32 8L22.5 15l1.8-4.3L32 8z" fill="#E2761B"/>
    <path d="M8 8l9.4 7.1L15.7 11 8 8z" fill="#E4761B"/>
    <path d="M28.8 26.8l-2.5 3.8 5.3 1.5 1.5-5.2-4.3-.1z" fill="#E4761B"/>
    <path d="M6.9 26.9l1.5 5.2 5.3-1.5-2.5-3.8-4.3.1z" fill="#E4761B"/>
    <path d="M13.4 19.5l-1.5 2.2 5.2.2-.2-5.6-3.5 3.2z" fill="#E4761B"/>
    <path d="M26.6 19.5l-3.6-3.3-.1 5.7 5.2-.2-1.5-2.2z" fill="#E4761B"/>
    <path d="M13.7 30.6l3.1-1.5-2.7-2.1-.4 3.6z" fill="#E4761B"/>
    <path d="M23.2 29.1l3.1 1.5-.4-3.6-2.7 2.1z" fill="#E4761B"/>
  </svg>`,
  description: "Most popular Ethereum wallet",
  detect: () => {
    if (typeof window === "undefined") return false;
    if (window.okxwallet && !window.ethereum?.isMetaMask) return false;
    return !!(window.ethereum?.isMetaMask);
  },
  getProvider: () => {
    if (typeof window === "undefined") return null;
    // If multiple providers injected, find MetaMask
    if (window.ethereum?.providers) {
      return window.ethereum.providers.find((p) => p.isMetaMask) ?? null;
    }
    return window.ethereum?.isMetaMask ? window.ethereum : null;
  },
};

// ─── OKX Wallet ──────────────────────────────────────────────────────────────

const okxOption: WalletOption = {
  id:   "okx",
  name: "OKX Wallet",
  icon: `<svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect width="40" height="40" rx="8" fill="#000000"/>
    <rect x="8" y="16" width="8" height="8" fill="white"/>
    <rect x="16" y="8" width="8" height="8" fill="white"/>
    <rect x="24" y="16" width="8" height="8" fill="white"/>
    <rect x="16" y="24" width="8" height="8" fill="white"/>
  </svg>`,
  description: "OKX Web3 Wallet — popular in Asia",
  detect: () => {
    if (typeof window === "undefined") return false;
    return !!(window.okxwallet);
  },
  getProvider: () => {
    if (typeof window === "undefined") return null;
    return window.okxwallet ?? null;
  },
};

// ─── Coinbase Wallet ─────────────────────────────────────────────────────────

const coinbaseOption: WalletOption = {
  id:   "coinbase",
  name: "Coinbase Wallet",
  icon: `<svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect width="40" height="40" rx="8" fill="#0052FF"/>
    <circle cx="20" cy="20" r="10" fill="white"/>
    <rect x="15" y="17" width="10" height="6" rx="3" fill="#0052FF"/>
  </svg>`,
  description: "Coinbase's self-custody wallet",
  detect: () => {
    if (typeof window === "undefined") return false;
    if (window.coinbaseWalletExtension) return true;
    // Also detects when Coinbase injects into window.ethereum
    if (window.ethereum?.providers) {
      return window.ethereum.providers.some((p) => p.isCoinbaseWallet);
    }
    return !!(window.ethereum?.isCoinbaseWallet);
  },
  getProvider: () => {
    if (typeof window === "undefined") return null;
    if (window.coinbaseWalletExtension) return window.coinbaseWalletExtension;
    if (window.ethereum?.providers) {
      return window.ethereum.providers.find((p) => p.isCoinbaseWallet) ?? null;
    }
    return window.ethereum?.isCoinbaseWallet ? window.ethereum : null;
  },
};

// ─── Generic Injected Wallet (fallback) ─────────────────────────────────────

const injectedOption: WalletOption = {
  id:   "injected",
  name: "Browser Wallet",
  icon: `<svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect width="40" height="40" rx="8" fill="#374151"/>
    <path d="M10 14h20v14a2 2 0 01-2 2H12a2 2 0 01-2-2V14z" stroke="white" stroke-width="2" fill="none"/>
    <path d="M10 14l10-6 10 6" stroke="white" stroke-width="2" fill="none"/>
    <circle cx="20" cy="21" r="3" fill="white"/>
  </svg>`,
  description: "Any other injected EIP-1193 wallet",
  detect: () => {
    if (typeof window === "undefined") return false;
    return !!(window.ethereum) &&
      !window.ethereum.isMetaMask &&
      !window.ethereum.isCoinbaseWallet &&
      !(window.okxwallet);
  },
  getProvider: () => {
    if (typeof window === "undefined") return null;
    return window.ethereum ?? null;
  },
};

// ─── All wallet options in priority order ────────────────────────────────────

export const ALL_WALLETS: WalletOption[] = [
  metamaskOption,
  okxOption,
  coinbaseOption,
  injectedOption,
];

/**
 * Returns only the wallets that are currently detected/installed.
 * Always returns at least the injected fallback if window.ethereum exists.
 */
export function getDetectedWallets(): WalletOption[] {
  return ALL_WALLETS.filter((w) => w.detect());
}

/**
 * Returns all wallet options regardless of detection,
 * so users can see what wallets are supported even if not installed.
 */
export function getAllWalletsWithStatus(): Array<WalletOption & { installed: boolean }> {
  return ALL_WALLETS.map((w) => ({ ...w, installed: w.detect() }));
}
