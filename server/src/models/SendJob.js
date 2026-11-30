import mongoose from 'mongoose';
const schema = new mongoose.Schema({ user: mongoose.Schema.Types.ObjectId, campaign: mongoose.Schema.Types.ObjectId, prospect: mongoose.Schema.Types.ObjectId, mailbox: mongoose.Schema.Types.ObjectId, step: Number, dueAt: Date, status: { type: String, enum: ['queued','processing','sent','failed','cancelled'], default: 'queued' }, attempts: { type: Number, default: 0 }, lastError: String, providerMessageId: String, providerThreadId: String, claimId: String }, { timestamps: true });
schema.index({ status: 1, dueAt: 1 });
schema.index({ campaign: 1, prospect: 1, step: 1 }, { unique: true });
export default mongoose.model('SendJob', schema);
