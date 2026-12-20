import type { z } from 'zod';
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}
export async function api<T>(
  url: string,
  schema: z.ZodType<T>,
  options?: { method: 'POST' | 'DELETE'; csrf: string; body?: object },
): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...(options
      ? {
          method: options.method,
          headers: {
            ...(options.body ? { 'Content-Type': 'application/json' } : {}),
            'x-csrf-token': options.csrf,
          },
          ...(options.body ? { body: JSON.stringify(options.body) } : {}),
        }
      : {}),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ code: 'UNAVAILABLE' }));
    throw new ApiError(response.status, error.code);
  }
  return schema.parse(await response.json());
}
