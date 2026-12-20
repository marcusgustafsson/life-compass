import { readinessSchema, type Readiness } from '@kompass/contracts';
export async function fetchReadiness(signal: AbortSignal): Promise<Readiness> {
  const response = await fetch('/health/ready', {
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    cache: 'no-store',
  });
  if (response.status !== 200 && response.status !== 503)
    throw new Error('Unexpected status');
  const result = readinessSchema.parse(await response.json());
  if ((response.status === 200) !== (result.status === 'ready'))
    throw new Error('Inconsistent response');
  return result;
}
