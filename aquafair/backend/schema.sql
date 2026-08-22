-- AquaFair database schema (SQLite)

CREATE TABLE IF NOT EXISTS zones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('household', 'community')),
  location TEXT,
  max_normal_flow_lpm REAL DEFAULT 20,     -- flow above this is a leak candidate
  allocated_liters_per_day REAL DEFAULT 500, -- "fair share" allocation
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'operator', 'resident')) DEFAULT 'resident',
  zone_id INTEGER REFERENCES zones(id),
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sensors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  zone_id INTEGER NOT NULL REFERENCES zones(id),
  type TEXT NOT NULL CHECK (type IN ('quality', 'flow')),
  label TEXT NOT NULL,
  api_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  last_seen_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS water_quality_readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sensor_id INTEGER REFERENCES sensors(id),
  zone_id INTEGER NOT NULL REFERENCES zones(id),
  ph REAL,
  turbidity_ntu REAL,
  temperature_c REAL,
  tds_ppm REAL,
  recorded_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_quality_zone_time ON water_quality_readings(zone_id, recorded_at);

CREATE TABLE IF NOT EXISTS flow_readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sensor_id INTEGER REFERENCES sensors(id),
  zone_id INTEGER NOT NULL REFERENCES zones(id),
  flow_rate_lpm REAL NOT NULL,
  recorded_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_flow_zone_time ON flow_readings(zone_id, recorded_at);

CREATE TABLE IF NOT EXISTS water_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  zone_id INTEGER NOT NULL REFERENCES zones(id),
  liters REAL NOT NULL,
  recorded_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_usage_zone_time ON water_usage(zone_id, recorded_at);

CREATE TABLE IF NOT EXISTS leaks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  zone_id INTEGER NOT NULL REFERENCES zones(id),
  sensor_id INTEGER REFERENCES sensors(id),
  flow_rate_lpm REAL,
  expected_flow_lpm REAL,
  severity TEXT NOT NULL CHECK (severity IN ('minor', 'moderate', 'severe')) DEFAULT 'minor',
  status TEXT NOT NULL CHECK (status IN ('active', 'resolved')) DEFAULT 'active',
  detected_at TEXT DEFAULT (datetime('now')),
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK (type IN ('quality', 'leak', 'usage', 'distribution')),
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')) DEFAULT 'info',
  zone_id INTEGER REFERENCES zones(id),
  message TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'acknowledged', 'resolved')) DEFAULT 'open',
  created_at TEXT DEFAULT (datetime('now')),
  resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts(status);
