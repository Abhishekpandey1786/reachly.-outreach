import mongoose from 'mongoose';
const schema = new mongoose.Schema({ user: mongoose.Schema.Types.ObjectId, campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign' }, firstName: String, lastName: String, email: { type: String, lowercase: true }, company: String, title: String, status: { type: String, enum: ['pending','active','replied','completed','failed'], default: 'pending' }, currentStep: { type: Number, default: 0 }, repliedAt: Date }, { timestamps: true });
schema.index({ campaign: 1, email: 1 }, { unique: true });
export default mongoose.model('Prospect', schema);
