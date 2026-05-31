// ============================================================
//  SafeNest Dashboard — app.js
//  Firebase Realtime Database Integration
//  DB URL: https://flutter-5e721-default-rtdb.firebaseio.com/
// ============================================================

const FIREBASE_URL = "https://flutter-5e721-default-rtdb.firebaseio.com";

// Firebase path where ESP32 writes data.
// MUST match the exact path used in your ESP32 Firebase PUT calls.
// Default assumed structure:
// /sensors/waterDistance, /sensors/pirMotion, /sensors/gasValue,
// /sensors/gasDanger, /sensors/motorState, /sensors/timestamp
const SENSOR_PATH = "/sensors.json";

const GAS_THRESHOLD = 500;   // Must match ESP32 threshold
const FULL_LEVEL    = 10;    // Tank full distance (cm) — must match ESP32
const MAX_DISTANCE  = 100;   // Assumed max tank empty distance (cm)
const MAX_LOG       = 60;    // Max log entries kept

let previousState = {};
let logEntries    = [];
let pollInterval  = null;
let retryCount    = 0;

// ---- DOM refs ----
const connStatus  = document.getElementById("connStatus");
const connLabel   = document.getElementById("connLabel");
const lastSync    = document.getElementById("lastSync");
const alertCount  = document.getElementById("alertCount");
const systemStatus= document.getElementById("systemStatus");
const logScroll   = document.getElementById("logScroll");

// ---- Utility ----
function now() {
  return new Date().toLocaleTimeString("en-IN", { hour12: false });
}

function setConn(state) {
  connStatus.className = "status-dot " + state;
  connLabel.textContent = state === "live" ? "Live" : state === "error" ? "Error" : "Connecting…";
}

// ---- Log ----
function addLog(sensor, message, level = "info") {
  if (logScroll.querySelector(".log-empty")) {
    logScroll.innerHTML = "";
  }
  logEntries.unshift({ time: now(), sensor, message, level });
  if (logEntries.length > MAX_LOG) logEntries.pop();

  const entry = document.createElement("div");
  entry.className = `log-entry ${level}`;
  entry.innerHTML = `
    <span class="log-time">${now()}</span>
    <span class="log-sensor">${sensor}</span>
    <span class="log-msg">${message}</span>
  `;
  logScroll.prepend(entry);
  while (logScroll.children.length > MAX_LOG) {
    logScroll.removeChild(logScroll.lastChild);
  }
}

