/* ================= BOOT SEQUENCE ================= */

const bootLines = [
  "Loading Real-Time Stream...",
  ""
];

const bootText   = document.getElementById("bootText");
const bootScreen = document.getElementById("bootScreen");

let line = 0, char = 0;

function typeBoot() {
  if (line < bootLines.length) {
    if (char < bootLines[line].length) {
      bootText.textContent += bootLines[line][char++];
      setTimeout(typeBoot, 30);
    } else {
      bootText.textContent += "\n";
      line++;
      char = 0;
      setTimeout(typeBoot, 250);
    }
  } else {
    setTimeout(() => bootScreen.style.display = "none", 800);
  }
}

typeBoot();

/* ================= FIREBASE ================= */

firebase.initializeApp({
  apiKey:      "AIzaSyBB-AfO-1yOKBCy0OjB8hvGjaRDHQ_j2Jw",
  authDomain:  "solarpanel-monitering-sm.firebaseapp.com",
  databaseURL: "https://solarpanel-monitering-sm-default-rtdb.asia-southeast1.firebasedatabase.app/",
  projectId:   "solarpanel-monitering-sm",
});

const db      = firebase.database();
const liveRef = db.ref("solarSystem/live");

/* ================= DATA STORAGE ================= */

const MAX_POINTS  = 20;
const timeLabels  = [];
const voltageData = [];
const currentData = [];   // stored in mA
const powerData   = [];   // stored in mW

/* ================= DYNAMIC AXIS HELPERS ================= */

/**
 * Given an array of numeric values, return a nice { min, max, stepSize }
 * that adapts to the current data range with some breathing room.
 *
 * Rules:
 *  - Always starts at 0 (physical quantities can't go negative here).
 *  - Adds a 15% headroom above the observed maximum.
 *  - Rounds the ceiling up to the nearest "nice" step so tick labels
 *    stay clean (e.g. 0, 2, 4 … or 0, 50, 100 …).
 *  - Falls back to a sensible default when the array is empty or flat.
 */
function niceAxis(values, fallbackMax, fallbackStep) {
  if (!values || values.length === 0) {
    return { min: 0, max: fallbackMax, stepSize: fallbackStep };
  }

  const dataMax = Math.max(...values);

  // If all values are 0 (e.g. night-time), show a minimal scale.
  if (dataMax === 0) {
    return { min: 0, max: fallbackMax * 0.1 || fallbackMax, stepSize: fallbackStep * 0.1 || fallbackStep };
  }

  const rawCeil   = dataMax * 1.15;         // 15% headroom
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawCeil)));
  const niceSteps = [1, 2, 2.5, 5, 10];    // multipliers to try

  let niceCeil = Infinity;
  for (const s of niceSteps) {
    const candidate = Math.ceil(rawCeil / (magnitude * s)) * (magnitude * s);
    if (candidate >= rawCeil && candidate < niceCeil) {
      niceCeil = candidate;
    }
  }

  const stepSize = niceCeil / 5;   // always produce ~5 ticks

  return { min: 0, max: niceCeil, stepSize };
}

/**
 * Re-compute axis bounds from current data and push them into the
 * live chart without triggering a full re-render.
 */
function updateAxes() {
  const vAxis = niceAxis(voltageData, 6,   1);
  const iAxis = niceAxis(currentData, 128, 16);
  const pAxis = niceAxis(powerData,   766, 100);

  const scales = powerChart.options.scales;

  scales.y.min  = vAxis.min;
  scales.y.max  = vAxis.max;
  scales.y.ticks.stepSize = vAxis.stepSize;

  scales.y1.min = iAxis.min;
  scales.y1.max = iAxis.max;
  scales.y1.ticks.stepSize = iAxis.stepSize;

  scales.y2.min = pAxis.min;
  scales.y2.max = pAxis.max;
  scales.y2.ticks.stepSize = pAxis.stepSize;
}

/* ================= CHART OPTIONS ================= */

