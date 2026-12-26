import { z } from 'zod';

// Trust boundary: the worker sends requests to these URLs, so only known
// browser push services are accepted (no userinfo, ports or other hosts).
export const pushEndpoint = z
  .string()
  .max(2048)
  .regex(
    /^https:\/\/(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)\/[\x21-\x7e]+$/,
  );
export const pushSubscriptionInput = z.strictObject({ endpoint: pushEndpoint });
export const pushConfig = z.object({ publicKey: z.string().nullable() });
export const pushResult = z.object({});
