import type { Metadata } from "next";
import "./globals.css";
import { WalletProvider } from "@/lib/WalletContext";
import NavBar from "@/components/NavBar";

export const metadata: Metadata = {
  title: "FanForge — PSL Fan Token Platform",
  description:
    "CreatorX FanForge: PSL player fan tokens on WireFluid Network. Predict. Vote. Own. Earn.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <WalletProvider>
          <NavBar />
          <main className="max-w-6xl mx-auto px-4 py-8">{children}</main>
        </WalletProvider>
      </body>
    </html>
  );
}
