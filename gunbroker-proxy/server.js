// ============================================================
// GunBroker API Proxy Server
// Sits between your browser app and GunBroker's API.
// Keeps credentials safe on the server side.
// ============================================================

const express = require('express');
const multer  = require('multer');
const FormData = require('form-data');
const cors    = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// ── Config ───────────────────────────────────────────────────
const USE_SANDBOX = process.env.USE_SANDBOX === 'true';
const BASE_URL    = USE_SANDBOX
  ? 'https://api.sandbox.gunbroker.com'
  : 'https://api.gunbroker.com';

const DEV_KEY     = process.env.GB_DEV_KEY;
const GB_USERNAME = process.env.GB_USERNAME;
const GB_PASSWORD = process.env.GB_PASSWORD;
const PROXY_KEY   = process.env.PROXY_KEY; // secret your browser app must send

// ── Token cache ──────────────────────────────────────────────
// GunBroker tokens expire after inactivity. We cache it and
// auto-refresh when it's gone — so you never have to think about it.
let cachedToken  = null;
let tokenExpires = 0;

async function getToken() {
  if (cachedToken && Date.now() < tokenExpires) return cachedToken;

  console.log('Fetching fresh GunBroker access token...');
  const res  = await fetch(`${BASE_URL}/Users/AccessToken`, {
    method : 'POST',
    headers: { 'Content-Type': 'application/json', 'X-DevKey': DEV_KEY },
    body   : JSON.stringify({ Username: GB_USERNAME, Password: GB_PASSWORD })
  });

  if (!res.ok) throw new Error(`Auth failed: ${res.status} ${await res.text()}`);

  const data   = await res.json();
  cachedToken  = data.accessToken;
  tokenExpires = Date.now() + 50 * 60 * 1000; // refresh 10 min before expiry
  return cachedToken;
}

// ── Auth middleware ───────────────────────────────────────────
// Every /api/* request must include X-Proxy-Key matching your .env
// This stops anyone else from using your proxy.
function requireProxyKey(req, res, next) {
  if (req.headers['x-proxy-key'] !== PROXY_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

// ── Multer (handles photo uploads from the browser) ──────────
const upload = multer({ storage: multer.memoryStorage() });

// ── Routes ───────────────────────────────────────────────────

// Health check — also confirms which mode you're in
app.get('/health', (req, res) => {
  res.json({ status: 'ok', mode: USE_SANDBOX ? 'SANDBOX' : 'PRODUCTION' });
});

// GET /api/categories
// Returns GunBroker category tree so the AI can pick the right CategoryID
app.get('/api/categories', requireProxyKey, async (req, res) => {
  try {
    const token = await getToken();
    const gbRes = await fetch(`${BASE_URL}/Categories`, {
      headers: { 'X-DevKey': DEV_KEY, 'X-AccessToken': token }
    });
    res.status(gbRes.status).json(await gbRes.json());
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/listings
// Body: multipart form with:
//   - "data"    → JSON string of listing fields
//   - "photos"  → one or more image files
// Returns the new GunBroker item number on success.
app.post('/api/listings', requireProxyKey, upload.array('photos', 10), async (req, res) => {
  try {
    const token = await getToken();

    // Build the multipart request GunBroker expects
    const form = new FormData();
    form.append('data', req.body.data, { contentType: 'application/json' });

    (req.files || []).forEach(file => {
      form.append('picture', file.buffer, {
        filename    : file.originalname,
        contentType : file.mimetype
      });
    });

    const gbRes = await fetch(`${BASE_URL}/Items`, {
      method : 'POST',
      headers: {
        'X-DevKey'      : DEV_KEY,
        'X-AccessToken' : token,
        ...form.getHeaders()
      },
      body: form
    });

    const result = await gbRes.json();
    res.status(gbRes.status).json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ── Start ─────────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`\nGunBroker proxy listening on port ${PORT}`);
  console.log(`Mode : ${USE_SANDBOX ? '🟡 SANDBOX' : '🟢 PRODUCTION'}`);
  console.log(`URL  : http://localhost:${PORT}\n`);
});
