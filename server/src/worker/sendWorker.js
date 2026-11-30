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
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function processOne() {
  const now = new Date();
  const job = await SendJob.findOneAndUpdate({ status: 'queued', dueAt: { $lte: now } }, { $set: { status: 'processing', claimId: crypto.randomUUID() }, $inc: { attempts: 1 } }, { sort: { dueAt: 1 }, new: true });
  if (!job) return false;
  try {
    const [prospect, campaign, mailbox] = await Promise.all([Prospect.findById(job.prospect), Campaign.findById(job.campaign), job.mailbox ? Mailbox.findById(job.mailbox) : null]);
    if (!prospect || prospect.status === 'replied' || !campaign || campaign.status !== 'active') { job.status = 'cancelled'; await job.save(); return true; }
    if (job.step >= campaign.steps.length) { job.status = 'cancelled'; await job.save(); return true; }
    const start = new Date(); start.setUTCHours(0,0,0,0);
    if (mailbox) {
      const count = await SendJob.countDocuments({ mailbox: mailbox._id, status: 'sent', updatedAt: { $gte: start } });
      if (count >= dailyLimit) { job.status = 'queued'; job.dueAt = new Date(start.getTime() + 86400000); await job.save(); return true; }
    }
    // Recheck reply status immediately before provider call.
    const fresh = await Prospect.findById(prospect._id);
    if (!fresh || fresh.status === 'replied') { job.status = 'cancelled'; await job.save(); return true; }
    const step = campaign.steps[job.step];
    const result = await sendNylasEmail({ grantId: mailbox?.grantId, to: prospect.email, subject: renderTemplate(step.subject, prospect), body: renderTemplate(step.body, prospect) });
    job.status = 'sent'; job.providerMessageId = result.id; job.providerThreadId = result.threadId; job.lastError = result.simulated ? 'DRY RUN: simulated, no email sent' : undefined; await job.save();
    if (result.simulated) console.log(`[DRY RUN] Would send step ${job.step + 1} to ${prospect.email}`);
    if (prospect.status !== 'replied' && job.step + 1 < campaign.steps.length) {
      const next = campaign.steps[job.step + 1];
      await SendJob.create({ user: job.user, campaign: job.campaign, prospect: job.prospect, mailbox: job.mailbox, step: job.step + 1, dueAt: new Date(Date.now() + Number(next.delayMinutes || 0) * 60000), status: 'queued' });
      prospect.currentStep = job.step + 1; await prospect.save();
    } else if (prospect.status !== 'replied') { prospect.status = 'completed'; await prospect.save(); }
  } catch (error) {
    job.lastError = error.message;
    if (job.attempts >= maxAttempts) job.status = 'failed';
    else { job.status = 'queued'; job.dueAt = new Date(Date.now() + Math.min(60, 2 ** job.attempts) * 60000); }
    await job.save();
    console.error('Send job failed:', error.message);
  }
  return true;
}
async function main() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/mini_outreach');
  console.log(`Worker started (DRY_RUN=${process.env.DRY_RUN !== 'false'})`);
  while (true) { const worked = await processOne(); if (!worked) await sleep(pollMs); }
}
main().catch(err => { console.error(err); process.exit(1); });
