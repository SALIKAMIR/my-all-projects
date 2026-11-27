import http from 'node:http';
import assert from 'node:assert/strict';

const PORT = 4096;
process.env.NEXUS_API_PORT = String(PORT);

console.log('--- Starting System-Wide API & Integration Diagnostics ---');

// 1. Import server to boot
const serverModule = await import('./index.js');

function apiCall(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const reqHeaders = { 'Content-Type': 'application/json', ...headers };
    const req = http.request(
      `http://localhost:${PORT}/api${path}`,
      { method, headers: reqHeaders },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          let data = null;
          try {
            data = JSON.parse(raw);
          } catch {
            data = raw;
          }
          resolve({ status: res.statusCode, data });
        });
      }
    );
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

// Allow server 600ms to be fully listening
await new Promise((r) => setTimeout(r, 600));

try {
  // Test 1: Health & Diagnostics
  const health = await apiCall('GET', '/health');
  assert.equal(health.status, 200, 'Health check must return 200');
  assert.equal(health.data.status, 'online');
  console.log('✓ API Health & Diagnostics verified');

  // Test 2: Auth Me (Default Admin)
  const authMe = await apiCall('GET', '/auth/me');
  assert.equal(authMe.status, 200);
  assert(authMe.data.user.username, 'Default session user returned');
  console.log('✓ Centralized Auth Session verified');

  // Test 3: Organization Profile
  const org = await apiCall('GET', '/organization/profile');
  assert.equal(org.status, 200);
  assert(org.data.profile.legal_name, 'Profile data retrieved');
  console.log('✓ Organization Profile API verified');

  // Test 4: Inventory & Products API
  const products = await apiCall('GET', '/products?limit=5');
  assert.equal(products.status, 200);
  assert(Array.isArray(products.data.items), 'Products items returned');
  console.log('✓ Inventory Products API verified');

  // Test 5: Customers & Commercial Ledger
  const customers = await apiCall('GET', '/customers?limit=5');
  assert.equal(customers.status, 200);
  assert(Array.isArray(customers.data.items), 'Customer directory returned');
  console.log('✓ Customers Management API verified');

  // Test 6: Global Search
  const search = await apiCall('GET', '/ecosystem/search?q=Cotton');
  assert.equal(search.status, 200);
  assert(Array.isArray(search.data.results), 'Search results returned array');
  console.log('✓ Global System Search verified');

  // Test 7: Integration Outbox
  const events = await apiCall('GET', '/ecosystem/events');
  assert.equal(events.status, 200);
  assert(Array.isArray(events.data.items), 'Events array returned');
  console.log('✓ Integration Events Outbox verified');

  console.log('=== ALL 7 SYSTEM-WIDE API DIAGNOSTIC CALLS PASSED ===');
  process.exit(0);
} catch (err) {
  console.error('API Diagnostic Failure:', err);
  process.exit(1);
}
