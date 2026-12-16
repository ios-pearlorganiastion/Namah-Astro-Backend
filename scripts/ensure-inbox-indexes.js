require('dotenv').config();
const mongoose = require('mongoose');

const COLLECTIONS = ['users', 'partners', 'pandits'];

(async () => {
    await mongoose.connect(process.env.MONGODB_URI);
    for (const name of COLLECTIONS) {
        const collection = mongoose.connection.collection(name);
        await collection.createIndex({ fcmToken: 1 }, { sparse: true, background: true });
        console.log(`fcmToken index ready on ${name}`);
    }
    await mongoose.disconnect();
})().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
