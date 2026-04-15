export const WIREFLUID = {
  chainId:         92533,
  chainIdHex:      "0x169A5",
  name:            "WireFluid",
  rpcUrl:          "https://evm.wirefluid.com",
  explorerUrl:     "https://wirefluidscan.com",
  currencySymbol:  "WIRE",
  currencyName:    "WireFluid",
  currencyDecimals: 18,
};

// Respect runtime env overrides but fall back to constants above
export const CHAIN_ID      = Number(process.env.NEXT_PUBLIC_CHAIN_ID)      || WIREFLUID.chainId;
export const RPC_URL       = process.env.NEXT_PUBLIC_RPC_URL               || WIREFLUID.rpcUrl;
export const EXPLORER_URL  = process.env.NEXT_PUBLIC_EXPLORER_URL          || WIREFLUID.explorerUrl;
export const NETWORK_NAME  = process.env.NEXT_PUBLIC_NETWORK_NAME          || WIREFLUID.name;

export function explorerTxLink(hash: string): string {
  return `${EXPLORER_URL}/tx/${hash}`;
}

export function explorerAddressLink(addr: string): string {
  return `${EXPLORER_URL}/address/${addr}`;
}

export function shortAddress(addr: string): string {
  if (!addr || addr.length < 10) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function shortHash(hash: string): string {
  if (!hash || hash.length < 10) return hash;
  return `${hash.slice(0, 10)}…${hash.slice(-6)}`;
}
