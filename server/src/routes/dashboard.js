import { Router } from 'express';
import auth from '../middleware/auth.js';
import Campaign from '../models/Campaign.js';
import Prospect from '../models/Prospect.js';
import SendJob from '../models/SendJob.js';
import Reply from '../models/Reply.js';
const router = Router();
router.use(auth);
router.get('/', async (req, res) => {
  const user = req.userId;
  const [prospects, sent, replies, interested, failed, activeCampaigns, recentCampaigns] = await Promise.all([
    Prospect.countDocuments({ user }), SendJob.countDocuments({ user, status: 'sent' }), Reply.countDocuments({ user }), Reply.countDocuments({ user, classification: 'INTERESTED' }), SendJob.countDocuments({ user, status: 'failed' }), Campaign.countDocuments({ user, status: 'active' }), Campaign.find({ user }).sort({ createdAt: -1 }).limit(5)
  ]);
  res.json({ prospects, sent, replies, interested, failed, activeCampaigns, recentCampaigns });
});
export default router;
