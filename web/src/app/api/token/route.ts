import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { AccessToken, RoomAgentDispatch, RoomConfiguration } from "livekit-server-sdk";
import { checkRateLimit } from "@/lib/rateLimit";
import { sanitizeSettings } from "@/lib/settings";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(`token:${ip}`, 15, 60_000)) {
    return NextResponse.json(
      { error: "Too many call requests. Please wait a minute and try again." },
      { status: 429 },
    );
  }

  const url = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const agentName = process.env.AGENT_NAME || "aria";

  if (!url || !apiKey || !apiSecret) {
    return NextResponse.json(
      { error: "LiveKit credentials are not configured on the server." },
      { status: 500 },
    );
  }

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const settings = sanitizeSettings(
    typeof body === "object" && body !== null && "settings" in body
      ? (body as { settings: unknown }).settings
      : body,
  );

  const suffix = crypto.randomBytes(4).toString("hex");
  const roomName = `aria-${suffix}`;
  const identity = `caller-${suffix}`;

  const token = new AccessToken(apiKey, apiSecret, {
    identity,
    name: "Customer",
    ttl: "10m",
    metadata: JSON.stringify(settings),
  });

  token.addGrant({
    room: roomName,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  token.roomConfig = new RoomConfiguration({
    agents: [new RoomAgentDispatch({ agentName })],
  });

  const jwt = await token.toJwt();
  return NextResponse.json({ token: jwt, url, roomName, settings });
}
