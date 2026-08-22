const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing auth token' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

// Sensors authenticate with a per-device API key instead of a user JWT
function requireSensorKey(db) {
  return (req, res, next) => {
    const apiKey = req.headers['x-api-key'];
    if (!apiKey) return res.status(401).json({ error: 'Missing X-API-Key header' });
    const sensor = db.prepare('SELECT * FROM sensors WHERE api_key = ?').get(apiKey);
    if (!sensor) return res.status(401).json({ error: 'Invalid sensor API key' });
    req.sensor = sensor;
    next();
  };
}

module.exports = { requireAuth, requireRole, requireSensorKey, JWT_SECRET };
