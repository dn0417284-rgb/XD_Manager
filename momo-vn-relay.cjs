const http = require('node:http');
const { createHmac } = require('node:crypto');
const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { parseEnv } = require('node:util');
const { spawn, spawnSync } = require('node:child_process');

const registerUrl = 'https://xd-manager.onrender.com/api/v1/admin/payment-relay/register';

function loadSecret() {
  const file = join(__dirname, 'backend/services/payment-service/.env');
  const key = process.env.INTERNAL_SHARED_SECRET ||
    (existsSync(file) && parseEnv(readFileSync(file, 'utf8')).INTERNAL_SHARED_SECRET);
  if (!key || key.startsWith('CHANGE_ME')) throw new Error('Thieu INTERNAL_SHARED_SECRET cho MoMo Relay.');
  return key;
}

function sign(secret, message) {
  return createHmac('sha256', secret).update(message).digest('hex');
}

async function register(proxyUrl, secret) {
  const timestamp = Date.now();
  const signature = sign(secret, `momo-relay-register:${timestamp}:${proxyUrl}`);
  const reply = await fetch(registerUrl, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ proxyUrl, timestamp, signature }),
    redirect: 'error', signal: AbortSignal.timeout(65000),
  });
  if (!reply.ok || (await reply.json()).registered !== true) {
    throw new Error(reply.status === 401 ? 'Kiem tra INTERNAL_SHARED_SECRET va dong ho Windows.' : 'HTTP ' + reply.status);
  }
}

const targets = new Set(['create', 'query'].map(path =>
  'https://test-payment.momo.vn/v2/gateway/api/' + path));

function createRelay(secret) {
  return http.createServer(async (req, res) => {
    const send = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    };
    if (req.method === 'GET') {
      const match = /^\/health\?nonce=([a-f0-9-]{36})$/.exec(req.url);
      if (!match || !secret) return send(404, { error: 'Unknown route' });
      return send(200, { signature: sign(secret, 'momo-relay-health:' + match[1]) });
    }
    if (req.method !== 'POST') return send(405, { error: 'POST required' });
    let body = '';
    req.setEncoding('utf8');
    try {
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 32768) return send(413, { error: 'Request too large' });
      }
      let input;
      try { input = JSON.parse(body); }
      catch { return send(400, { error: 'Invalid JSON' }); }
      const { url, payload } = input ?? {};
      if (!targets.has(url) || typeof payload?.signature !== 'string') {
        return send(400, { error: 'Invalid MoMo Sandbox request' });
      }
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        redirect: 'error',
        signal: AbortSignal.timeout(url.endsWith('/create') ? 9000 : 30000),
      });
      send(response.status, await response.json());
    } catch {
      send(502, { error: 'Relay request failed' });
    }
  });
}

function tunnelOutput(onUrl) {
  let buffer = '';
  let lastUrl;
  return chunk => {
    buffer = (buffer + chunk).slice(-8192);
    const match = buffer.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i);
    if (!match) return;
    buffer = '';
    if (lastUrl === match[0]) return;
    lastUrl = match[0];
    console.log('\n========== MOMO SANDBOX TUNNEL ==========\n' + lastUrl);
    console.log('Giu cua so nay mo. Nhan Ctrl + C de dung.');
    onUrl(lastUrl);
  };
}

function startTunnel(server, secret) {
  const env = { ...process.env };
  delete env.INTERNAL_SHARED_SECRET;
  const child = spawn('cmd.exe', ['/d', '/c', 'npx --yes cloudflared tunnel --url http://127.0.0.1:8787'], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env,
  });
  let retry;
  let current;
  const inspect = tunnelOutput(url => {
    current = url;
    clearTimeout(retry);
    if (!process.argv.includes('--startup')) spawnSync('clip.exe', { input: url, windowsHide: true });
    const sync = async () => {
      try {
        await register(url, secret);
        console.log('Da dong bo voi Render. Mo Cai dat tren Admin Portal de chon cong thanh toan.');
      } catch (error) {
        if (current !== url) return;
        console.warn('Chua dong bo duoc:', error.message, 'Thu lai sau 15 giay.');
        retry = setTimeout(sync, 15000);
      }
    };
    void sync();
  });
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8');
    stream.on('data', chunk => { process.stdout.write(chunk); inspect(chunk); });
  }
  child.once('error', () => console.error('Khong khoi dong duoc cloudflared.'));
  child.once('close', code => {
    current = undefined;
    clearTimeout(retry);
    if (code && process.argv.includes('--startup')) {
      setTimeout(() => startTunnel(server, secret), 30000);
      return;
    }
    process.exitCode = code ?? 1;
    server.close();
  });
}

if (require.main === module) {
  const secret = loadSecret();
  const server = createRelay(secret);
  server.on('error', err => {
    console.error(['EADDRINUSE', 'EACCES'].includes(err.code) ? 'Khong the mo cong 8787. Hay dong relay cu hoac kiem tra quyen truy cap.' : err.code);
    process.exitCode = 1;
  });
  server.listen(8787, '127.0.0.1', () => {
    console.log('MoMo VN Relay running on http://127.0.0.1:8787');
    startTunnel(server, secret);
  });
}

module.exports = { createRelay, tunnelOutput, register };
