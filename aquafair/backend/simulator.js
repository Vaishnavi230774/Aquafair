// AquaFair realistic IoT simulator
// Simulates realistic sensor behavior while using the SAME APIs
// that real ESP32/hardware sensors will use.

require('dotenv').config();
const db = require('./db');

const BASE_URL =
  process.env.SIM_BASE_URL || `http://localhost:${process.env.PORT || 4000}`;

const INTERVAL_MS = Number(process.env.SIM_INTERVAL_MS || 5000);

const sensors = db.prepare('SELECT * FROM sensors').all();

if (sensors.length === 0) {
  console.error('No sensors found. Run npm run seed first.');
  process.exit(1);
}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function random(min, max) {
  return Math.random() * (max - min) + min;
}

function noise(amount) {
  return random(-amount, amount);
}

// --------------------------------------------------
// State
// Each sensor remembers its previous reading.
// This makes the simulation behave more like hardware.
// --------------------------------------------------

const state = new Map();

sensors.forEach((sensor) => {
  state.set(sensor.id, {
    tick: 0,
    scenario: 'normal',
    scenarioTicks: 0,

    ph: 7.2,
    turbidity: 1.5,
    temperature: 22,
    tds: 200,

    flow: 8,
  });
});

// --------------------------------------------------
// Scenario selection
//
// Every sensor gets its own scenario.
// This prevents the whole system from becoming abnormal
// at the same time.
// --------------------------------------------------

function chooseScenario(sensor, s) {
  // Stay in current scenario for a while
  if (s.scenarioTicks > 0) {
    s.scenarioTicks--;
    return s.scenario;
  }

  const roll = Math.random();

  if (roll < 0.72) {
    s.scenario = 'normal';
    s.scenarioTicks = randomInt(12, 30);
  } else if (roll < 0.80) {
    s.scenario = 'quality-drift';
    s.scenarioTicks = randomInt(8, 15);
  } else if (roll < 0.86) {
    s.scenario = 'turbidity-event';
    s.scenarioTicks = randomInt(6, 12);
  } else if (roll < 0.91) {
    s.scenario = 'tds-event';
    s.scenarioTicks = randomInt(6, 12);
  } else if (roll < 0.95) {
    s.scenario = 'temperature-event';
    s.scenarioTicks = randomInt(6, 10);
  } else if (roll < 0.98) {
    s.scenario = 'leak';
    s.scenarioTicks = randomInt(5, 12);
  } else {
    s.scenario = 'recovery';
    s.scenarioTicks = randomInt(6, 12);
  }

  console.log(
    `[SCENARIO] ${sensor.label} -> ${s.scenario} (${s.scenarioTicks} ticks)`
  );

  return s.scenario;
}

function randomInt(min, max) {
  return Math.floor(random(min, max + 1));
}

// --------------------------------------------------
// Quality sensor
// --------------------------------------------------

function generateQuality(sensor, s) {
  const scenario = chooseScenario(sensor, s);

  // Small realistic movement around previous value
  s.ph += noise(0.04);
  s.turbidity += noise(0.15);
  s.temperature += noise(0.25);
  s.tds += noise(5);

  if (scenario === 'quality-drift') {
    // Gradually move pH into unsafe range
    s.ph -= 0.12;
    s.turbidity += 0.35;
  }

  if (scenario === 'turbidity-event') {
    s.turbidity += 1.2;
  }

  if (scenario === 'tds-event') {
    s.tds += 45;
  }

  if (scenario === 'temperature-event') {
    s.temperature += 2.5;
  }

  if (scenario === 'recovery') {
    // Slowly move everything back toward healthy values
    s.ph += (7.2 - s.ph) * 0.25;
    s.turbidity += (1.5 - s.turbidity) * 0.25;
    s.temperature += (22 - s.temperature) * 0.25;
    s.tds += (200 - s.tds) * 0.25;
  }

  // Keep values physically reasonable.
  // We intentionally allow values to cross AquaFair's
  // detection thresholds but avoid impossible values.
  s.ph = clamp(s.ph, 4.5, 9.5);
  s.turbidity = clamp(s.turbidity, 0.2, 18);
  s.temperature = clamp(s.temperature, 15, 42);
  s.tds = clamp(s.tds, 50, 800);

  return {
    ph: Number(s.ph.toFixed(2)),
    turbidity_ntu: Number(s.turbidity.toFixed(1)),
    temperature_c: Number(s.temperature.toFixed(1)),
    tds_ppm: Math.round(s.tds),
  };
}

