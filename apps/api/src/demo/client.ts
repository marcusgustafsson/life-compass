import type { APIRequestContext, APIResponse } from '@playwright/test';
import { z } from 'zod';
import {
  sessionSchema,
  type Session,
  developmentDemoAccount,
} from '../../../../packages/contracts/src/accounts';
export class DemoClient {
  session!: Session;
  constructor(
    readonly http: APIRequestContext,
    readonly origin: string,
  ) {}
  private async limited(send: () => Promise<APIResponse>) {
    for (let attempt = 0; ; attempt++) {
      const response = await send();
      if (response.status() !== 429 || attempt >= 2) return response;
      const seconds = Number(response.headers()['retry-after']);
      if (!Number.isFinite(seconds) || seconds < 0 || seconds > 60)
        return response;
      await new Promise((resolve) =>
        setTimeout(resolve, Math.max(100, seconds * 1000)),
      );
    }
  }
  async get<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    const response = await this.limited(() =>
      this.http.get(this.origin + path, {
        maxRedirects: 0,
      }),
    );
    if (!response.ok())
      throw new Error('Demo read failed: ' + response.status());
    return schema.parse(await response.json());
  }
  async post<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
    const response = await this.limited(() =>
      this.http.post(this.origin + path, {
        data: body,
        headers: {
          origin: this.origin,
          'x-csrf-token': this.session.csrfToken,
        },
        maxRedirects: 0,
      }),
    );
    if (!response.ok())
      throw new Error(
        'Demo write failed: ' +
          path.replace(/\/invitations\/[^/]+/, '/invitations/[redacted]') +
          ' (' +
          response.status() +
          ')',
      );
    return schema.parse(await response.json());
  }
  async login(account: typeof developmentDemoAccount) {
    this.session = await this.get('/api/session', sessionSchema);
    if (this.session.mode !== 'development')
      throw new Error('Demo setup requires development authentication');
    await this.post(
      '/api/development/accounts',
      account,
      z.object({ redirect: z.string() }),
    );
    this.session = await this.get('/api/session', sessionSchema);
    await this.post('/api/onboarding', {}, z.object({ ok: z.boolean() }));
    return this.session.user!;
  }
}