// ---- Update UI ----
function updateDashboard(data) {
  const d = normalizeData(data);
  let alerts = 0;

  // --- Water Level ---
  const dist = d.waterDistance;
  document.getElementById("waterDistance").textContent =
    dist !== null ? dist.toFixed(1) : "—";

  if (dist !== null) {
    const pct = Math.max(0, Math.min(100, ((MAX_DISTANCE - dist) / (MAX_DISTANCE - FULL_LEVEL)) * 100));
    document.getElementById("tankFill").style.width = pct + "%";

    const isFull   = dist <= FULL_LEVEL;
    const motorOn  = !isFull;
    const tankLabel= document.getElementById("tankLabel");
    const motorChip= document.getElementById("motorChip");

    tankLabel.textContent = isFull ? "Tank FULL" : `Tank LOW (${dist.toFixed(1)} cm)`;
    motorChip.textContent = `Motor: ${motorOn ? "ON" : "OFF"}`;
    motorChip.className   = "card-chip " + (motorOn ? "on" : "off");

    if (previousState.waterDistance !== undefined && previousState.waterDistance !== dist) {
      addLog("WATER", `Distance: ${dist.toFixed(1)} cm — Tank ${isFull ? "FULL" : "LOW"}, Motor ${motorOn ? "ON" : "OFF"}`, motorOn ? "warn" : "ok");
    }
  }

  // --- PIR Motion ---
  const motion = d.pirMotion;
  const pirStatusEl = document.getElementById("pirStatus");
  const pirChip     = document.getElementById("pirChip");
  const motionPulse = document.getElementById("motionPulse");
  const cardPir     = document.getElementById("cardPir");

  if (motion !== null) {
    const detected = Boolean(motion);
    pirStatusEl.textContent = detected ? "MOTION" : "CLEAR";
    pirChip.textContent     = `Yellow LED: ${detected ? "ON" : "OFF"}`;
    pirChip.className       = "card-chip " + (detected ? "on" : "off");
    motionPulse.className   = "motion-pulse" + (detected ? " active" : "");
    cardPir.classList.toggle("alert-state", detected);

    if (detected) alerts++;
    if (previousState.pirMotion !== undefined && previousState.pirMotion !== motion) {
      addLog("PIR", detected ? "Motion detected!" : "Motion cleared", detected ? "warn" : "ok");
    }
  }

  // --- Gas Analog ---
  const gasVal    = d.gasValue;
  const gasFill   = document.getElementById("gasFill");
  const gasChip   = document.getElementById("gasChip");
  const cardGas   = document.getElementById("cardGas");

  if (gasVal !== null) {
    document.getElementById("gasValue").textContent = gasVal;
    const pct = Math.min(100, (gasVal / 4095) * 100);
    gasFill.style.width = pct + "%";

    const isDanger = gasVal > GAS_THRESHOLD;
    gasChip.textContent = isDanger ? "Status: DANGER!" : "Status: Safe";
    gasChip.className   = "card-chip " + (isDanger ? "danger" : "ok");
    cardGas.classList.toggle("alert-state", isDanger);

    if (previousState.gasValue !== undefined && previousState.gasValue !== gasVal) {
      addLog("GAS", `ADC: ${gasVal} — ${isDanger ? "DANGER!" : "Safe"}`, isDanger ? "alert" : "ok");
    }
  }

  // --- Gas Danger (Comparator) ---
  const gasDanger  = d.gasDanger !== null ? d.gasDanger : (gasVal !== null ? gasVal > GAS_THRESHOLD : null);
  const dangerEl   = document.getElementById("dangerStatus");
  const dangerChip = document.getElementById("dangerChip");
  const alarmVisual= document.getElementById("alarmVisual");
  const cardDanger = document.getElementById("cardDanger");

  if (gasDanger !== null) {
    const isDanger = Boolean(gasDanger);
    dangerEl.textContent   = isDanger ? "DANGER!" : "SAFE";
    dangerChip.textContent = `Buzzer + Red LED: ${isDanger ? "ON" : "OFF"}`;
    dangerChip.className   = "card-chip " + (isDanger ? "danger" : "ok");
    alarmVisual.className  = "alarm-visual" + (isDanger ? " ringing" : "");
    cardDanger.classList.toggle("alert-state", isDanger);

    if (isDanger) alerts++;
    if (previousState.gasDanger !== undefined && previousState.gasDanger !== gasDanger) {
      addLog("DANGER", isDanger ? "⚠ GAS ALARM TRIGGERED" : "Gas alarm cleared", isDanger ? "alert" : "ok");
    }
  }

  // --- Alert Summary ---
  const alertNumEl = alertCount.querySelector(".pill-num");
  alertNumEl.textContent = alerts;
  alertCount.className   = "stat-pill " + (alerts > 0 ? "alert" : "");

  const sysEl = systemStatus.querySelector(".pill-num");
  sysEl.textContent = alerts > 0 ? "⚠" : "OK";
  systemStatus.className = "stat-pill " + (alerts > 0 ? "alert" : "safe");

  // Update previous state
  previousState = { ...d };

  // Sync time
  lastSync.textContent = now();
  setConn("live");
  retryCount = 0;
}

// ---- Normalize data (handle different ESP32 key names) ----
function normalizeData(raw) {
  if (!raw) return { waterDistance: null, pirMotion: null, gasValue: null, gasDanger: null };
  return {
    waterDistance: raw.waterDistance ?? raw.water_distance ?? raw.distance    ?? null,
    pirMotion:     raw.pirMotion     ?? raw.pir_motion     ?? raw.motion       ?? null,
    gasValue:      raw.gasValue      ?? raw.gas_value      ?? raw.mq_value     ?? null,
    gasDanger:     raw.gasDanger     ?? raw.gas_danger     ?? raw.danger       ?? null,
  };
}

// ---- Fetch from Firebase REST API ----
async function fetchSensorData() {
  try {
    const res = await fetch(`${FIREBASE_URL}${SENSOR_PATH}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data) {
      addLog("SYSTEM", "No sensor data in DB yet — waiting for ESP32", "warn");
      setConn("live");
      return;
    }
    updateDashboard(data);
  } catch (err) {
    retryCount++;
    setConn("error");
    connLabel.textContent = `Error (retry ${retryCount})`;
    if (retryCount === 1) addLog("SYSTEM", `Connection error: ${err.message}`, "alert");
    console.error("Firebase fetch error:", err);
  }
}

// ---- Poll every 1.5 seconds ----
function startPolling() {
  fetchSensorData();
  pollInterval = setInterval(fetchSensorData, 1500);
}

// ---- Boot ----
document.addEventListener("DOMContentLoaded", () => {
  setConn("");
  addLog("SYSTEM", "Dashboard initialized — connecting to Firebase…", "info");
  startPolling();
});
