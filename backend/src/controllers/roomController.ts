import { Response } from 'express';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { PointService } from '../services/pointService.js';
import { logger } from '../config/logger.js';

function roomCapacity(room: { category: string; maxParticipants: number }) {
  return Math.min(room.category === 'INTERACTION' ? 6 : 10, room.maxParticipants);
}
import { prisma } from '../config/prisma.js';
import { AuthenticatedRequest } from '../middleware/authMiddleware.js';

const MAX_ROOM_CODE_ATTEMPTS = 5;

function isRoomCodeUniqueConflict(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;

  const prismaError = error as {
    code?: unknown;
    meta?: { target?: unknown };
    message?: unknown;
  };

  if (prismaError.code !== 'P2002') return false;

  const target = prismaError.meta?.target;
  const targets = Array.isArray(target) ? target : [target];
  if (targets.some((field) => typeof field === 'string' && field.toLowerCase().includes('roomcode'))) {
    return true;
  }

  return typeof prismaError.message === 'string' && /roomCode/i.test(prismaError.message);
}

const hashInvite = (token: string) => createHash('sha256').update(token).digest('hex');

function generateRoomInvite() {
  const token = randomBytes(32).toString('base64url');
  const digits = randomBytes(8).toString('hex').toUpperCase();
  const code = digits.match(/.{4}/g)!.join('-');
  return {
    token,
    code,
    record: { tokenHash: hashInvite(token), codeHash: hashInvite(digits), expiresAt: new Date(Date.now() + 86_400_000) },
  };
}

export class RoomController {
  public static async getIceServers(req: AuthenticatedRequest, res: Response): Promise<void> {
    const { roomId } = req.params;
    const userId = req.user!.userId;
    try {
      const member = await prisma.roomParticipant.findFirst({
        where: { roomId, userId, status: 'ACTIVE', room: { status: 'ACTIVE' } },
        select: { room: { select: { category: true, roomRestrictions: { where: { userId, expiresAt: { gt: new Date() } }, select: { id: true } } } } },
      });
      const paid = member?.room.category !== 'INTERACTION' || await prisma.interactionAuthorization.findFirst({
        where: { userId, roomId, status: 'ACTIVE', expiresAt: { gt: new Date() } }, select: { id: true },
      });
      if (!member || member.room.roomRestrictions.length || !paid) {
        res.status(403).json({ success: false, error: 'An active room admission is required.' });
        return;
      }
      const urls = (process.env.TURN_URLS ?? '').split(',').map(url => url.trim()).filter(url => /^turns?:[^\s]+$/i.test(url));
      const secret = process.env.TURN_SHARED_SECRET;
      const username = `${Math.floor(Date.now() / 1000) + 5 * 60 * 60}:${userId}`;
      const iceServers = urls.length && secret ? [{
        urls, username, credential: createHmac('sha1', secret).update(username).digest('base64'),
      }] : [];
      res.setHeader('Cache-Control', 'no-store').json({ success: true, iceServers });
    } catch (error) {
      logger.error('room.ice_config_failed', { roomId, errorType: error instanceof Error ? error.name : 'unknown' });
      res.status(500).json({ success: false, error: 'Could not load media relay settings.' });
    }
  }

