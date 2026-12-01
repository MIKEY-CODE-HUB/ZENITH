import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ModerationService } from '../src/services/moderationService.js';
import { prisma } from '../src/config/prisma.js';

describe('Moderation Active-Participant Isolation', () => {
  let originalRoomDesc: PropertyDescriptor | undefined;
  let originalIncidentDesc: PropertyDescriptor | undefined;
  let capturedRoomQuery: any;
  let createdIncidents: any[];
  let roomParticipants: Array<{ userId: string; status: string }>;

  beforeEach(() => {
    capturedRoomQuery = null;
    createdIncidents = [];
    roomParticipants = [
      { userId: 'reporter-1', status: 'ACTIVE' },
      { userId: 'accused-1', status: 'ACTIVE' },
      { userId: 'peer-1', status: 'ACTIVE' },
      { userId: 'peer-2', status: 'ACTIVE' },
      { userId: 'ghost-left-1', status: 'LEFT' },
      { userId: 'ghost-left-2', status: 'LEFT' },
      { userId: 'ghost-left-3', status: 'LEFT' },
    ];

    originalRoomDesc = Object.getOwnPropertyDescriptor(prisma, 'room');
    originalIncidentDesc = Object.getOwnPropertyDescriptor(prisma, 'moderationIncident');

    Object.defineProperty(prisma, 'room', {
      value: {
        findUnique: async (args: any) => {
          capturedRoomQuery = args;
          const statusFilter = args?.include?.participants?.where?.status;
          const filtered = statusFilter
            ? roomParticipants.filter((p) => p.status === statusFilter)
            : roomParticipants;
          return {
            id: 'room-mod-1',
            participants: filtered,
          };
        },
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });

    Object.defineProperty(prisma, 'moderationIncident', {
      value: {
        findFirst: async () => null,
        create: async ({ data }: any) => {
          const incident = {
            id: 'inc-1',
            ...data,
            reporter: { id: data.reporterId, name: 'Reporter', username: 'rep' },
            accused: { id: data.accusedId, name: 'Accused', username: 'acc' },
          };
          createdIncidents.push(incident);
          return incident;
        },
      },
      configurable: true,
      writable: true,
      enumerable: true,
    });
  });

  afterEach(() => {
    if (originalRoomDesc) Object.defineProperty(prisma, 'room', originalRoomDesc);
    else delete (prisma as any).room;

    if (originalIncidentDesc) Object.defineProperty(prisma, 'moderationIncident', originalIncidentDesc);
    else delete (prisma as any).moderationIncident;
  });

  it('excludes LEFT participants from eligibleVoters and quorum calculations', async () => {
    const incident = await ModerationService.createIncident({
      roomId: 'room-mod-1',
      reporterId: 'reporter-1',
      accusedId: 'accused-1',
      reason: 'Disruption',
    });

    assert.equal(capturedRoomQuery.include.participants.where.status, 'ACTIVE');
    assert.deepEqual(incident.eligibleVoters, ['peer-1', 'peer-2']);
    assert.equal(incident.totalVotersCount, 2);
    assert.equal(incident.requiredVotes, 2);
  });

  it('rejects reports filed by or against participants who already left the room', async () => {
    await assert.rejects(
      () =>
        ModerationService.createIncident({
          roomId: 'room-mod-1',
          reporterId: 'ghost-left-1',
          accusedId: 'accused-1',
          reason: 'Disruption',
        }),
      /UNAUTHORIZED_REPORTER/
    );

    await assert.rejects(
      () =>
        ModerationService.createIncident({
          roomId: 'room-mod-1',
          reporterId: 'reporter-1',
          accusedId: 'ghost-left-1',
          reason: 'Disruption',
        }),
      /ACUSED_NOT_IN_ROOM/
    );
  });
});
