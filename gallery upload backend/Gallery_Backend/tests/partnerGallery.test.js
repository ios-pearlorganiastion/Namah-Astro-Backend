const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');

const stub = (relativePath, exports) => {
    const resolved = require.resolve(relativePath);
    require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
};

let photos = [];
let uploads = [];
let destroyed = [];
let failUploadAt = -1;
let counter = 0;

const chain = (value) => ({
    select: () => chain(value),
    lean: async () => value(),
    then: (res, rej) => Promise.resolve(value()).then(res, rej)
});

stub('../models/Partner/Partner', {
    findById: () => chain(() => ({ additionalPhotos: [...photos] })),
    findOneAndUpdate: (q, update) =>
        chain(() => {
            if (update.$push) {
                const incoming = update.$push.additionalPhotos.$each;
                const limit = q.$expr.$lte[1];
                if (photos.length > limit) return null;
                photos.push(...incoming);
                return { additionalPhotos: [...photos] };
            }
            if (update.$pull) {
                const url = update.$pull.additionalPhotos;
                if (!photos.includes(url)) return null;
                photos = photos.filter((p) => p !== url);
                return { additionalPhotos: [...photos] };
            }
            return null;
        })
});
stub('../config/cloudinary', {
    uploader: {
        upload: async (file, options) => {
            const index = uploads.length;
            uploads.push({ file, options });
            if (index === failUploadAt) throw new Error('boom');
            counter += 1;
            return { secure_url: `https://res.cloudinary.com/demo/image/upload/v1/partners/gallery/img${counter}.jpg` };
        },
        destroy: async (id) => {
            destroyed.push(id);
        }
    }
});

const { getGallery, addPhotos, removePhoto, publicIdFromUrl } = require('../controllers/Patner/partnerGallery');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gal-'));
let tempFiles = [];
const makeFiles = (n) => {
    tempFiles = Array.from({ length: n }, (_, i) => {
        const p = path.join(tmpDir, `f${Date.now()}-${i}.jpg`);
        fs.writeFileSync(p, 'x');
        return { path: p, mimetype: 'image/jpeg' };
    });
    return tempFiles;
};

let pendingFiles = [];
const app = express();
app.use(express.json());
app.use((req, res, next) => {
    req.user = { id: 'p1', role: 'partner' };
    req.files = pendingFiles;
    next();
});
app.get('/g', getGallery);
app.post('/g', addPhotos);
app.delete('/g', removePhoto);

let server;
let base;
test.before(async () => {
    server = http.createServer(app);
    await new Promise((r) => server.listen(0, r));
    base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());
test.beforeEach(() => {
    photos = [];
    uploads = [];
    destroyed = [];
    failUploadAt = -1;
    pendingFiles = [];
});

const call = async (method, body) => {
    const res = await fetch(`${base}/g`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined
    });
    return { status: res.status, json: await res.json() };
};

test('add uploads with size limit transformation and deletes temp files', async () => {
    pendingFiles = makeFiles(2);
    const res = await call('POST');
    assert.equal(res.status, 201);
    assert.equal(res.json.data.length, 2);
    assert.equal(uploads[0].options.folder, 'partners/gallery');
    assert.equal(uploads[0].options.transformation[0].width, 1600);
    assert.ok(tempFiles.every((f) => !fs.existsSync(f.path)));
});

test('add without files is rejected', async () => {
    assert.equal((await call('POST')).status, 400);
});

test('gallery is capped at 8 photos', async () => {
    photos = Array.from({ length: 7 }, (_, i) => `https://res.cloudinary.com/demo/image/upload/v1/partners/gallery/o${i}.jpg`);
    pendingFiles = makeFiles(2);
    const res = await call('POST');
    assert.equal(res.status, 409);
    assert.equal(res.json.code, 'GALLERY_FULL');
    assert.equal(uploads.length, 0);
    assert.ok(tempFiles.every((f) => !fs.existsSync(f.path)));

    pendingFiles = makeFiles(1);
    assert.equal((await call('POST')).status, 201);
    assert.equal(photos.length, 8);
});

test('a failed upload rolls back the ones that succeeded', async () => {
    failUploadAt = 1;
    pendingFiles = makeFiles(2);
    const res = await call('POST');
    assert.equal(res.status, 502);
    assert.equal(photos.length, 0);
    assert.equal(destroyed.length, 1);
    assert.ok(tempFiles.every((f) => !fs.existsSync(f.path)));
});

test('remove only deletes photos the partner owns and cleans cloudinary', async () => {
    const url = 'https://res.cloudinary.com/demo/image/upload/v12/partners/gallery/abc.jpg';
    photos = [url];
    assert.equal((await call('DELETE', { url: 'https://evil.com/x.jpg' })).status, 404);
    assert.equal((await call('DELETE', {})).status, 400);
    const ok = await call('DELETE', { url });
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.json.data, []);
    await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(destroyed, ['partners/gallery/abc']);
});

test('publicIdFromUrl only accepts our cloudinary folders', () => {
    assert.equal(publicIdFromUrl('https://res.cloudinary.com/d/image/upload/v1/partners/gallery/a.png'), 'partners/gallery/a');
    assert.equal(publicIdFromUrl('https://res.cloudinary.com/d/image/upload/v1/other/a.png'), null);
    assert.equal(publicIdFromUrl('https://evil.com/upload/partners/a.png'), null);
    assert.equal(publicIdFromUrl('not a url'), null);
});

test('get returns photos and max', async () => {
    photos = ['https://res.cloudinary.com/d/image/upload/v1/partners/gallery/a.jpg'];
    const res = await call('GET');
    assert.equal(res.json.max, 8);
    assert.equal(res.json.data.length, 1);
});
