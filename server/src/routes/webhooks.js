import { Router } from 'express';
import crypto from 'node:crypto';
import Campaign from '../models/Campaign.js';
import Prospect from '../models/Prospect.js';
import SendJob from '../models/SendJob.js';
import Reply from '../models/Reply.js';
import Mailbox from '../models/Mailbox.js';
import { classifyReply } from '../services/classify.js';
const router = Router();
router.get('/nylas', (req, res) => {
  // Nylas webhook URL verification challenge.
  if (req.query.challenge) return res.status(200).send(req.query.challenge);
  res.sendStatus(200);
});
router.post('/nylas', async (req, res) => {
  try {
    const secret = process.env.NYLAS_WEBHOOK_SECRET;
    const signature = req.headers['x-nylas-signature'];
    if (secret && signature) {
      const expected = crypto.createHmac('sha256', secret).update(JSON.stringify(req.body)).digest('hex');
      if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return res.sendStatus(401);
    } else if (secret && !signature) return res.sendStatus(401);
    const event = req.body?.data || req.body;
    const message = event?.object || event?.message || event;
    const messageId = message?.id || message?.message_id;
    const sender = message?.from?.[0]?.email || message?.from?.[0]?.email_address || message?.sender?.email;
    const grantId = event?.grant_id || message?.grant_id;
    if (!messageId || !sender) return res.sendStatus(200);
    const existing = await Reply.findOne({ providerMessageId: messageId });
    if (existing) return res.sendStatus(200);
    const mailbox = await Mailbox.findOne({ grantId, connected: true });
    if (!mailbox) return res.sendStatus(200);
    const prospect = await Prospect.findOne({ user: mailbox.user, email: sender.toLowerCase(), status: 'active' }).sort({ updatedAt: -1 });
    if (!prospect) return res.sendStatus(200);
    const campaign = await Campaign.findOne({ _id: prospect.campaign, user: mailbox.user });
    if (!campaign) return res.sendStatus(200);
    const body = message?.body || message?.snippet || message?.text_body || '';
    await Reply.create({ user: mailbox.user, campaign: campaign._id, prospect: prospect._id, mailbox: mailbox._id, providerMessageId: messageId, sender, subject: message?.subject || '', body, classification: classifyReply(body) });
    prospect.status = 'replied'; prospect.repliedAt = new Date(); await prospect.save();
    await SendJob.updateMany({ prospect: prospect._id, status: 'queued' }, { status: 'cancelled', lastError: 'Cancelled because prospect replied' });
    return res.sendStatus(200);
  } catch (e) { console.error('Webhook processing error:', e.message); return res.sendStatus(200); }
});
export default router;
