const mongoose = require('mongoose');
const EarningLedger = require('../../models/Commission/EarningLedger');
const Partner = require('../../models/Partner/Partner');
const { resolveRange, previousRange, granularityFor } = require('../../services/earnings/dateRange');
const queries = require('../../services/earnings/earningsQueries');

const MAX_EXPORT_ROWS = 50000;

const readFilters = (query) => ({
    serviceType: query.serviceType,
    partnerKind: query.kind,
    partnerId: query.partnerId,
    mode: query.mode
});

const parseRequest = (req, res) => {
    const range = resolveRange({ preset: req.query.preset, from: req.query.from, to: req.query.to });
    if (range.error) {
        res.status(400).json({ success: false, message: range.error });
        return null;
    }
    const filters = readFilters(req.query);
    if (filters.partnerId && !mongoose.isValidObjectId(filters.partnerId)) {
        res.status(400).json({ success: false, message: 'Invalid partner id.' });
        return null;
    }
    return { range, filters };
};

const describeRange = (range) => ({
    preset: range.preset,
    from: range.fromLabel,
    to: range.toLabel,
    days: range.days
});

const change = (current, previous) => {
    if (!previous) return current ? null : 0;
    return Math.round(((current - previous) / previous) * 1000) / 10;
};

const summary = async (req, res) => {
    try {
        const parsed = parseRequest(req, res);
        if (!parsed) return undefined;
        const { range, filters } = parsed;
        const totals = await queries.getTotals(range, filters);
        const data = { range: describeRange(range), totals };

        if (req.query.compare === '1') {
            const previous = previousRange(range);
            const before = await queries.getTotals(previous, filters);
            data.previous = { range: { from: previous.fromLabel, to: previous.toLabel, days: previous.days }, totals: before };
            data.change = {
                gross: change(totals.gross, before.gross),
                commission: change(totals.commission, before.commission),
                partnerShare: change(totals.partnerShare, before.partnerShare),
                sessions: change(totals.sessions, before.sessions)
            };
        }
        return res.status(200).json({ success: true, data });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const timeseries = async (req, res) => {
    try {
        const parsed = parseRequest(req, res);
        if (!parsed) return undefined;
        const { range, filters } = parsed;
        const granularity = granularityFor(range.days);
        const points = await queries.getTimeseries(range, filters, granularity);
        return res.status(200).json({ success: true, data: { range: describeRange(range), granularity, points } });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const byService = async (req, res) => {
    try {
        const parsed = parseRequest(req, res);
        if (!parsed) return undefined;
        const rows = await queries.getByService(parsed.range, parsed.filters);
        return res.status(200).json({ success: true, data: { range: describeRange(parsed.range), rows } });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const byPartner = async (req, res) => {
    try {
        const parsed = parseRequest(req, res);
        if (!parsed) return undefined;
        const result = await queries.getByPartner(parsed.range, parsed.filters, req.query);
        return res.status(200).json({ success: true, data: { range: describeRange(parsed.range), ...result } });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const partnerDetail = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ success: false, message: 'Invalid partner id.' });
        }
        const range = resolveRange({ preset: req.query.preset, from: req.query.from, to: req.query.to });
        if (range.error) return res.status(400).json({ success: false, message: range.error });

        const filters = { ...readFilters(req.query), partnerId: id };
        const granularity = granularityFor(range.days);
        const [partner, totals, points, services, recent] = await Promise.all([
            Partner.findById(id).select('fullName kind profilePic isActive').lean(),
            queries.getTotals(range, filters),
            queries.getTimeseries(range, filters, granularity),
            queries.getByService(range, filters),
            EarningLedger.find(queries.buildMatch(range, filters)).sort({ settledAt: -1 }).limit(20).lean()
        ]);
        if (!partner) return res.status(404).json({ success: false, message: 'Partner not found.' });

        return res.status(200).json({
            success: true,
            data: {
                range: describeRange(range),
                partner: {
                    id: partner._id,
                    name: partner.fullName,
                    kind: partner.kind === 'guru' ? 'guru' : 'astrologer',
                    profilePic: partner.profilePic || null,
                    isActive: partner.isActive !== false
                },
                totals,
                granularity,
                points,
                services,
                recent: recent.map((r) => ({
                    id: r._id,
                    settledAt: r.settledAt,
                    serviceType: r.serviceType,
                    gross: queries.rupees(r.grossPaise),
                    commissionPct: r.commissionPct,
                    commission: queries.rupees(r.adminPaise),
                    partnerShare: queries.rupees(r.partnerPaise),
                    mode: r.mode
                }))
            }
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

const csvCell = (value) => {
    let text = value === null || value === undefined ? '' : String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const toCsv = (header, rows) => `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;

const exportCsv = async (req, res) => {
    try {
        const parsed = parseRequest(req, res);
        if (!parsed) return undefined;
        const { range, filters } = parsed;
        const type = req.query.type === 'ledger' ? 'ledger' : 'partners';
        let csv;

        if (type === 'partners') {
            const result = await queries.getByPartner(range, filters, { sort: req.query.sort, order: req.query.order, page: 1, limit: 100 });
            let rows = result.rows;
            for (let page = 2; rows.length < result.total && page <= 50; page += 1) {
                const next = await queries.getByPartner(range, filters, { sort: req.query.sort, order: req.query.order, page, limit: 100 });
                if (!next.rows.length) break;
                rows = rows.concat(next.rows);
            }
            csv = toCsv(
                ['Partner', 'Role', 'Sessions', 'Billed (INR)', 'Commission (INR)', 'Partner share (INR)', 'Average order (INR)'],
                rows.map((r) => [r.name, r.kind, r.sessions, r.gross, r.commission, r.partnerShare, r.avgOrder])
            );
        } else {
            const ledger = await EarningLedger.find(queries.buildMatch(range, filters)).sort({ settledAt: -1 }).limit(MAX_EXPORT_ROWS).lean();
            const ids = [...new Set(ledger.map((r) => String(r.partnerId)))];
            const partners = ids.length ? await Partner.find({ _id: { $in: ids } }).select('fullName').lean() : [];
            const names = new Map(partners.map((p) => [String(p._id), p.fullName]));
            csv = toCsv(
                ['Date (UTC)', 'Partner', 'Role', 'Service', 'Billed (INR)', 'Commission %', 'Commission (INR)', 'Partner share (INR)', 'Mode', 'Source'],
                ledger.map((r) => [
                    new Date(r.settledAt).toISOString(),
                    names.get(String(r.partnerId)) || 'Deleted partner',
                    r.partnerKind,
                    r.serviceType,
                    queries.rupees(r.grossPaise),
                    r.commissionPct,
                    queries.rupees(r.adminPaise),
                    queries.rupees(r.partnerPaise),
                    r.mode,
                    `${r.sourceType}:${r.sourceId}`
                ])
            );
        }

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="earnings-${type}-${range.fromLabel}-to-${range.toLabel}.csv"`);
        return res.status(200).send(csv);
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

module.exports = { summary, timeseries, byService, byPartner, partnerDetail, exportCsv, toCsv };
