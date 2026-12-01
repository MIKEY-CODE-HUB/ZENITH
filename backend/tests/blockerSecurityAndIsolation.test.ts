import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Response } from 'express';
import { BlockerService } from '../src/services/blockerService.js';
import { BlockerController } from '../src/controllers/blockerController.js';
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

describe('Blocker Resource Ownership, Policy Re-validation & Stats Isolation', () => {
  let resources: Array<{
    id: string;
    userId: string | null;
    type: string;
    identifier: string;
    displayName: string;
    category: string;
    enabled: boolean;
    isAllowlist: boolean;
  }>;
  let countCalls: any[];
  let originalBlockedResourceDesc: PropertyDescriptor | undefined;

  beforeEach(() => {
    countCalls = [];
    resources = [
      {
        id: 'res-user-a',
        userId: 'user-a',
        type: 'WEBSITE',
        identifier: 'news.ycombinator.com',
        displayName: 'Hacker News',
        category: 'CUSTOM',
        enabled: true,
        isAllowlist: false,
      },
      {
        id: 'res-tier1-block',
        userId: 'user-a',
        type: 'WEBSITE',
        identifier: 'instagram.com',
        displayName: 'Instagram',
        category: 'CUSTOM',
        enabled: true,
        isAllowlist: false,
      },
      {
        id: 'res-system',
        userId: null,
        type: 'WEBSITE',
        identifier: 'tiktok.com',
        displayName: 'TikTok',
        category: 'SOCIAL',
        enabled: true,
        isAllowlist: false,
      },
    ];

    originalBlockedResourceDesc = Object.getOwnPropertyDescriptor(prisma, 'blockedResource');
    Object.defineProperty(prisma, 'blockedResource', {
      value: {
        findUnique: async ({ where }: any) => resources.find((r) => r.id === where.id) || null,
        update: async ({ where, data }: any) => {
          const idx = resources.findIndex((r) => r.id === where.id);
          if (idx === -1) throw new Error('Not found');
          resources[idx] = { ...resources[idx], ...data };
          return resources[idx];
        },
        delete: async ({ where }: any) => {
          const idx = resources.findIndex((r) => r.id === where.id);
          if (idx === -1) throw new Error('Not found');
          const [removed] = resources.splice(idx, 1);
          return removed;
        },
        count: async (args: any) => {
          countCalls.push(args);
          return 1;
        },
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });
  });

  afterEach(() => {
    if (originalBlockedResourceDesc) {
      Object.defineProperty(prisma, 'blockedResource', originalBlockedResourceDesc);
    } else {
      delete (prisma as any).blockedResource;
    }
  });

  it('rejects modifying another user or system-default blocked resource', async () => {
    await assert.rejects(
      () => BlockerService.updateResource('user-b', 'res-user-a', { enabled: false }),
      /Unauthorized/
    );

    const resController = createMockResponse();
    await BlockerController.deleteResource(
      { user: { userId: 'user-b', username: 'userb' }, params: { id: 'res-system' } } as unknown as AuthenticatedRequest,
      resController.res
    );
    assert.equal(resController.getStatus(), 403);
    assert.equal(resources.length, 3);
  });

  it('rejects unauthenticated resource update and delete requests', async () => {
    const updateResp = createMockResponse();
    await BlockerController.updateResource(
      { params: { id: 'res-user-a' }, body: { enabled: false } } as unknown as AuthenticatedRequest,
      updateResp.res
    );
    assert.equal(updateResp.getStatus(), 401);

    const deleteResp = createMockResponse();
    await BlockerController.deleteResource(
      { params: { id: 'res-user-a' } } as unknown as AuthenticatedRequest,
      deleteResp.res
    );
    assert.equal(deleteResp.getStatus(), 401);
  });

  it('prevents bypassing Tier 1 blocklist by flipping isAllowlist during update', async () => {
    await assert.rejects(
      () => BlockerService.updateResource('user-a', 'res-tier1-block', { isAllowlist: true }),
      /Conflict with Tier 1/
    );
  });

  it('allows owner to update and delete their own valid custom rule', async () => {
    const updated = await BlockerService.updateResource('user-a', 'res-user-a', {
      displayName: 'HN',
      isAllowlist: true,
    });
    assert.equal(updated.displayName, 'HN');
    assert.equal(updated.isAllowlist, true);

    const del = await BlockerService.deleteResource('user-a', 'res-user-a');
    assert.equal(del.success, true);
    assert.equal(resources.some((r) => r.id === 'res-user-a'), false);
  });

  it('returns isolated zero-state statistics when unauthenticated', async () => {
    const stats = await BlockerService.getStatistics(undefined);
    assert.equal(stats.activeSession, null);
    assert.equal(stats.stats.attemptsToday, 0);
    assert.equal(stats.stats.attemptsThisWeek, 0);
    assert.deepEqual(stats.stats.topDistractions, []);
    assert.equal(countCalls.length, 2);
    assert.equal(countCalls[0].where.userId, null);
    assert.equal(countCalls[1].where.userId, null);
  });
});
