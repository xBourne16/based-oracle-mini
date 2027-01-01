import { NextResponse } from "next/server";
import { cardAt, parseTx } from "../../../lib/socialCard";
import { verifySignalReference } from "../../../lib/signalProof";
import { chatRegistryClients } from "../../../lib/serverWallet";

export const dynamic = "force-dynamic";
export async function GET(request: Request, {params}: {params: Promise<{id:string}>}) {
  const card = cardAt((await params).id), hash = parseTx(new URL(request.url).searchParams.get("tx"));
  if (!card || !hash) return NextResponse.json({status:"invalid"}, {status:400,headers:{"Cache-Control":"no-store"}});
  for (const client of chatRegistryClients) {
    try {
      const result = await verifySignalReference(client,card.id,hash);
      return NextResponse.json(result,{headers:{"Cache-Control":result.status === "verified" ? "public, max-age=300, s-maxage=3600" : "no-store"}});
    } catch { /* no raw RPC diagnostics in public response; try independent read endpoint */ }
  }
  return NextResponse.json({status:"unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
}
