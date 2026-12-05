// OpenNext configuration for deploying U7 to Cloudflare Workers.
// U7 renders pages per request (they depend on the signed-in user and live
// stock), so no incremental cache (and no R2 bucket) is needed.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({});
