import mongoose from 'mongoose';

/** A prescription a doctor writes often and wants to reuse. */
const rxTemplateSchema = new mongoose.Schema(
  {
    docId: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    diagnosis: { type: String, default: '', maxlength: 2000 },
    medicines: { type: [String], default: [] },
    notes: { type: String, default: '', maxlength: 2000 },
  },
  { timestamps: true }
);
rxTemplateSchema.index({ docId: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export default mongoose.models.rxtemplate || mongoose.model('rxtemplate', rxTemplateSchema);
