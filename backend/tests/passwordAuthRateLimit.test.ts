import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { takeAttempt, MAX_ATTEMPT_BUCKETS } from '../src/routes/passwordAuthRoutes.js';

describe('Password Auth Attempt Bucket Eviction & Per-IP Throttling', () => {
  it('evicts oldest bucket instead of locking out new users when bucket map is full', () => {
    const buckets = new Map<string, { count: number; expiresAt: number }>();
    const future = Date.now() + 60_000;
    for (let i = 0; i < MAX_ATTEMPT_BUCKETS; i++) {
      buckets.set(`login:spray_${i}`, { count: 1, expiresAt: future });
    }

    const allowed = takeAttempt('login:legitimate_user', 12, buckets);
    assert.equal(allowed, true);
    assert.equal(buckets.size, MAX_ATTEMPT_BUCKETS);
    assert.equal(buckets.has('login:spray_0'), false);
    assert.equal(buckets.has('login:legitimate_user'), true);
  });

  it('enforces per-key attempt limits', () => {
    const buckets = new Map<string, { count: number; expiresAt: number }>();
    assert.equal(takeAttempt('ip:login:198.51.100.1', 2, buckets), true);
    assert.equal(takeAttempt('ip:login:198.51.100.1', 2, buckets), true);
    assert.equal(takeAttempt('ip:login:198.51.100.1', 2, buckets), false);
  });
});
