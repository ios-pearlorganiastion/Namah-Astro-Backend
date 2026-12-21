const Module = require('module');
const path = require('path');

const root = path.resolve(__dirname, '..');
const stubs = {};
const externals = {};

const origLoad = Module._load;
Module._load = function (request, parent, ...rest) {
    if (externals[request]) return externals[request];
    if (parent && request.startsWith('.')) {
        const key = path.relative(root, path.resolve(path.dirname(parent.filename), request))
            .replace(/\\/g, '/')
            .replace(/\.js$/, '');
        if (stubs[key]) return stubs[key];
    }
    return origLoad.call(this, request, parent, ...rest);
};

const matches = (doc, filter) =>
    Object.keys(filter).every((field) => {
        const cond = filter[field];
        const value = doc[field];
        if (cond && typeof cond === 'object' && !(cond instanceof Date) && !Array.isArray(cond)) {
            if ('$in' in cond) return cond.$in.includes(value);
            if ('$lte' in cond) return value <= cond.$lte;
            if ('$gt' in cond) return value > cond.$gt;
            return false;
        }
        return value === cond;
    });

const makeCollection = (uniqueField) => {
    const rows = [];
    const chain = (list) => {
        let data = list;
        const api = {
            sort(spec) {
                const [f, dir] = Object.entries(spec)[0];
                data = [...data].sort((a, b) => (a[f] > b[f] ? dir : -dir));
                return api;
            },
            limit(n) { data = data.slice(0, n); return api; },
            lean() { return api; },
            then(res, rej) { return Promise.resolve(data).then(res, rej); }
        };
        return api;
    };
    const dup = () => Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
    const apply = (doc, update, inserting) => {
        if (update.$setOnInsert && inserting) Object.assign(doc, update.$setOnInsert);
        if (update.$set) Object.assign(doc, update.$set);
        if (update.$inc) Object.entries(update.$inc).forEach(([k, v]) => { doc[k] = (doc[k] || 0) + v; });
    };
    return {
        rows,
        find: (filter = {}) => chain(rows.filter((r) => matches(r, filter)).map((r) => ({ ...r }))),
        findOne: (filter = {}) => {
            const hit = rows.find((r) => matches(r, filter));
            const value = hit ? { ...hit } : null;
            return Object.assign(Promise.resolve(value), { lean: () => Promise.resolve(value) });
        },
        countDocuments: async (filter = {}) => rows.filter((r) => matches(r, filter)).length,
        updateOne: async (filter, update, opts = {}) => {
            const hit = rows.find((r) => matches(r, filter));
            if (hit) { apply(hit, update, false); return { matchedCount: 1 }; }
            if (!opts.upsert) return { matchedCount: 0 };
            const base = {};
            Object.entries(filter).forEach(([k, v]) => { if (typeof v !== 'object' || v instanceof Date) base[k] = v; });
            if (uniqueField && rows.some((r) => r[uniqueField] === base[uniqueField])) throw dup();
            const doc = { ...base };
            apply(doc, update, true);
            rows.push(doc);
            return { upsertedCount: 1 };
        },
        findOneAndUpdate: async (filter, update, opts = {}) => {
            let hit = rows.find((r) => matches(r, filter));
            if (!hit && opts.upsert) {
                hit = { ...filter };
                apply(hit, update, true);
                rows.push(hit);
                return { ...hit };
            }
            if (!hit) return null;
            apply(hit, update, false);
            return { ...hit };
        }
    };
};

module.exports = { stubs, externals, makeCollection, root };
