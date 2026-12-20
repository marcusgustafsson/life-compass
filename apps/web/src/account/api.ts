import type { z } from 'zod';
import { accessChanged } from './privacy';
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}
const active = new Set<AbortController>();
export function abortPrivateRequests() {
  for (const controller of active) controller.abort();
  active.clear();
}
export async function api<T>(
  url: string,
  schema: z.ZodType<T>,
  options?: { method: 'POST' | 'DELETE'; csrf: string; body?: object },
  signal?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  active.add(controller);
  try {
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(10000),
        ...(signal ? [signal] : []),
      ]),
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
      const error = await response
        .json()
        .catch(() => ({ code: 'UNAVAILABLE' }));
      if (options && [401, 403, 404].includes(response.status))
        window.dispatchEvent(new Event(accessChanged));
      throw new ApiError(response.status, error.code);
    }
    return schema.parse(await response.json());
  } finally {
    active.delete(controller);
  }
}
