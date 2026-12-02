import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'express';
import { authMiddleware, optionalAuthMiddleware, AuthenticatedRequest } from '../src/middleware/authMiddleware.js';
import { generateToken } from '../src/utils/jwt.js';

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

describe('Auth Middleware URL Query Token Rejection', () => {
  const validToken = generateToken({ userId: 'u-1', username: 'scholar1' });

  it('rejects JWT passed via ?token= query parameter', () => {
    const req = {
      headers: {},
      query: { token: validToken },
    } as unknown as AuthenticatedRequest;
    const resp = createMockResponse();
    let nextCalled = false;

    authMiddleware(req, resp.res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(resp.getStatus(), 401);
  });

  it('ignores ?token= query parameter in optionalAuthMiddleware', () => {
    const req = {
      headers: {},
      query: { token: validToken },
    } as unknown as AuthenticatedRequest;
    const resp = createMockResponse();
    let nextCalled = false;

    optionalAuthMiddleware(req, resp.res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.user, undefined);
  });

  it('accepts JWT via Authorization Bearer header', () => {
    const req = {
      headers: { authorization: `Bearer ${validToken}` },
      query: {},
    } as unknown as AuthenticatedRequest;
    const resp = createMockResponse();
    let nextCalled = false;

    authMiddleware(req, resp.res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.user?.userId, 'u-1');
  });
});
