import { backend, isOffline } from "@/lib/claude";

export async function GET() {
  return Response.json({
    offline: isOffline(),
    backend: backend(),
    livekit: !!(process.env.LIVEKIT_URL && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET),
  });
}
