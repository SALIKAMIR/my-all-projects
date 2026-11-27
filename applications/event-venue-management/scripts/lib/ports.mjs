import net from 'node:net';

/** Resolves true when the port is free on the loopback interface. */
export function isPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => server.close(() => resolve(true)));
    server.listen(port, '127.0.0.1');
  });
}

/** Finds the first free port at or above `preferred`, skipping refused ports. */
export async function findFreePort(preferred, { attempts = 60, exclude = [] } = {}) {
  for (let offset = 0; offset < attempts; offset += 1) {
    const port = preferred + offset;
    if (exclude.includes(port)) continue;
    if (await isPortFree(port)) return port;
  }
  throw new Error(`No free port found between ${preferred} and ${preferred + attempts - 1}`);
}

export async function waitForHttp(url, { timeoutMs = 60_000, intervalMs = 400 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let lastError = 'no response';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2500) });
      if (response.ok) return true;
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(`Timed out waiting for ${url} (${lastError})`);
}
