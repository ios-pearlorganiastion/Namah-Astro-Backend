const mongoose = require('mongoose');

const partnerTaxProfileSchema = new mongoose.Schema({
    partnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Partner', required: true, unique: true },
    panEncrypted: { type: String, default: null },
    panMasked: { type: String, default: null },
    nameOnPan: { type: String, default: null, trim: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
}, { timestamps: true });

module.exports = mongoose.model('PartnerTaxProfile', partnerTaxProfileSchema);
