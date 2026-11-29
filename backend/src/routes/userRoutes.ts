import { Router } from 'express';
import { ProfileController } from '../controllers/profileController.js';
import { UserController } from '../controllers/userController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = Router();

router.patch('/profile', authMiddleware, ProfileController.update);
router.get('/:id/profile', authMiddleware, ProfileController.member);
router.get('/profile', authMiddleware, UserController.getProfile);
router.get('/export', authMiddleware, UserController.exportData);
router.put('/settings', authMiddleware, UserController.updateSettings);
router.post('/theme-proposal', authMiddleware, UserController.generateThemeProposal);
router.get('/leaderboard', authMiddleware, UserController.getLeaderboard);

export default router;
