require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const authRoutes = require('./routes/auth');
const zoneRoutes = require('./routes/zones');
const dashboardRoutes = require('./routes/dashboard');
const qualityRoutes = require('./routes/quality');
const usageRoutes = require('./routes/usage');
const leakRoutes = require('./routes/leaks');
const alertRoutes = require('./routes/alerts');
const distributionRoutes = require('./routes/distribution');
const analyticsRoutes = require('./routes/analytics');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/zones', zoneRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/quality', qualityRoutes);
app.use('/api/usage', usageRoutes);
app.use('/api/leaks', leakRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/distribution', distributionRoutes);
app.use('/api/analytics', analyticsRoutes);

app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// Serve the frontend
app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`AquaFair backend running on http://localhost:${PORT}`);
});
