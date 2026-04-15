"use client";

import { useState } from "react";
import { ethers, ContractFactory } from "ethers";
import NetworkGuard from "@/components/NetworkGuard";
import TxStatus, { TxState, IDLE } from "@/components/TxStatus";
import { ExplorerAddressLink, ExplorerTxLink } from "@/components/ExplorerLink";
import { useWallet } from "@/lib/WalletContext";
import { getWriteProvider, parseTxError } from "@/lib/web3";
import { FAN_TOKEN_ABI } from "@/lib/abis";

// Bytecode is embedded after `npx hardhat compile` — copied from artifacts/contracts/FanToken.sol/FanToken.json
// For a working deploy we load it from the artifacts at runtime via a fetch, or paste it here.
// INSTRUCTION: After running `npx hardhat compile`, paste the bytecode string from:
//   fanforge/artifacts/contracts/FanToken.sol/FanToken.json  →  "bytecode" field
// into the constant below.
const FAN_TOKEN_BYTECODE = process.env.NEXT_PUBLIC_FAN_TOKEN_BYTECODE || "";

interface DeployedToken {
  address: string;
  txHash:  string;
  playerName: string;
  tokenName:  string;
  symbol:     string;
  supply:     string;
}

export default function DeployPage() {
  return (
    <NetworkGuard>
      <DeployForm />
    </NetworkGuard>
  );
}

function DeployForm() {
  const { address } = useWallet();

  const [playerName, setPlayerName] = useState("Babar Azam");
  const [tokenName,  setTokenName]  = useState("Babar Azam Fan Token");
  const [symbol,     setSymbol]     = useState("BABAR");
  const [supply,     setSupply]     = useState("10000000");

  const [tx,        setTx]       = useState<TxState>(IDLE);
  const [deployed,  setDeployed] = useState<DeployedToken[]>([]);
  const [deploying, setDeploying] = useState(false);

  const bytecodeAvailable = !!FAN_TOKEN_BYTECODE;

  const handleDeploy = async () => {
    if (!address) return;
    if (!bytecodeAvailable) {
      setTx({ status: "error", message: "FanToken bytecode not available. Run `npx hardhat compile` and paste the bytecode into the frontend config." });
      return;
    }

    setTx({ status: "pending" });
    setDeploying(true);

    try {
      const provider = await getWriteProvider();
      const signer   = await provider.getSigner();
      const factory  = new ContractFactory(FAN_TOKEN_ABI, FAN_TOKEN_BYTECODE, signer);

      const supplyNum = BigInt(supply);
      const contract  = await factory.deploy(playerName, tokenName, symbol, supplyNum, address);
      await contract.waitForDeployment();

      const deployedAddress = await contract.getAddress();
      const txHash          = contract.deploymentTransaction()!.hash;

      setTx({ status: "success", hash: txHash, message: `${symbol} deployed successfully!` });
      setDeployed((prev) => [
        { address: deployedAddress, txHash, playerName, tokenName, symbol, supply },
        ...prev,
      ]);
    } catch (err) {
      setTx({ status: "error", message: parseTxError(err) });
    } finally {
      setDeploying(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-black text-white">Deploy Fan Token</h1>
        <p className="text-slate-400 mt-1 text-sm">
          Deploy a new ERC-20 PSL Player Fan Token on WireFluid. Fixed supply, no further minting.
        </p>
      </div>

      {!bytecodeAvailable && (
        <div className="card border-yellow-700 bg-yellow-950/30 text-sm text-yellow-300">
          <strong>Bytecode not configured.</strong> Run{" "}
          <code className="bg-slate-800 px-1 rounded">npx hardhat compile</code> in the contracts
          directory, then copy the <code className="bg-slate-800 px-1 rounded">bytecode</code> field from{" "}
          <code className="bg-slate-800 px-1 rounded">
            artifacts/contracts/FanToken.sol/FanToken.json
          </code>{" "}
          into <code className="bg-slate-800 px-1 rounded">NEXT_PUBLIC_FAN_TOKEN_BYTECODE</code> in{" "}
          <code className="bg-slate-800 px-1 rounded">frontend/.env.local</code>.
        </div>
      )}

      <div className="card space-y-5 max-w-lg">
        <h2 className="font-bold text-white">Token Configuration</h2>

        <Field label="Player Name" hint="Full name of the PSL player">
          <input
            className="input"
            placeholder="e.g. Babar Azam"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            disabled={deploying}
          />
        </Field>

        <Field label="Token Name" hint="ERC-20 display name">
          <input
            className="input"
            placeholder="e.g. Babar Azam Fan Token"
            value={tokenName}
            onChange={(e) => setTokenName(e.target.value)}
            disabled={deploying}
          />
        </Field>

        <Field label="Symbol" hint="ERC-20 ticker (max 6 chars)">
          <input
            className="input uppercase"
            placeholder="e.g. BABAR"
            value={symbol}
            maxLength={6}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            disabled={deploying}
          />
        </Field>

        <Field label="Initial Supply" hint="Whole token units — 10M recommended">
          <input
            className="input"
            type="number"
            placeholder="10000000"
            value={supply}
            onChange={(e) => setSupply(e.target.value)}
            disabled={deploying}
          />
        </Field>

        <div className="bg-slate-800 rounded-lg px-4 py-3 text-xs text-slate-400 space-y-1">
          <p>• Full supply minted to your wallet on deploy</p>
          <p>• No further minting possible</p>
          <p>• Owner: <span className="font-mono text-slate-300">{address}</span></p>
        </div>

        <button
          onClick={handleDeploy}
          disabled={deploying || !playerName || !tokenName || !symbol || !supply || !bytecodeAvailable}
          className="btn-primary w-full"
        >
          {deploying ? <><span className="spinner" /> Deploying…</> : "Deploy FanToken.sol"}
        </button>

        <TxStatus tx={tx} />
      </div>

      {deployed.length > 0 && (
        <div className="card space-y-4">
          <h2 className="font-bold text-white">Deployed Tokens</h2>
          <div className="space-y-3">
            {deployed.map((d, i) => (
              <div key={i} className="bg-slate-800 rounded-lg px-4 py-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{d.symbol}</span>
                  <span className="badge badge-green">Deployed</span>
                </div>
                <p className="text-sm text-slate-300">{d.playerName}</p>
                <div className="text-xs space-y-1 text-slate-400">
                  <div className="flex items-center gap-2">
                    <span>Contract:</span>
                    <ExplorerAddressLink address={d.address} />
                  </div>
                  <div className="flex items-center gap-2">
                    <span>Tx Hash:</span>
                    <ExplorerTxLink hash={d.txHash} />
                  </div>
                  <div className="flex items-center gap-2">
                    <span>Supply:</span>
                    <span className="text-slate-300">
                      {Number(d.supply).toLocaleString()} {d.symbol}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Field({
  label, hint, children,
}: {
  label: string; hint?: string; children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div>
        <label className="text-sm font-medium text-slate-300">{label}</label>
        {hint && <span className="text-xs text-slate-500 ml-2">{hint}</span>}
      </div>
      {children}
    </div>
  );
}
