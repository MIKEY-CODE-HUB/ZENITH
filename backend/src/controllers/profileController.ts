import { Response } from 'express';
import sharp from 'sharp';
import { Prisma } from '@prisma/client';
import { AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { prisma } from '../config/prisma.js';
import { StreakAchievementService } from '../services/streakAchievementService.js';
import { logger } from '../config/logger.js';

const editableFields = new Set(['username', 'avatarUrl']);
const accountFields = { id: true, name: true, username: true, avatarUrl: true } as const;

export class ProfileController {
  static async update(req: AuthenticatedRequest, res: Response): Promise<void> {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.keys(body).length ||
        Object.keys(body).some(key => !editableFields.has(key))) {
      res.status(400).json({ success: false, error: 'Only your username and profile photo can be changed here.' });
      return;
    }
    const data: { username?: string; avatarUrl?: string | null } = {};
    if ('username' in body) {
      if (typeof body.username !== 'string' || !/^[a-z0-9_]{3,24}$/.test(body.username.trim().toLowerCase())) {
        res.status(400).json({ success: false, error: 'Use 3–24 letters, numbers or underscores for your username.' });
        return;
      }
      data.username = body.username.trim().toLowerCase();
    }
    if ('avatarUrl' in body) {
      if (body.avatarUrl === null) data.avatarUrl = null;
      else {
        const photo = body.avatarUrl;
        const prefix = 'data:image/jpeg;base64,';
        if (typeof photo !== 'string' || photo.length > 88_000 || !photo.startsWith(prefix) ||
            !/^[A-Za-z0-9+/]+={0,2}$/.test(photo.slice(prefix.length))) {
          res.status(400).json({ success: false, error: 'Upload a JPEG, PNG or WebP photo using the photo picker.' });
          return;
        }
        const bytes = Buffer.from(photo.slice(prefix.length), 'base64');
        if (bytes.length > 65_536 || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 ||
            bytes[2] !== 0xff || bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9 ||
            bytes.toString('base64') !== photo.slice(prefix.length)) {
          res.status(400).json({ success: false, error: 'This photo could not be saved. Choose another photo.' });
          return;
        }
        try {
          const cleanPhoto = await sharp(bytes, { limitInputPixels: 512 * 512, failOn: 'warning' })
            .rotate().resize(256, 256, { fit: 'cover' }).jpeg({ quality: 82 }).toBuffer();
          data.avatarUrl = prefix + cleanPhoto.toString('base64');
        } catch {
          res.status(400).json({ success: false, error: 'This photo could not be read. Choose another photo.' });
          return;
        }
      }
    }
    try {
      const user = await prisma.user.update({ where: { id: req.user!.userId }, data, select: accountFields });
      res.json({ success: true, user });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          res.status(409).json({ success: false, error: 'That username is taken. Try another one.' });
          return;
        }
        if (error.code === 'P2025') {
          res.status(404).json({ success: false, error: 'Account not found.' });
          return;
        }
      }
      logger.error('profile.update_failed');
      res.status(500).json({ success: false, error: 'Could not save your profile. Please try again.' });
    }
  }

  static async member(req: AuthenticatedRequest, res: Response): Promise<void> {
    res.setHeader('Cache-Control', 'no-store');
    const id = req.params.id;
    if (!/^[a-f0-9-]{36}$/i.test(id)) {
      res.status(404).json({ success: false, error: 'Member not found.' });
      return;
    }
    try {
      const user = await prisma.user.findUnique({
        where: { id }, select: {
          ...accountFields, preferredActivity: true, createdAt: true,
          settings: { select: { showFocusScore: true, activityVisibility: true } },
          userAchievements: { orderBy: { unlockedAt: 'desc' }, select: {
            id: true, unlockedAt: true,
            achievement: { select: { title: true, description: true, icon: true, category: true } },
          } },
        },
      });
      if (!user) {
        res.status(404).json({ success: false, error: 'Member not found.' });
        return;
      }
      const isOwner = req.user!.userId === id;
      const statsVisible = isOwner || user.settings?.activityVisibility !== 'Private';
      const scoreVisible = isOwner || user.settings?.showFocusScore !== false;
      const days = Array.from({ length: 7 }, (_, index) => {
        const date = new Date();
        date.setUTCHours(0, 0, 0, 0);
        date.setUTCDate(date.getUTCDate() - (6 - index));
        return { date: date.toISOString().slice(0, 10), focusedMinutes: 0, sessions: 0 };
      });
      let stats = null;
      if (statsVisible) {
        const [totals, recent, streak] = await Promise.all([
          prisma.focusSession.aggregate({ where: { userId: id, status: 'COMPLETED' },
            _count: { id: true }, _sum: { focusedDuration: true },
            _avg: { focusScore: true }, _max: { focusScore: true, focusedDuration: true } }),
          prisma.focusSession.findMany({ where: { userId: id, status: 'COMPLETED', startTime: { gte: new Date(days[0].date) } },
            select: { startTime: true, focusedDuration: true } }),
          StreakAchievementService.calculateStreak(id),
        ]);
        for (const session of recent) {
          const day = days.find(item => item.date === session.startTime.toISOString().slice(0, 10));
          if (day) { day.focusedMinutes += session.focusedDuration / 60; day.sessions++; }
        }
        for (const day of days) day.focusedMinutes = Math.round(day.focusedMinutes);
        stats = {
          totalFocusedMinutes: Math.round((totals._sum.focusedDuration ?? 0) / 60),
          totalSessionsCount: totals._count.id, currentStreak: streak,
          averageFocusScore: scoreVisible ? Math.round((totals._avg.focusScore ?? 0) * 10) / 10 : null,
          bestFocusScore: scoreVisible ? Math.round((totals._max.focusScore ?? 0) * 10) / 10 : null,
          longestSessionMinutes: Math.round((totals._max.focusedDuration ?? 0) / 60),
        };
      }
      res.json({ success: true, profile: {
        id: user.id, name: user.name, username: user.username, avatarUrl: user.avatarUrl,
        createdAt: user.createdAt,
        preferredActivity: isOwner || user.settings?.activityVisibility === 'Public' ? user.preferredActivity : null,
        stats, weeklyActivity: statsVisible ? days : null,
        userAchievements: statsVisible ? user.userAchievements : [],
      } });
    } catch {
      logger.error('profile.member_failed');
      res.status(500).json({ success: false, error: 'Could not load this profile. Please try again.' });
    }
  }
}
