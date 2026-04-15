/**
 * Contract addresses loaded from environment variables.
 * These are set by deploy.js automatically into frontend/.env.local
 */
export const CONTRACT_ADDRESSES = {
  fanToken:           process.env.NEXT_PUBLIC_FAN_TOKEN_ADDRESS           || "",
  fanStaking:         process.env.NEXT_PUBLIC_FAN_STAKING_ADDRESS         || "",
  predictionMarket:   process.env.NEXT_PUBLIC_PREDICTION_MARKET_ADDRESS   || "",
  performanceRewards: process.env.NEXT_PUBLIC_PERFORMANCE_REWARDS_ADDRESS || "",
  // Phase 2 — faucets & swap
  mockUsdt:           process.env.NEXT_PUBLIC_MOCK_USDT_ADDRESS           || "",
  wireFaucet:         process.env.NEXT_PUBLIC_WIRE_FAUCET_ADDRESS         || "",
  fanTokenFaucet:     process.env.NEXT_PUBLIC_FAN_TOKEN_FAUCET_ADDRESS    || "",
  demoSwap:           process.env.NEXT_PUBLIC_DEMO_SWAP_ADDRESS           || "",
} as const;

/** Core contracts that must be deployed for most features */
const CORE_CONTRACTS = ["fanToken", "fanStaking", "predictionMarket", "performanceRewards"] as const;

export function isDeployed(): boolean {
  return CORE_CONTRACTS.every(
    (key) => {
      const addr = CONTRACT_ADDRESSES[key];
      return addr && addr !== "0x0000000000000000000000000000000000000000";
    }
  );
}

export function isPhase2Deployed(): boolean {
  return ["mockUsdt", "wireFaucet", "fanTokenFaucet", "demoSwap"].every(
    (key) => {
      const addr = CONTRACT_ADDRESSES[key as keyof typeof CONTRACT_ADDRESSES];
      return addr && addr !== "0x0000000000000000000000000000000000000000";
    }
  );
}

export function getMissingContracts(): string[] {
  return CORE_CONTRACTS
    .filter((key) => {
      const addr = CONTRACT_ADDRESSES[key];
      return !addr || addr === "0x0000000000000000000000000000000000000000";
    });
}
