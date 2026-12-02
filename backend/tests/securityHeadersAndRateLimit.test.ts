import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Request, Response } from 'express';
import { securityHeadersMiddleware, createRateLimiter } from '../src/middleware/securityMiddleware.js';

function createMockResponse() {
  let statusCode = 200;
  let body: any = null;
  const headers: Record<string, string> = {};
  const res = {
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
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
    getHeaders: () => headers,
  };
}

describe('Express Security Headers & Auth Rate Limiter', () => {
  it('sets defensive HTTP security headers on responses', () => {
    const req = {} as Request;
    const resp = createMockResponse();
    let nextCalled = false;

    securityHeadersMiddleware(req, resp.res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(resp.getHeaders()['x-content-type-options'], 'nosniff');
    assert.equal(resp.getHeaders()['x-frame-options'], 'DENY');
    assert.equal(resp.getHeaders()['referrer-policy'], 'strict-origin-when-cross-origin');
    assert.ok(resp.getHeaders()['permissions-policy'].includes('camera=(self)'));
  });

  it('enforces per-IP request limit and returns 429 with Retry-After', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 2, skipInTest: false });
    const req = { ip: '203.0.113.10' } as unknown as Request;

    for (let i = 0; i < 2; i++) {
      const resp = createMockResponse();
      let passed = false;
      limiter(req, resp.res, () => {
        passed = true;
      });
      assert.equal(passed, true);
    }

    const blockedResp = createMockResponse();
    let blockedPassed = false;
    limiter(req, blockedResp.res, () => {
      blockedPassed = true;
    });

    assert.equal(blockedPassed, false);
    assert.equal(blockedResp.getStatus(), 429);
    assert.ok(blockedResp.getHeaders()['retry-after']);
  });
});
