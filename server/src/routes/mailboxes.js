import { Router } from 'express';
import crypto from 'node:crypto';
import axios from 'axios';
import auth from '../middleware/auth.js';
import Mailbox from '../models/Mailbox.js';
const router = Router();
router.get('/', auth, async (req, res) => res.json(await Mailbox.find({ user: req.userId, connected: true }).select('-grantId')));
router.get('/nylas/connect', auth, async (req, res) => {
  if (!process.env.NYLAS_CLIENT_ID) return res.status(400).json({ message: 'Configure NYLAS_CLIENT_ID first' });
  const state = crypto.randomBytes(18).toString('hex');
  // Store state in a short-lived signed token; callback verifies it.
  const jwt = (await import('jsonwebtoken')).default;
  const signedState = jwt.sign({ userId: req.userId, nonce: state }, process.env.JWT_SECRET, { expiresIn: '10m' });
  const params = new URLSearchParams({ client_id: process.env.NYLAS_CLIENT_ID, redirect_uri: process.env.NYLAS_CALLBACK_URI, response_type: 'code', access_type: 'offline', state: signedState });
  res.json({ url: `https://api.us.nylas.com/v3/connect/auth?${params}` });
});
router.get('/nylas/callback', async (req, res) => {
  try {
    const jwt = (await import('jsonwebtoken')).default;
    const state = jwt.verify(req.query.state, process.env.JWT_SECRET);
   const { data } = await axios.post(
  `${process.env.NYLAS_API_BASE || 'https://api.us.nylas.com/v3'}/connect/token`,
  {
    client_id: process.env.NYLAS_CLIENT_ID,
    client_secret: process.env.NYLAS_CLIENT_SECRET,
    grant_type: 'authorization_code',
    code: req.query.code,
    redirect_uri: process.env.NYLAS_CALLBACK_URI
  },
  {
    headers: {
      'Content-Type': 'application/json'
    }
  }
);
    const grantId = data.grant_id;
    await Mailbox.findOneAndUpdate({ user: state.userId, grantId }, { user: state.userId, grantId, email: data.email || data.email_address, connected: true }, { upsert: true, new: true });
    res.redirect(`${process.env.CLIENT_URL}/mailboxes?connected=1`);
  } catch (e) { res.redirect(`${process.env.CLIENT_URL}/mailboxes?error=oauth`); }
});
router.delete('/:id', auth, async (req, res) => { await Mailbox.findOneAndUpdate({ _id: req.params.id, user: req.userId }, { connected: false }); res.json({ ok: true }); });
export default router;
