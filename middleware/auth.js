const { tokenStore } = require('../tokens');

// Require authenticated session or Bearer token for protected routes
function requireAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7);
    if (tokenStore.has(token)) {
      return next();
    }
  }
  if (req.session && req.session.authenticated) {
    return next();
  }
  res.status(401).json({ error: 'Unauthorized', message: 'Please log in.' });
}

module.exports = { requireAuth };