// --------------------------------------------------
// Flow sensor
// --------------------------------------------------

function generateFlow(sensor, s, zone) {
  const scenario = chooseScenario(sensor, s);

  const threshold = zone.max_normal_flow_lpm;

  // Normal flow follows the previous value instead of
  // jumping randomly.
  s.flow += noise(0.7);

  if (scenario === 'normal') {
    // Keep normal flow below the configured threshold
    s.flow += (threshold * 0.55 - s.flow) * 0.15;
  }

  if (scenario === 'leak') {
    // Gradually increase flow above the threshold.
    // Because AquaFair requires 3 consecutive readings
    // above the threshold, this deliberately creates
    // that condition.
    s.flow += (threshold * 1.8 - s.flow) * 0.30;
  }

  if (scenario === 'recovery') {
    s.flow += (threshold * 0.55 - s.flow) * 0.30;
  }

  s.flow = clamp(s.flow, 1, threshold * 3);

  return Number(s.flow.toFixed(1));
}

// --------------------------------------------------
// Send quality reading
// --------------------------------------------------

async function sendQuality(sensor, s) {
  const body = generateQuality(sensor, s);

  const response = await fetch(`${BASE_URL}/api/quality`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': sensor.api_key,
    },
    body: JSON.stringify(body),
  });

  const result = await response.json();

  return {
    sensor: sensor.label,
    status: response.status,
    reading: body,
    alerts: result.alerts?.length || 0,
  };
}

// --------------------------------------------------
// Send flow + usage
// --------------------------------------------------

async function sendFlow(sensor, s) {
  const zone = db
    .prepare('SELECT * FROM zones WHERE id = ?')
    .get(sensor.zone_id);

  const flow_rate_lpm = generateFlow(sensor, s, zone);

  const flowResponse = await fetch(`${BASE_URL}/api/leaks/ingest-flow`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': sensor.api_key,
    },
    body: JSON.stringify({
      flow_rate_lpm,
    }),
  });

  const flowResult = await flowResponse.json();

  // Convert flow rate into liters consumed during this tick.
  const litersThisTick =
    flow_rate_lpm * (INTERVAL_MS / 60000);

  const usageResponse = await fetch(`${BASE_URL}/api/usage/ingest`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': sensor.api_key,
    },
    body: JSON.stringify({
      liters: Number(litersThisTick.toFixed(3)),
    }),
  });

  const usageResult = await usageResponse.json();

  return {
    sensor: sensor.label,
    status: flowResponse.status,
    flow_rate_lpm,
    leak: Boolean(flowResult.leak),
    usage_alert: Boolean(usageResult.alert),
  };
}

// --------------------------------------------------
// Main cycle
// --------------------------------------------------

async function runCycle() {
  for (const sensor of sensors) {
    const s = state.get(sensor.id);

    s.tick++;

    try {
      if (sensor.type === 'quality') {
        const result = await sendQuality(sensor, s);
        console.log(
          new Date().toISOString(),
          result
        );
      } else if (sensor.type === 'flow') {
        const result = await sendFlow(sensor, s);
        console.log(
          new Date().toISOString(),
          result
        );
      }
    } catch (error) {
      console.error(
        `[ERROR] ${sensor.label}:`,
        error.message
      );
    }
  }
}

// --------------------------------------------------
// Start simulator
// --------------------------------------------------

console.log(
  `Starting AquaFair realistic simulator against ${BASE_URL}`
);

console.log(
  `Sending readings every ${INTERVAL_MS}ms`
);

console.log(
  `Sensors loaded: ${sensors.length}`
);

runCycle();

setInterval(runCycle, INTERVAL_MS);