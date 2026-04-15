import { explorerAddressLink, explorerTxLink, shortAddress, shortHash } from "@/config/network";

interface AddressProps {
  address: string;
  label?: string;
  className?: string;
}

export function ExplorerAddressLink({ address, label, className = "" }: AddressProps) {
  return (
    <a
      href={explorerAddressLink(address)}
      target="_blank"
      rel="noreferrer"
      className={`font-mono text-blue-400 hover:underline text-sm ${className}`}
    >
      {label ?? shortAddress(address)}
    </a>
  );
}

interface TxProps {
  hash: string;
  label?: string;
  className?: string;
}

export function ExplorerTxLink({ hash, label, className = "" }: TxProps) {
  return (
    <a
      href={explorerTxLink(hash)}
      target="_blank"
      rel="noreferrer"
      className={`font-mono text-blue-400 hover:underline text-sm ${className}`}
    >
      {label ?? shortHash(hash)}
    </a>
  );
}
