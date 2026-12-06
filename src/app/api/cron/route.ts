import { cronSecret, isPaymentsConfigured } from "@/lib/payments/config";
import { runScheduledJobs } from "@/lib/payments/escrow";

// Runs the escrow jobs (auto-release, payouts, refunds). The Cloudflare cron
// trigger calls this inside the Worker (see worker.ts) with CRON_SECRET.
export async function POST(request: Request) {
  const secret = cronSecret();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Not found", { status: 404 });
  }
  if (!isPaymentsConfigured()) return Response.json({ skipped: "payments not configured" });

  try {
    return Response.json(await runScheduledJobs());
  } catch (error) {
    console.error("Scheduled escrow jobs failed", error);
    return new Response("Error", { status: 500 });
  }
}
