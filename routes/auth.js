const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const config = require('../../config');
const { tokenStore } = require('../tokens');

// POST /api/auth/login - verify PIN, create session and return token
router.post('/login', (req, res) => {
  const { pin } = req.body || {};
  if (!pin || String(pin).trim() === '') {
    return res.status(400).json({ success: false, message: 'PIN is required.' });
  }
  if (String(pin).trim() === config.PIN) {
    req.session.authenticated = true;
    const token = crypto.randomBytes(32).toString('hex');
    tokenStore.set(token, true);
    return res.json({ success: true, message: 'Login successful.', token });
  }
  res.status(401).json({ success: false, message: 'Incorrect PIN. Please try again.' });
});

// GET /api/auth/me - check if user is logged in (session or Bearer token)
router.get('/me', (req, res) => {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7);
    if (tokenStore.has(token)) {
      return res.json({ authenticated: true });
    }
  }
  if (req.session && req.session.authenticated) {
    return res.json({ authenticated: true });
  }
  res.json({ authenticated: false });
});

// POST /api/auth/logout - invalidate token if sent in header
router.post('/logout', (req, res) => {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7);
    tokenStore.delete(token);
  }
  req.session.destroy(() => {});
  res.json({ success: true });
});

module.exports = router;