const chartOptions = {
  responsive:          true,
  maintainAspectRatio: true,
  animation:           false,
  interaction: { mode: "index", intersect: false },
  plugins: {
    legend: {
      labels: { color: "#ff8800", font: { family: "monospace" } }
    },
    tooltip: {
      callbacks: {
        label: function(ctx) {
          const label = ctx.dataset.label;
          const val   = ctx.parsed.y;
          if (label.includes("Voltage"))  return `Voltage:  ${val.toFixed(3)} V`;
          if (label.includes("Current"))  return `Current:  ${val.toFixed(2)} mA`;
          if (label.includes("Power"))    return `Power:    ${val.toFixed(2)} mW`;
          return `${label}: ${val}`;
        }
      }
    }
  },
  scales: {
    x: {
      ticks: { color: "#ff8800", maxRotation: 45 },
      grid:  { color: "rgba(255,136,0,0.1)" }
    },

    /* LEFT — Voltage (dynamic) */
    y: {
      type:     "linear",
      position: "left",
      min:      0,
      max:      6,
      ticks: {
        color:    "#ff8800",
        stepSize: 1,
        callback: v => v % 1 === 0 ? v.toFixed(0) + " V" : v.toFixed(2) + " V"
      },
      grid:  { color: "rgba(255,136,0,0.1)" },
      title: {
        display: true,
        text:    "Voltage (V)",
        color:   "#ff8800",
        font:    { family: "monospace" }
      }
    },

    /* RIGHT INNER — Current (dynamic) */
    y1: {
      type:     "linear",
      position: "right",
      min:      0,
      max:      128,
      ticks: {
        color:    "#ffaa00",
        stepSize: 16,
        callback: v => v % 1 === 0 ? v.toFixed(0) + " mA" : v.toFixed(1) + " mA"
      },
      grid:  { drawOnChartArea: false },
      title: {
        display: true,
        text:    "Current (mA)",
        color:   "#ffaa00",
        font:    { family: "monospace" }
      }
    },

    /* RIGHT OUTER — Power (dynamic) */
    y2: {
      type:     "linear",
      position: "right",
      min:      0,
      max:      766,
      ticks: {
        color:    "#ff5500",
        stepSize: 100,
        callback: v => v % 1 === 0 ? v.toFixed(0) + " mW" : v.toFixed(1) + " mW"
      },
      grid:  { drawOnChartArea: false },
      title: {
        display: true,
        text:    "Power (mW)",
        color:   "#ff5500",
        font:    { family: "monospace" }
      }
    }
  }
};

/* ================= REAL-TIME POWER CHART ================= */

const powerChart = new Chart(
  document.getElementById("powerChart"),
  {
    type: "line",
    data: {
      labels: timeLabels,
      datasets: [
        {
          label:       "Voltage (V)",
          data:        voltageData,
          borderColor: "#ff8800",
          tension:     0.3,
          borderWidth: 2,
          pointRadius: 3,
          yAxisID:     "y"
        },
        {
          label:       "Current (mA)",
          data:        currentData,
          borderColor: "#ffaa00",
          tension:     0.3,
          borderWidth: 2,
          pointRadius: 3,
          yAxisID:     "y1"
        },
        {
          label:       "Power (mW)",
          data:        powerData,
          borderColor: "#ff5500",
          tension:     0.3,
          borderWidth: 2,
          pointRadius: 3,
          yAxisID:     "y2"
        }
      ]
    },
    options: chartOptions
  }
);

/* ================= REAL-TIME LIVE LISTENER ================= */

liveRef.on("value", snap => {
  const d = snap.val();
  if (!d) return;

  if (timeLabels.length >= MAX_POINTS) {
    timeLabels.shift();
    voltageData.shift();
    currentData.shift();
    powerData.shift();
  }

  const now     = new Date();
  const voltage = d.voltage ?? 0;
  const current = d.current ?? 0;   // Amperes in Firebase
  const power   = d.power   ?? 0;   // Watts in Firebase

  timeLabels.push(now.toLocaleTimeString());
  voltageData.push(voltage);
  currentData.push(current * 1000);   // A  → mA
  powerData.push(power * 1000);       // W  → mW

  // Recalculate all three axes to fit the current window of data,
  // then trigger a single chart redraw.
  updateAxes();
  powerChart.update();
});

/* ================= CUSTOM CRT CURSOR ================= */

const cursor = document.querySelector(".crt-cursor");
document.addEventListener("mousemove", (e) => {
  cursor.style.left = e.clientX + "px";
  cursor.style.top  = e.clientY + "px";
});