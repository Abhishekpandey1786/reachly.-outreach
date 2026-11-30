import mongoose from 'mongoose';
const schema = new mongoose.Schema({ user: mongoose.Schema.Types.ObjectId, campaign: mongoose.Schema.Types.ObjectId, prospect: mongoose.Schema.Types.ObjectId, mailbox: mongoose.Schema.Types.ObjectId, providerMessageId: { type: String, unique: true, sparse: true }, sender: String, subject: String, body: String, classification: { type: String, enum: ['INTERESTED','NOT_INTERESTED','OOO_AUTOMATED','OTHER'], default: 'OTHER' }, receivedAt: { type: Date, default: Date.now } }, { timestamps: true });
export default mongoose.model('Reply', schema);
