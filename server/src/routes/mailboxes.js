
import { Router } from 'express';
import crypto from 'node:crypto';
import axios from 'axios';
import auth from '../middleware/auth.js';
import Mailbox from '../models/Mailbox.js';
import jwt from 'jsonwebtoken';

const router = Router();

const CLIENT_URL = (process.env.CLIENT_URL || '').replace(/\/$/, '');
const NYLAS_API_BASE = (
  process.env.NYLAS_API_BASE || 'https://api.us.nylas.com/v3'
).replace(/\/$/, '');

router.get('/', auth, async (req, res) => {
  try {
    const mailboxes = await Mailbox.find({
      user: req.userId,
      connected: true
    }).select('-grantId');

    res.json(mailboxes);
  } catch (error) {
    console.error('MAILBOX LIST ERROR:', error.message);
    res.status(500).json({ message: 'Could not load mailboxes' });
  }
});

router.get('/nylas/connect', auth, async (req, res) => {
  try {
    if (
      !process.env.NYLAS_CLIENT_ID ||
      !process.env.NYLAS_CALLBACK_URI ||
      !process.env.JWT_SECRET
    ) {
      return res.status(400).json({
        message: 'Nylas OAuth environment variables are missing'
      });
    }

    const state = jwt.sign(
      {
        userId: req.userId,
        nonce: crypto.randomBytes(18).toString('hex')
      },
      process.env.JWT_SECRET,
      { expiresIn: '10m' }
    );

    const params = new URLSearchParams({
      client_id: process.env.NYLAS_CLIENT_ID,
      redirect_uri: process.env.NYLAS_CALLBACK_URI,
      response_type: 'code',
      access_type: 'offline',
      state
    });

    res.json({
      url: `https://api.us.nylas.com/v3/connect/auth?${params.toString()}`
    });
  } catch (error) {
    console.error('NYLAS CONNECT ERROR:', error.message);
    res.status(500).json({
      message: 'Could not start Nylas connection'
    });
  }
});

router.get('/nylas/callback', async (req, res) => {
  try {
    if (req.query.error) {
      console.error('NYLAS AUTH ERROR:', req.query.error);
      return res.redirect(`${CLIENT_URL}/mailboxes?error=oauth`);
    }

    if (!req.query.code || !req.query.state) {
      throw new Error('Missing OAuth code or state');
    }

    const state = jwt.verify(
      req.query.state,
      process.env.JWT_SECRET
    );

    if (!state.userId || !state.nonce) {
      throw new Error('Invalid OAuth state');
    }

    if (!process.env.NYLAS_CLIENT_SECRET) {
      throw new Error('NYLAS_CLIENT_SECRET is missing');
    }

    const { data } = await axios.post(
      `${NYLAS_API_BASE}/connect/token`,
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

    if (!data.grant_id) {
      throw new Error('Nylas did not return grant_id');
    }

    await Mailbox.findOneAndUpdate(
      {
        user: state.userId,
        grantId: data.grant_id
      },
      {
        user: state.userId,
        grantId: data.grant_id,
        email: data.email || data.email_address,
        connected: true
      },
      {
        upsert: true,
        new: true
      }
    );

    res.redirect(`${CLIENT_URL}/mailboxes?connected=1`);

  } catch (error) {
    console.error('NYLAS OAUTH CALLBACK ERROR:', {
      message: error.message,
      response: error.response?.data,
      status: error.response?.status
    });

    res.redirect(`${CLIENT_URL}/mailboxes?error=oauth`);
  }
});

router.delete('/:id', auth, async (req, res) => {
  try {
    await Mailbox.findOneAndUpdate(
      {
        _id: req.params.id,
        user: req.userId
      },
      {
        connected: false
      }
    );

    res.json({ ok: true });
  } catch (error) {
    console.error('MAILBOX DISCONNECT ERROR:', error.message);
    res.status(500).json({
      message: 'Could not disconnect mailbox'
    });
  }
});

export default router;
