"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWallet } from "@/lib/WalletContext";
import { shortAddress, NETWORK_NAME } from "@/config/network";

const NAV_LINKS = [
  { href: "/",             label: "Dashboard"   },
  { href: "/deploy",       label: "Deploy Token" },
  { href: "/staking",      label: "Stake & Earn" },
  { href: "/predictions",  label: "Predictions"  },
  { href: "/voting",       label: "Fan Voting"   },
  { href: "/admin",        label: "Admin"        },
];

export default function NavBar() {
  const pathname = usePathname();
  const { address, isConnected, isCorrectChain, isConnecting, connect, switchNetwork } = useWallet();

  return (
    <nav className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-50">
      <div className="max-w-6xl mx-auto px-4 flex items-center justify-between h-14">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 font-bold text-lg text-white">
          <span className="bg-brand w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black">
            CX
          </span>
          <span>FanForge</span>
        </Link>

        {/* Links */}
        <div className="hidden md:flex items-center gap-1">
          {NAV_LINKS.map(({ href, label }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? "bg-brand text-white"
                    : "text-slate-400 hover:text-white hover:bg-slate-800"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </div>

        {/* Wallet */}
        <div className="flex items-center gap-2">
          {isConnected && !isCorrectChain && (
            <button onClick={switchNetwork} className="btn-danger text-xs px-3 py-1.5">
              Wrong Network
            </button>
          )}
          {isConnected && isCorrectChain && (
            <span className="badge badge-green text-xs">
              {NETWORK_NAME}
            </span>
          )}
          {isConnected ? (
            <span className="px-3 py-1.5 bg-slate-800 rounded-lg text-sm font-mono text-slate-300">
              {shortAddress(address!)}
            </span>
          ) : (
            <button onClick={connect} disabled={isConnecting} className="btn-primary text-xs px-4 py-1.5">
              {isConnecting ? <span className="spinner" /> : "Connect Wallet"}
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}
