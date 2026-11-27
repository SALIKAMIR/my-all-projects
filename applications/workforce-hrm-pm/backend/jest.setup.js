const os = require('os');
const path = require('path');

// Keep automated tests away from the developer's real data store so test
// records never leak into the running workspace.
process.env.DATA_STORE_PATH = path.join(os.tmpdir(), 'essenziat-test-store.json');
