
import 'dotenv/config';
import mongoose from 'mongoose';
import crypto from 'node:crypto';

import SendJob from '../models/SendJob.js';
import Prospect from '../models/Prospect.js';
import Campaign from '../models/Campaign.js';
import Mailbox from '../models/Mailbox.js';

import { sendNylasEmail } from '../services/nylas.js';
import { renderTemplate } from '../services/classify.js';

const pollMs = Number(process.env.WORKER_POLL_MS || 10000);
const maxAttempts = Number(process.env.MAX_SEND_ATTEMPTS || 3);
const dailyLimit = Number(process.env.DAILY_SEND_LIMIT || 20);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function processOne() {
  const now = new Date();

  // Atomically claim one due job.
  const job = await SendJob.findOneAndUpdate(
    {
      status: 'queued',
      dueAt: { $lte: now }
    },
    {
      $set: {
        status: 'processing',
        claimId: crypto.randomUUID()
      },
      $inc: { attempts: 1 }
    },
    {
      sort: { dueAt: 1 },
      new: true
    }
  );

  if (!job) return false;

  console.log(
    `[CLAIMED] Job ${job._id}, step ${job.step + 1}, attempt ${job.attempts}`
  );

  try {
    const [prospect, campaign, mailbox] = await Promise.all([
      Prospect.findById(job.prospect),
      Campaign.findById(job.campaign),
      job.mailbox ? Mailbox.findById(job.mailbox) : null
    ]);

    if (!prospect) throw new Error('Prospect not found');
    if (!campaign) throw new Error('Campaign not found');

    if (prospect.status === 'replied') {
      job.status = 'cancelled';
      job.lastError = 'Prospect already replied';
      await job.save();
      return true;
    }

    if (campaign.status !== 'active') {
      job.status = 'cancelled';
      job.lastError = 'Campaign is not active';
      await job.save();
      return true;
    }

    if (job.step >= campaign.steps.length) {
      job.status = 'cancelled';
      job.lastError = 'Campaign step does not exist';
      await job.save();
      return true;
    }

    // Require a connected mailbox for live sending.
    if (process.env.DRY_RUN === 'false') {
      if (!mailbox || !mailbox.connected || !mailbox.grantId) {
        throw new Error('Connected Nylas mailbox or grantId missing');
      }

      if (!process.env.NYLAS_API_KEY) {
        throw new Error('NYLAS_API_KEY missing');
      }
    }

    if (!prospect.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(prospect.email)) {
      throw new Error(`Invalid recipient email: ${prospect.email}`);
    }

    // Daily sending limit (UTC).
    if (mailbox && process.env.DRY_RUN === 'false') {
      const start = new Date();
      start.setUTCHours(0, 0, 0, 0);

      const sentToday = await SendJob.countDocuments({
        mailbox: mailbox._id,
        status: 'sent',
        updatedAt: { $gte: start },
        lastError: { $ne: 'DRY RUN: simulated, no email sent' }
      });

      if (sentToday >= dailyLimit) {
        job.status = 'queued';
        job.dueAt = new Date(start.getTime() + 86400000);
        job.lastError = 'Daily sending limit reached';
        await job.save();
        return true;
      }
    }

    // Recheck reply before sending.
    const freshProspect = await Prospect.findById(prospect._id);

    if (!freshProspect || freshProspect.status === 'replied') {
      job.status = 'cancelled';
      job.lastError = 'Prospect replied before sending';
      await job.save();
      return true;
    }

    const step = campaign.steps[job.step];

    if (!step) throw new Error('Campaign step missing');

    const subject = renderTemplate(step.subject, freshProspect);
    const body = renderTemplate(step.body, freshProspect);

    const result = await sendNylasEmail({
      grantId: mailbox?.grantId,
      to: freshProspect.email,
      subject,
      body
    });

    // Mark successful provider response.
    job.status = 'sent';
    job.providerMessageId = result.id;
    job.providerThreadId = result.threadId || undefined;
    job.lastError = result.simulated
      ? 'DRY RUN: simulated, no email sent'
      : undefined;

    await job.save();

    console.log(
      result.simulated
        ? `[DRY RUN] ${freshProspect.email}`
        : `[SENT] ${freshProspect.email}`
    );

    // Schedule next step.
    if (job.step + 1 < campaign.steps.length) {
      const nextStep = campaign.steps[job.step + 1];

      await SendJob.create({
        user: job.user,
        campaign: job.campaign,
        prospect: job.prospect,
        mailbox: job.mailbox,
        step: job.step + 1,
        dueAt: new Date(
          Date.now() + Number(nextStep.delayMinutes || 0) * 60000
        ),
        status: 'queued'
      });

      freshProspect.currentStep = job.step + 1;
      await freshProspect.save();
    } else {
      freshProspect.status = 'completed';
      await freshProspect.save();
    }

  } catch (error) {
    console.error('[SEND ERROR]', error.response?.data || error.message);

    job.lastError =
      error.response?.data?.message || error.message;

    if (job.attempts >= maxAttempts) {
      job.status = 'failed';

      await Prospect.updateOne(
        { _id: job.prospect, status: { $ne: 'replied' } },
        { $set: { status: 'failed' } }
      );
    } else {
      job.status = 'queued';

      const retryMinutes = Math.min(
        60,
        2 ** job.attempts
      );

      job.dueAt = new Date(
        Date.now() + retryMinutes * 60000
      );
    }

    await job.save();
  }

  return true;
}

async function main() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI environment variable is missing');
  }

  await mongoose.connect(process.env.MONGODB_URI);

  console.log('[WORKER] MongoDB connected');
  console.log(
    `[WORKER] Started | DRY_RUN=${process.env.DRY_RUN !== 'false'}`
  );

  while (true) {
    try {
      const worked = await processOne();

      if (!worked) {
        await sleep(pollMs);
      }
    } catch (error) {
      console.error('[WORKER LOOP ERROR]', error.message);
      await sleep(pollMs);
    }
  }
}

main().catch(error => {
  console.error('[WORKER STARTUP FAILED]', error);
  process.exit(1);
});
