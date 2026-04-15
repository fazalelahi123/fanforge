"use client";

import { explorerTxLink, shortHash } from "@/config/network";

export type TxState =
  | { status: "idle" }
  | { status: "pending" }
  | { status: "success"; hash: string; message?: string }
  | { status: "error"; message: string };

export const IDLE: TxState = { status: "idle" };

interface Props {
  tx: TxState;
  className?: string;
}

export default function TxStatus({ tx, className = "" }: Props) {
  if (tx.status === "idle") return null;

  if (tx.status === "pending") {
    return (
      <div className={`flex items-center gap-2 text-sm text-yellow-300 ${className}`}>
        <span className="spinner" />
        <span>Waiting for transaction confirmation…</span>
      </div>
    );
  }

  if (tx.status === "success") {
    return (
      <div className={`space-y-1 ${className}`}>
        <div className="flex items-center gap-2 text-sm text-green-400">
          <span>✓</span>
          <span>{tx.message ?? "Transaction confirmed!"}</span>
        </div>
        {tx.hash && (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>Tx Hash:</span>
            <a
              href={explorerTxLink(tx.hash)}
              target="_blank"
              rel="noreferrer"
              className="font-mono text-blue-400 hover:underline"
            >
              {shortHash(tx.hash)}
            </a>
            <span className="text-slate-600">↗</span>
          </div>
        )}
      </div>
    );
  }

  // error
  return (
    <div className={`text-sm text-red-400 ${className}`}>
      <span>✗ {tx.message}</span>
    </div>
  );
}
