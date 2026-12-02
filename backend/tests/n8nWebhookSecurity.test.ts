import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Request, Response } from 'express';
import { N8nWebhookService, getWebhookSecret } from '../src/services/n8nWebhookService.js';

function createMockResponse() {
  let statusCode = 200;
  let body: any = null;
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: any) {
      body = payload;
      return this;
    },
  } as unknown as Response;

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body,
  };
}

describe('n8n Webhook Secret & Replay Protection', () => {
  const originalEnv = process.env.NODE_ENV;
  const originalSecret = process.env.N8N_WEBHOOK_SECRET;

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    if (originalSecret === undefined) delete process.env.N8N_WEBHOOK_SECRET;
    else process.env.N8N_WEBHOOK_SECRET = originalSecret;
  });

  it('rejects missing or default N8N_WEBHOOK_SECRET in production', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.N8N_WEBHOOK_SECRET;
    assert.throws(() => getWebhookSecret(), /N8N_WEBHOOK_SECRET/);

    process.env.N8N_WEBHOOK_SECRET = 'zenith-n8n-webhook-hmac-key-2026';
    assert.throws(() => getWebhookSecret(), /N8N_WEBHOOK_SECRET/);

    process.env.N8N_WEBHOOK_SECRET = 'prod-strong-secret-key-987654';
    assert.equal(getWebhookSecret(), 'prod-strong-secret-key-987654');
  });

  it('rejects non-hex signatures cleanly with 403', () => {
    const req = {
      headers: { 'x-zenith-signature': 'not-valid-hex' },
      body: { ok: true },
    } as unknown as Request;
    const resp = createMockResponse();
    let nextCalled = false;

    N8nWebhookService.verifyIncomingSignature(req, resp.res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(resp.getStatus(), 403);
  });

  it('rejects replayed payloads with stale timestamps', () => {
    const staleBody = { eventId: 'evt-1', timestamp: new Date(Date.now() - 10 * 60 * 1000).toISOString() };
    const sig = N8nWebhookService.generateSignature(JSON.stringify(staleBody));
    const req = {
      headers: { 'x-zenith-signature': sig },
      body: staleBody,
    } as unknown as Request;
    const resp = createMockResponse();
    let nextCalled = false;

    N8nWebhookService.verifyIncomingSignature(req, resp.res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(resp.getStatus(), 403);
  });

  it('accepts valid signed payloads with a fresh timestamp', () => {
    const freshBody = { eventId: 'evt-2', timestamp: new Date().toISOString() };
    const sig = N8nWebhookService.generateSignature(JSON.stringify(freshBody));
    const req = {
      headers: { 'x-zenith-signature': sig },
      body: freshBody,
    } as unknown as Request;
    const resp = createMockResponse();
    let nextCalled = false;

    N8nWebhookService.verifyIncomingSignature(req, resp.res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
  });
});
