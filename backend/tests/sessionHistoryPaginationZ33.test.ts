import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'express';
import { SessionController } from '../src/controllers/sessionController.js';
import { AuthenticatedRequest } from '../src/middleware/authMiddleware.js';
import { prisma } from '../src/config/prisma.js';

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

describe('Z-33: Session History Pagination Bounds (Isolated In-Memory Store)', () => {
  let queries: any[];
  let total: number;
  let originalFocusSessionDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    queries = [];
    total = 250;
    originalFocusSessionDescriptor = Object.getOwnPropertyDescriptor(prisma, 'focusSession');

    Object.defineProperty(prisma, 'focusSession', {
      value: {
        findMany: async (args: any) => {
          queries.push(args);
          return [];
        },
        count: async ({ where }: any) => {
          queries.push({ countWhere: where });
          return total;
        },
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });
  });

  afterEach(() => {
    if (originalFocusSessionDescriptor) {
      Object.defineProperty(prisma, 'focusSession', originalFocusSessionDescriptor);
    } else {
      delete (prisma as any).focusSession;
    }
  });

  async function requestHistory(query: Record<string, unknown>) {
    const req = {
      user: { userId: 'user-z33', username: 'history_test_user' },
      query,
    } as unknown as AuthenticatedRequest;
    const response = createMockResponse();

    await SessionController.getHistory(req, response.res);

    return response;
  }

  it('preserves normal pagination and activity filtering', async () => {
    const response = await requestHistory({ activity: 'Coding', page: '3', limit: '50' });

    assert.equal(response.getStatus(), 200);
    assert.deepEqual(queries[0], {
      where: { userId: 'user-z33', status: 'COMPLETED', activityType: 'Coding' },
      orderBy: { startTime: 'desc' },
      skip: 100,
      take: 50,
      include: { room: true },
    });
    assert.deepEqual(response.getBody()?.pagination, {
      page: 3,
      limit: 50,
      total: 250,
      totalPages: 5,
    });
  });

  it('normalizes negative page and limit values to safe defaults', async () => {
    const response = await requestHistory({ page: '-4', limit: '-25' });

    assert.equal(response.getStatus(), 200);
    assert.equal(queries[0].skip, 0);
    assert.equal(queries[0].take, 10);
    assert.deepEqual(response.getBody()?.pagination, {
      page: 1,
      limit: 10,
      total: 250,
      totalPages: 25,
    });
  });

  it('caps excessively large page sizes at 100', async () => {
    const response = await requestHistory({ page: '2', limit: '1000000' });

    assert.equal(response.getStatus(), 200);
    assert.equal(queries[0].skip, 100);
    assert.equal(queries[0].take, 100);
    assert.equal(response.getBody()?.pagination.page, 2);
    assert.equal(response.getBody()?.pagination.limit, 100);
    assert.equal(response.getBody()?.pagination.totalPages, 3);
  });

  it('uses defaults for zero and malformed pagination values', async () => {
    const response = await requestHistory({ page: '0', limit: 'not-a-number' });

    assert.equal(response.getStatus(), 200);
    assert.equal(queries[0].skip, 0);
    assert.equal(queries[0].take, 10);
    assert.deepEqual(response.getBody()?.pagination, {
      page: 1,
      limit: 10,
      total: 250,
      totalPages: 25,
    });
  });

  it('falls back to the first page when the requested offset is outside the safe integer range', async () => {
    const response = await requestHistory({ page: '9007199254740993', limit: '100' });

    assert.equal(response.getStatus(), 200);
    assert.equal(queries[0].skip, 0);
    assert.equal(queries[0].take, 100);
    assert.equal(response.getBody()?.pagination.page, 1);
    assert.equal(response.getBody()?.pagination.limit, 100);
  });
});
