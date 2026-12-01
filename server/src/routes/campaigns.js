import { Router } from 'express';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import auth from '../middleware/auth.js';
import Campaign from '../models/Campaign.js';
import Prospect from '../models/Prospect.js';
import Mailbox from '../models/Mailbox.js';
import SendJob from '../models/SendJob.js';
import Reply from '../models/Reply.js';
const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });
router.use(auth);
router.get('/', async (req, res) => res.json(await Campaign.find({ user: req.userId }).sort({ createdAt: -1 })));
router.post('/', async (req, res) => {
  const { name, mailbox, steps } = req.body;
  if (!name || !Array.isArray(steps) || steps.length < 2 || steps.some(s => !s.subject || !s.body)) return res.status(400).json({ message: 'Campaign name and at least two complete steps are required' });
  if (mailbox && !(await Mailbox.findOne({ _id: mailbox, user: req.userId, connected: true }))) return res.status(400).json({ message: 'Mailbox not found or disconnected' });
  const campaign = await Campaign.create({ user: req.userId, name, mailbox: mailbox || undefined, steps: steps.map((s, i) => ({ ...s, order: i + 1, delayMinutes: Number(s.delayMinutes || 0) })) });
  res.status(201).json(campaign);
});
router.get('/:id', async (req, res) => {
  const campaign = await Campaign.findOne({ _id: req.params.id, user: req.userId });
  if (!campaign) return res.status(404).json({ message: 'Campaign not found' });
  const prospects = await Prospect.find({ campaign: campaign._id });
  res.json({ campaign, prospects });
});
router.post('/:id/import', upload.single('file'), async (req, res) => {
  const campaign = await Campaign.findOne({ _id: req.params.id, user: req.userId });
  if (!campaign) return res.status(404).json({ message: 'Campaign not found' });
  if (!req.file) return res.status(400).json({ message: 'CSV file is required' });
  try {
    const rows = parse(req.file.buffer.toString('utf8'), { columns: true, skip_empty_lines: true, trim: true, bom: true });
    const valid = rows.filter(r => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((r.email || '').toLowerCase()) && r.firstName);
    let imported = 0, duplicates = 0;
    for (const row of valid) {
      try { await Prospect.create({ user: req.userId, campaign: campaign._id, firstName: row.firstName, lastName: row.lastName || '', email: row.email.toLowerCase(), company: row.company || '', title: row.title || '' }); imported++; }
      catch (e) { if (e.code === 11000) duplicates++; else throw e; }
    }
    res.json({ imported, duplicates, invalid: rows.length - valid.length, totalRows: rows.length });
  } catch { res.status(400).json({ message: 'Could not parse CSV. Expected firstName,lastName,email,company,title columns.' }); }
});
router.post('/:id/activate', async (req, res) => {
  try {
    const campaign = await Campaign.findOne({
      _id: req.params.id,
      user: req.userId
    });

    if (!campaign) {
      return res.status(404).json({
        message: 'Campaign not found'
      });
    }

    if (campaign.status === 'active') {
      return res.status(409).json({
        message: 'Campaign is already active'
      });
    }

    // Live sending requires an attached connected mailbox.
    let mailbox = null;

    if (campaign.mailbox) {
      mailbox = await Mailbox.findOne({
        _id: campaign.mailbox,
        user: req.userId,
        connected: true
      });
    }

    if (process.env.DRY_RUN === 'false') {
      if (!mailbox || !mailbox.grantId) {
        return res.status(400).json({
          message: 'Please connect and select a valid Nylas mailbox first'
        });
      }

      if (!process.env.NYLAS_API_KEY) {
        return res.status(500).json({
          message: 'NYLAS_API_KEY is missing on backend'
        });
      }
    }

    const prospects = await Prospect.find({
      campaign: campaign._id,
      status: 'pending'
    });

    if (!prospects.length) {
      return res.status(400).json({
        message: 'No pending prospects found. Import prospects first.'
      });
    }

    const jobs = prospects.map((prospect) => ({
      user: req.userId,
      campaign: campaign._id,
      prospect: prospect._id,
      mailbox: mailbox?._id,
      step: 0,
      dueAt: new Date(),
      status: 'queued',
      attempts: 0
    }));

    // Avoid duplicate jobs.
    const existingJobs = await SendJob.find({
      campaign: campaign._id,
      step: 0,
      prospect: { $in: prospects.map((p) => p._id) }
    }).select('prospect');

    const existingIds = new Set(
      existingJobs.map((j) => j.prospect.toString())
    );

    const newJobs = jobs.filter(
      (j) => !existingIds.has(j.prospect.toString())
    );

    if (newJobs.length) {
      await SendJob.insertMany(newJobs);
    }

    await Prospect.updateMany(
      {
        _id: { $in: prospects.map((p) => p._id) },
        status: 'pending'
      },
      {
        $set: { status: 'active' }
      }
    );

    campaign.status = 'active';
    await campaign.save();

    res.json({
      message: 'Campaign activated successfully',
      scheduled: newJobs.length,
      mailbox: mailbox?.email || 'DRY RUN',
      mode: process.env.DRY_RUN === 'false'
        ? 'LIVE'
        : 'DRY RUN'
    });
  } catch (error) {
    console.error('CAMPAIGN ACTIVATION ERROR:', error);

    res.status(500).json({
      message: 'Could not activate campaign'
    });
  }
});
router.get('/:id/replies', async (req, res) => res.json(await Reply.find({ campaign: req.params.id, user: req.userId }).sort({ receivedAt: -1 })));
export default router;
