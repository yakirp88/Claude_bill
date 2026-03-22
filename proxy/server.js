/**
 * proxy/server.js
 * Lightweight Node.js CORS proxy for Pikud HaOref alerts API.
 *
 * Run this on a machine in your LAN (e.g. Raspberry Pi, NAS, PC):
 *   npm install
 *   node server.js
 *
 * Then point the LG TV app to:
 *   index.html?proxy=http://<YOUR_LOCAL_IP>:3456/api/alerts
 *
 * The proxy fetches the Pikud HaOref API server-side (no CORS issues)
 * and returns the result to the TV app.
 */

'use strict';

const http  = require('http');
const https = require('https');
const url   = require('url');

const PORT = process.env.PORT || 3456;

const OREF_URL    = 'https://www.oref.org.il/WarningMessages/alert/alerts.json';
const OREF_HEADERS = {
  'Referer':          'https://www.oref.org.il/',
  'X-Requested-With': 'XMLHttpRequest',
  'Accept':           'application/json',
  'User-Agent':       'Mozilla/5.0 (compatible; PikudHaorefProxy/1.0)'
};

/* ── Simple in-memory cache (1 second) to avoid hammering the API ── */
let cache = { body: '', ts: 0 };
const CACHE_TTL_MS = 1000;

function fetchOref(cb) {
  const now = Date.now();
  if (now - cache.ts < CACHE_TTL_MS) {
    return cb(null, cache.body);
  }

  const req = https.get(OREF_URL, { headers: OREF_HEADERS }, (res) => {
    let body = '';
    res.on('data', (chunk) => { body += chunk; });
    res.on('end', () => {
      cache = { body, ts: Date.now() };
      cb(null, body);
    });
  });

  req.on('error', (err) => cb(err));
  req.setTimeout(5000, () => { req.destroy(); cb(new Error('Timeout')); });
}

/* ── HTTP server ── */
const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url);

  // CORS pre-flight
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (parsed.pathname !== '/api/alerts') {
    res.writeHead(404);
    return res.end('Not Found');
  }

  fetchOref((err, body) => {
    if (err) {
      console.error('[Proxy] Error fetching Oref:', err.message);
      res.writeHead(502, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: err.message }));
    }

    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(body || '{}');
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[Proxy] Pikud HaOref CORS proxy running on http://0.0.0.0:${PORT}`);
  console.log(`[Proxy] Alerts endpoint: http://<YOUR_IP>:${PORT}/api/alerts`);
});
