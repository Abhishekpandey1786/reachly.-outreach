import mongoose from 'mongoose';
const stepSchema = new mongoose.Schema({ order: Number, subject: String, body: String, delayMinutes: { type: Number, default: 0 } }, { _id: true });
const schema = new mongoose.Schema({ user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, mailbox: { type: mongoose.Schema.Types.ObjectId, ref: 'Mailbox' }, name: { type: String, required: true }, status: { type: String, enum: ['draft','active','paused','completed'], default: 'draft' }, steps: [stepSchema] }, { timestamps: true });
export default mongoose.model('Campaign', schema);
