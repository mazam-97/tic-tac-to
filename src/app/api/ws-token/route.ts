import jwt from "jsonwebtoken";
import { getToken } from "next-auth/jwt";

export async function GET(request: Request) {
  const token = await getToken({
    req: request as never,
    secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
  });
  const playerName = `${token?.name ?? ""}`.trim();
  const playerEmail = `${token?.email ?? ""}`.trim().toLowerCase();
  const playerId = playerEmail || playerName;

  if (!playerId) {
    return Response.json({ message: "Unauthorized" }, { status: 401 });
  }

  const secret = process.env.JWT_TOKEN ?? process.env.AUTH_SECRET;
  console.log(`secret ${secret}`)
  if (!secret) {
    return Response.json({ message: "JWT_TOKEN or AUTH_SECRET is not configured" }, { status: 500 });
  }

  const wsToken = jwt.sign(
    {
      sub: token?.sub,
      name: playerName || "Player",
      email: playerEmail,
      provider: "google",
    },
    secret
  );

  return Response.json({
    token: wsToken,
    name: playerName,
  });
}
