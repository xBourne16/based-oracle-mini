import { Errors, createClient } from "@farcaster/quick-auth";
import { NextRequest, NextResponse } from "next/server";

const client = createClient();
// Never derive the JWT audience from caller-controlled Origin or Host headers.
// Preview authentication may use an explicitly configured trusted hostname.
const domain = process.env.FARCASTER_AUTH_DOMAIN || "mini.basedoracle.space";
const reply = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: NextRequest) {
  const authorization = request.headers.get("Authorization");
  const token = authorization?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token) return reply({ message: "Missing token" }, 401);
  if (token.length > 8192) return reply({ message: "Invalid token" }, 401);

  try {
    const payload = await client.verifyJwt({ token, domain });
    return reply({ userFid: payload.sub });
  } catch (error) {
    if (error instanceof Errors.InvalidTokenError) {
      return reply({ message: "Invalid token" }, 401);
    }
    console.error("Farcaster authentication failed");
    return reply({ message: "Authentication is temporarily unavailable." }, 503);
  }
}
