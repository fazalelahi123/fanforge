"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useRef, useEffect } from "react";
import { useWallet } from "@/lib/WalletContext";
import { shortAddress, NETWORK_NAME } from "@/config/network";
import ConnectModal from "@/components/ConnectModal";

const NAV_LINKS = [
  { href: "/",             label: "Dashboard"    },
  { href: "/faucet",       label: "Faucet"       },
  { href: "/swap",         label: "Swap"         },
  { href: "/staking",      label: "Stake & Earn" },
  { href: "/predictions",  label: "Predictions"  },
  { href: "/voting",       label: "Fan Voting"   },
  { href: "/leaderboard",  label: "Leaderboard"  },
  { href: "/deploy",       label: "Deploy Token" },
  { href: "/admin",        label: "Admin"        },
];

export default function NavBar() {
  const pathname = usePathname();
  const {
    address, isConnected, isCorrectChain,
    isConnecting, connectStep,
    openModal, switchNetwork, disconnect,
  } = useWallet();

  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <>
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
              <span className="badge badge-green text-xs">{NETWORK_NAME}</span>
            )}

            {isConnected ? (
              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setShowMenu((v) => !v)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-sm font-mono text-slate-300 transition-colors flex items-center gap-1"
                >
                  {shortAddress(address!)}
                  <svg className="w-3 h-3 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {showMenu && (
                  <div className="absolute right-0 top-full mt-1 bg-slate-800 border border-slate-700 rounded-xl shadow-xl z-50 min-w-[200px] overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-slate-700">
                      <p className="text-xs text-slate-500 mb-0.5">Connected</p>
                      <p className="text-xs font-mono text-slate-300 break-all">{address}</p>
                    </div>
                    <button
                      onClick={() => { disconnect(); setShowMenu(false); }}
                      className="w-full text-left px-4 py-2.5 text-sm text-red-400 hover:bg-slate-700 transition-colors flex items-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                      </svg>
                      Disconnect
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={openModal}
                disabled={isConnecting}
                className="btn-primary text-xs px-4 py-1.5 min-w-[130px]"
              >
                {connectStep === "connecting" && <><span className="spinner mr-1" />Connecting…</>}
                {connectStep === "signing"    && <><span className="spinner mr-1" />Sign in Wallet</>}
                {connectStep === "idle"       && "Connect Wallet"}
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Wallet picker modal */}
      <ConnectModal />
    </>
  );
}
