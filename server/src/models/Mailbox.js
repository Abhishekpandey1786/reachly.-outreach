import mongoose from 'mongoose';
const schema = new mongoose.Schema({ user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, email: String, grantId: String, provider: { type: String, default: 'nylas' }, connected: { type: Boolean, default: true } }, { timestamps: true });
export default mongoose.model('Mailbox', schema);
