/**
 * Contract addresses loaded from environment variables.
 * These are set by deploy.js automatically into frontend/.env.local
 */
export const CONTRACT_ADDRESSES = {
  fanToken:           process.env.NEXT_PUBLIC_FAN_TOKEN_ADDRESS           || "",
  fanStaking:         process.env.NEXT_PUBLIC_FAN_STAKING_ADDRESS         || "",
  predictionMarket:   process.env.NEXT_PUBLIC_PREDICTION_MARKET_ADDRESS   || "",
  performanceRewards: process.env.NEXT_PUBLIC_PERFORMANCE_REWARDS_ADDRESS || "",
} as const;

export function isDeployed(): boolean {
  return Object.values(CONTRACT_ADDRESSES).every(
    (addr) => addr && addr !== "0x0000000000000000000000000000000000000000"
  );
}

export function getMissingContracts(): string[] {
  return Object.entries(CONTRACT_ADDRESSES)
    .filter(([, addr]) => !addr || addr === "0x0000000000000000000000000000000000000000")
    .map(([name]) => name);
}