  public static async manageInvite(req: AuthenticatedRequest, res: Response): Promise<void> {
    const { roomId } = req.params;
    const userId = req.user!.userId;
    try {
      const result = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${roomId}))`;
        const room = await tx.room.findFirst({
          where: { id: roomId, creatorId: userId, status: 'ACTIVE' },
          select: { id: true },
        });
        if (!room) return null;
        if (req.method === 'DELETE') {
          await tx.roomInvite.deleteMany({ where: { roomId } });
          return {};
        }
        const { token, code, record } = generateRoomInvite();
        await tx.roomInvite.upsert({ where: { roomId }, create: { roomId, ...record }, update: record });
        return { token, code, expiresAt: record.expiresAt };
      });
      if (!result) {
        res.status(404).json({ success: false, error: 'Room not found.' });
        return;
      }
      res.setHeader('Cache-Control', 'no-store').json({ success: true, ...result });
    } catch (error) {
      logger.error('room.invite_update_failed', { roomId, errorType: error instanceof Error ? error.name : 'unknown' });
      res.status(500).json({ success: false, error: 'Could not update the invite.' });
    }
  }

  public static async getRooms(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { activity, category, search } = req.query;

      const whereClause: any = {
        isPrivate: false, status: 'ACTIVE',
      };

      if (category && category !== 'All') {
        whereClause.category = String(category);
      }

      if (activity && activity !== 'All') {
        whereClause.activityType = String(activity);
      }

      if (search) {
        whereClause.OR = [
          { name: { contains: String(search), mode: 'insensitive' } },
          { description: { contains: String(search), mode: 'insensitive' } },
          { roomCode: { contains: String(search), mode: 'insensitive' } },
          { topic: { contains: String(search), mode: 'insensitive' } },
        ];
      }

      const rooms = await prisma.room.findMany({
        where: whereClause,
        include: {
          creator: {
            select: { id: true, name: true, username: true, avatarUrl: true },
          },
          _count: { select: { participants: { where: { status: 'ACTIVE' } } } },
          focusSessions: {
            where: { status: 'COMPLETED' },
            select: { focusScore: true },
            take: 20,
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      const formattedRooms = rooms.map((room) => {
        const scores = room.focusSessions.map((s) => s.focusScore);
        const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;

        return {
          id: room.id,
          name: room.name,
          description: room.description,
          category: room.category,
          topic: room.topic,
          activityType: room.activityType,
          atmosphere: room.atmosphere,
          isSharedAtmosphere: room.isSharedAtmosphere,
          roomCode: room.roomCode,
          isPrivate: room.isPrivate,
          maxParticipants: roomCapacity(room),
          defaultDuration: room.defaultDuration,
          defaultCamera: room.defaultCamera,
          defaultMic: room.defaultMic,
          creator: room.creator,
          activeParticipantsCount: room._count.participants,
          averageFocusScore: avgScore,
          createdAt: room.createdAt,
        };
      });

      res.json({ success: true, rooms: formattedRooms });
    } catch (error: any) {
      console.error('Error fetching rooms:', error);
      res.status(500).json({ success: false, error: error.message || 'Failed to fetch rooms' });
    }
  }

  public static async getRoom(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { idOrCode } = req.params;

      const room = await prisma.room.findFirst({
        where: {
          OR: [{ id: idOrCode }, { roomCode: idOrCode.toUpperCase() }],
        },
        include: {
          creator: {
            select: { id: true, name: true, username: true, avatarUrl: true },
          },
          participants: {
            where: { status: 'ACTIVE' },
            include: {
              user: {
                select: { id: true, name: true, username: true, avatarUrl: true },
              },
            },
          },
          focusSessions: {
            where: { status: 'COMPLETED' },
            select: { focusScore: true },
          },
        },
      });

      const canViewPrivateRoom = req.user && room &&
        (room.creatorId === req.user.userId || room.participants.some(p => p.userId === req.user!.userId));
      if (!room || (room.isPrivate && !canViewPrivateRoom)) {
        res.status(404).json({ success: false, error: 'Focus room not found' });
        return;
      }

      const scores = room.focusSessions.map((s) => s.focusScore);
      const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;

      res.json({
        success: true,
        room: {
          ...room,
          maxParticipants: roomCapacity(room),
          activeParticipantsCount: room.participants.length,
          averageFocusScore: avgScore,
        },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message || 'Failed to fetch room' });
    }
  }

  public static async createRoom(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user!.userId;
      const {
        name,
        description,
        category = 'EDUCATION',
        topic,
        activityType = 'Deep Focus',
        atmosphere = 'Rainy Window',
        isSharedAtmosphere = false,
        duration = 50,
        isPrivate = false,
        maxParticipants = 10,
        camera = true,
        mic = false,
      } = req.body;

      if (typeof name !== 'string' || !name.trim() || name.trim().length > 72) {
        res.status(400).json({ success: false, error: 'Enter a room name of up to 72 characters.' });
        return;
      }
      if (!['EDUCATION', 'EXERCISE', 'SIDE_QUEST', 'INTERACTION'].includes(category)) {
        res.status(400).json({ success: false, error: 'Unknown room category.' });
        return;
      }

      // Hard enforcement: Interaction rooms CANNOT exceed 6 participants; Focus rooms CANNOT exceed 10
      const effectiveCap = category === 'INTERACTION' ? 6 : 10;
      const finalMaxParticipants = Math.max(1, Math.min(effectiveCap, parseInt(maxParticipants, 10) || effectiveCap));

      const prefix = category === 'INTERACTION' ? 'INT' : name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'ZTH';
      const invite = isPrivate || req.path === '/host' ? generateRoomInvite() : null;

      let room: any;
      for (let attempt = 1; attempt <= MAX_ROOM_CODE_ATTEMPTS; attempt++) {
        const roomCode = `${prefix}-${randomBytes(6).toString('hex').toUpperCase()}`;
        try {
          room = await prisma.room.create({
            data: {
              name: name.trim(),
              description,
              category,
              topic: topic || null,
              activityType,
              atmosphere,
              isSharedAtmosphere: Boolean(isSharedAtmosphere),
              creatorId: userId,
              roomCode,
              isPrivate: Boolean(isPrivate),
              ...(invite ? { invite: { create: invite.record } } : {}),
              maxParticipants: finalMaxParticipants,
              defaultDuration: parseInt(duration, 10) || 50,
              defaultCamera: camera !== undefined ? Boolean(camera) : true,
              defaultMic: category === 'INTERACTION' ? true : mic !== undefined ? Boolean(mic) : false,
            },
            include: {
              creator: {
                select: { id: true, name: true, username: true, avatarUrl: true },
              },
            },
          });
          break;
        } catch (error) {
          if (!isRoomCodeUniqueConflict(error) || attempt === MAX_ROOM_CODE_ATTEMPTS) throw error;
        }
      }

      if (invite) res.setHeader('Cache-Control', 'no-store');
      res.status(201).json({
        success: true,
        room,
        ...(invite ? { invitation: { token: invite.token, code: invite.code, expiresAt: invite.record.expiresAt } } : {}),
      });
    } catch (error: any) {
      console.error('Error creating room:', error);
      res.status(500).json({ success: false, error: error.message || 'Failed to create room' });
    }
  }

  public static async joinRoom(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user!.userId;
      const { inviteToken, inviteCode, confirmInteraction } = req.body ?? {};
      let roomId = req.params.roomId;
      let codeHash: string | undefined;
      if (!roomId) {
        const code = typeof inviteCode === 'string' && inviteCode.length <= 32
          ? inviteCode.toUpperCase().replace(/[\s-]/g, '') : '';
        if (!/^[0-9A-F]{16}$/.test(code)) throw new Error('ROOM_NOT_FOUND');
        codeHash = hashInvite(code);
        const invite = await prisma.roomInvite.findUnique({ where: { codeHash }, select: { roomId: true } });
        if (!invite) throw new Error('ROOM_NOT_FOUND');
        roomId = invite.roomId;
      }
      if (inviteToken !== undefined && (typeof inviteToken !== 'string' || !/^[\w-]{43}$/.test(inviteToken))) {
        res.status(404).json({ success: false, error: 'Invalid or expired room invite.' });
        return;
      }

      const result = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'membership_' + userId}))`;
        // Concurrency protection: acquire transactional lock on roomId
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${roomId}))`;

        const room = await tx.room.findUnique({
          where: { id: roomId },
          include: { participants: { where: { status: 'ACTIVE' } } },
        });

        if (!room || room.status !== 'ACTIVE') throw new Error('ROOM_NOT_FOUND');
        const isAlreadyActive = room.participants.some(p => p.userId === userId);
        if (codeHash || inviteToken || (room.isPrivate && room.creatorId !== userId && !isAlreadyActive)) {
          const credential = codeHash ? { codeHash } : inviteToken ? { tokenHash: hashInvite(inviteToken) } : null;
          const invite = credential && await tx.roomInvite.findFirst({
            where: { roomId, ...credential, expiresAt: { gt: new Date() } },
            select: { roomId: true },
          });
          if (!invite) throw new Error('ROOM_NOT_FOUND');
        }

        // Check active moderation restriction (cooldown from kick)
        const activeRestriction = await tx.roomRestriction.findFirst({
          where: {
            userId,
            roomId,
            expiresAt: { gt: new Date() },
          },
        });

        if (activeRestriction) {
          const err: any = new Error(
            `You are temporarily restricted from joining this room until ${activeRestriction.expiresAt.toLocaleTimeString()} (${activeRestriction.reason})`
          );
          err.code = 'ROOM_RESTRICTED';
          throw err;
        }

        const effectiveCap = roomCapacity(room);

        if (!isAlreadyActive && room.participants.length >= effectiveCap) {
          const err: any = new Error(
            room.category === 'INTERACTION'
              ? 'Interaction rooms have a strict maximum limit of 6 participants.'
              : 'Focus rooms have a strict maximum limit of 10 participants.'
          );
          err.code = 'ROOM_FULL';
          throw err;
        }

        if (room.category === 'INTERACTION') {
          const authorization = await tx.interactionAuthorization.findFirst({
            where: { userId, roomId, status: 'ACTIVE', expiresAt: { gt: new Date() } },
          });
          if (!authorization) {
            if ((!inviteToken && !codeHash) || confirmInteraction !== true) {
              throw new Error('INTERACTION_AUTH_REQUIRED');
            }
            await PointService.debitInteractionEntry(tx, userId, room);
          }
        }
        await tx.roomParticipant.updateMany({
          where: { userId, roomId: { not: roomId }, status: 'ACTIVE' },
          data: { status: 'LEFT', leftAt: new Date() },
        });

        const participant = await tx.roomParticipant.upsert({
          where: {
            roomId_userId: { roomId, userId },
          },
          update: {
            status: 'ACTIVE',
            leftAt: null,
            ...(isAlreadyActive ? {} : { joinedAt: new Date(), presenceExpiresAt: null }),
          },
          create: {
            roomId,
            userId,
            role: room.creatorId === userId ? 'HOST' : 'MEMBER',
            status: 'ACTIVE',
          },
          include: {
            user: {
              select: { id: true, name: true, username: true, avatarUrl: true },
            },
          },
        });

        return { participant, room };
      });

      res.setHeader('Cache-Control', 'no-store').json({ success: true, participant: result.participant, room: result.room });
    } catch (error: any) {
      if (error.message === 'ROOM_NOT_FOUND') {
        res.status(404).json({ success: false, error: 'Room not found' });
      } else if (error.message?.startsWith('INSUFFICIENT_POINTS')) {
        res.status(402).json({ success: false, error: 'You need weekly points to enter this room.' });
      } else if (error.message === 'INTERACTION_AUTH_REQUIRED') {
        res.status(402).json({ success: false, error: 'Confirm the Interaction entry cost first.' });
      } else if (error.code === 'ROOM_RESTRICTED') {
        res.status(403).json({ success: false, error: error.message, restricted: true });
      } else if (error.code === 'ROOM_FULL') {
        res.status(409).json({ success: false, error: error.message });
      } else {
        res.status(500).json({ success: false, error: error.message || 'Failed to join room' });
      }
    }
  }

  public static async allocateRoom(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user!.userId;
      const { category = 'EDUCATION', activityType = 'Deep Focus', atmosphere = 'Rainy Window' } = req.body;

      const upperCategory = String(category).toUpperCase();
      if (!['EDUCATION', 'EXERCISE', 'SIDE_QUEST', 'INTERACTION'].includes(upperCategory)) {
        res.status(400).json({ success: false, error: 'Unknown room category' });
        return;
      }
      if (upperCategory === 'INTERACTION' && req.body.confirmInteraction !== true) {
        res.status(402).json({ success: false, error: 'Confirm the Interaction entry cost first.' });
        return;
      }
      const effectiveCap = upperCategory === 'INTERACTION' ? 6 : 10;

      // Atomic allocation transaction
      const allocateTransaction = () => prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'membership_' + userId}))`;
        // Concurrency protection: serialize category allocation atomically
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'alloc_' + upperCategory}))`;

        // 1. Check if user is already actively participating in an existing room of this category
        const activeMembership = await tx.roomParticipant.findFirst({
          where: {
            userId,
            status: 'ACTIVE',
            room: {
              category: upperCategory,
              status: 'ACTIVE',
              isPrivate: false,
            },
          },
          include: {
            room: {
              include: {
                participants: {
                  where: { status: 'ACTIVE' },
                  include: {
                    user: { select: { id: true, name: true, username: true, avatarUrl: true } },
                  },
                },
              },
            },
          },
        });

        // Idempotent recovery: if user is already active in a room of this category, return it immediately
        if (activeMembership && activeMembership.room && !await tx.roomRestriction.findFirst({
          where: { userId, roomId: activeMembership.roomId, expiresAt: { gt: new Date() } },
          select: { id: true },
        })) {
          if (upperCategory === 'INTERACTION') {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${activeMembership.roomId}))`;
            await PointService.debitInteractionEntry(tx, userId, activeMembership.room);
          }
          return {
            room: {
              ...activeMembership.room,
              maxParticipants: roomCapacity(activeMembership.room),
              activeParticipantsCount: activeMembership.room.participants.length,
              participants: activeMembership.room.participants.map((p) => p.user),
            },
            participant: activeMembership,
            isNew: false,
            alreadyMember: true,
          };
        }

        // Leave any prior rooms in other categories to maintain single-room presence
        await tx.roomParticipant.updateMany({
          where: { userId, status: 'ACTIVE' },
          data: { status: 'LEFT', leftAt: new Date() },
        });

        // 2. Fetch candidate public rooms in this category with status ACTIVE
        const candidateRooms = await tx.room.findMany({
          where: {
            category: upperCategory,
            isPrivate: false,
            status: 'ACTIVE',
          },
          include: {
            participants: {
              where: { status: 'ACTIVE' },
              include: {
                user: { select: { id: true, name: true, username: true, avatarUrl: true } },
              },
            },
          },
        });

        // Query any active room restrictions for this user to avoid matching into restricted rooms
        const activeRestrictions = await tx.roomRestriction.findMany({
          where: {
            userId,
            expiresAt: { gt: new Date() },
          },
          select: { roomId: true },
        });
        const restrictedRoomIds = new Set(activeRestrictions.map((r) => r.roomId));

        // Greedily fill the fullest eligible room first. Use stable tie-breakers.
        const eligibleRooms = candidateRooms
          .filter((room) => !restrictedRoomIds.has(room.id) && room.participants.length < roomCapacity(room))
          .sort((a, b) => b.participants.length - a.participants.length ||
            a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));

        let selectedRoom: any = null;

        for (const candidate of eligibleRooms) {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${candidate.id}))`;
          // Re-verify atomic count inside transaction to prevent concurrency overfill
          const currentCount = await tx.roomParticipant.count({
            where: { roomId: candidate.id, status: 'ACTIVE' },
          });

          if (currentCount < roomCapacity(candidate)) {
            selectedRoom = candidate;
            break;
          }
        }

        // 3. If no candidate room has available capacity, dynamically create a new room!
        let isNew = false;
        if (!selectedRoom) {
          isNew = true;
          const roomPrefix = upperCategory === 'INTERACTION' ? 'INT' : upperCategory.substring(0, 3);
          const roomCount = await tx.room.count({ where: { category: upperCategory } });
          const roomNumber = roomCount + 1;
          const randomSuffix = randomUUID().slice(0, 8).toUpperCase();
          const roomCode = `${roomPrefix}-${randomSuffix}`;
          const roomName = `${upperCategory === 'EDUCATION' ? 'SEM' : upperCategory} Room #${roomNumber}`;

          selectedRoom = await tx.room.create({
            data: {
              name: roomName,
              description: `Dynamic ${upperCategory.toLowerCase()} study room created for concurrent student collaboration.`,
              category: upperCategory,
              activityType,
              atmosphere,
              isPrivate: false,
              maxParticipants: effectiveCap,
              creatorId: userId,
              roomCode,
              status: 'ACTIVE',
              defaultDuration: 50,
              defaultCamera: true,
              defaultMic: upperCategory === 'INTERACTION',
            },
            include: {
              participants: { where: { status: 'ACTIVE' } },
            },
          });
        }

        if (upperCategory === 'INTERACTION') {
          await PointService.debitInteractionEntry(tx, userId, selectedRoom);
        }

        // 4. Allocate user to the selected room
        const participant = await tx.roomParticipant.upsert({
          where: {
            roomId_userId: { roomId: selectedRoom.id, userId },
          },
          update: {
            status: 'ACTIVE',
            leftAt: null,
            joinedAt: new Date(),
            presenceExpiresAt: null,
          },
          create: {
            roomId: selectedRoom.id,
            userId,
            role: selectedRoom.creatorId === userId ? 'HOST' : 'MEMBER',
            status: 'ACTIVE',
          },
          include: {
            user: { select: { id: true, name: true, username: true, avatarUrl: true } },
          },
        });

        // Refetch active participants
        const activeParticipants = await tx.roomParticipant.findMany({
          where: { roomId: selectedRoom.id, status: 'ACTIVE' },
          include: {
            user: { select: { id: true, name: true, username: true, avatarUrl: true } },
          },
        });

        return {
          room: {
            ...selectedRoom,
            maxParticipants: roomCapacity(selectedRoom),
            activeParticipantsCount: activeParticipants.length,
            participants: activeParticipants.map((p) => p.user),
          },
          participant,
          isNew,
          alreadyMember: false,
        };
      });

      let allocation: any;
      for (let attempt = 1; attempt <= MAX_ROOM_CODE_ATTEMPTS; attempt++) {
        try {
          // Restart the entire transaction so writes from a failed allocation are rolled back.
          allocation = await allocateTransaction();
          break;
        } catch (error) {
          if (!isRoomCodeUniqueConflict(error) || attempt === MAX_ROOM_CODE_ATTEMPTS) {
            throw error;
          }
        }
      }

      logger.info('matchmaking.allocated', {
        requestId: res.getHeader('x-request-id'), userId, category: upperCategory,
        roomId: allocation.room.id, occupancy: allocation.room.activeParticipantsCount,
        created: allocation.isNew, reusedMembership: allocation.alreadyMember,
      });
      res.json({
        success: true,
        room: allocation.room,
        participant: allocation.participant,
        isNew: allocation.isNew,
        alreadyMember: allocation.alreadyMember,
      });
    } catch (error: any) {
      const insufficient = error.message?.startsWith('INSUFFICIENT_POINTS');
      logger.warn('matchmaking.failed', {
        requestId: res.getHeader('x-request-id'),
        code: insufficient ? 'INSUFFICIENT_POINTS' : error.code || error.name,
      });
      res.status(insufficient ? 402 : 500).json({
        success: false, error: insufficient ? error.message : 'Matchmaking failed. Please retry.',
      });
    }
  }

  public static async leaveRoom(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user!.userId;
      const { roomId } = req.params;

      await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'membership_' + userId}))`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${roomId}))`;
        await tx.roomParticipant.updateMany({
          where: { roomId, userId, status: 'ACTIVE' },
          data: { status: 'LEFT', leftAt: new Date() },
        });

        const remainingActive = await tx.roomParticipant.count({
          where: { roomId, status: 'ACTIVE' },
        });

        // When all participants have left, ensure room is marked ACTIVE & reusable for subsequent cohorts
        if (remainingActive === 0) {
          await tx.room.update({
            where: { id: roomId },
            data: { status: 'ACTIVE', updatedAt: new Date() },
          });
        }
      });

      res.json({ success: true, message: 'Left room successfully' });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message || 'Failed to leave room' });
    }
  }
}
