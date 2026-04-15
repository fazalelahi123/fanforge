import { NextRequest, NextResponse } from "next/server";

const OFFICIAL_FAUCET = "https://faucet.wirefluid.com/api/faucet";

export async function POST(req: NextRequest) {
  try {
    const { address } = await req.json();

    if (!address || !/^0x[0-9a-fA-F]{40}$/.test(address)) {
      return NextResponse.json({ error: "Invalid wallet address." }, { status: 400 });
    }

    const upstream = await fetch(OFFICIAL_FAUCET, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ address }),
    });

    const text = await upstream.text();
    let data: unknown;
    try { data = JSON.parse(text); } catch { data = { message: text }; }

    return NextResponse.json(data, { status: upstream.status });
  } catch (err: unknown) {
    const msg = (err as { message?: string })?.message ?? "Failed to reach faucet.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
