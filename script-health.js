/* ================= BOOT SEQUENCE ================= */

const bootLines = [
  "Loading Panel Health...",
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

/* ================= CONDITION PROFILES ================= */

const CONDITIONS = {
  indoors: {
    label:     "Indoors Low Light",
    expectedW: 0.034,
    color:     "#ffaa00"
  },
  window: {
    label:     "Near Window",
    expectedW: 0.133,
    color:     "#ff8800"
  },
  sunlight: {
    label:     "Direct Sunlight",
    expectedW: 0.532,
    color:     "#ff5500"
  }
};

let activeCondition = "indoors";

/* ================= DATA STORAGE ================= */

const MAX_POINTS    = 20;
const timeLabels    = [];
const powerData     = [];
const movingAvgData = [];

/* ================= WARNING SYSTEM ================= */

const WARN_THRESHOLD_MS = 15000;   // 15 seconds

let warnBelowSince = null;
let warnActive     = false;

const warnSymbol  = document.getElementById("warnSymbol");
const warnPopup   = document.getElementById("warnPopup");
const warnOverlay = document.getElementById("warnOverlay");
const warnMessage = document.getElementById("warnMessage");

warnSymbol.addEventListener("click", () => {
  if (!warnActive) return;

  const latest    = movingAvgData[movingAvgData.length - 1] || 0;
  const expectedW = getExpectedW();
  const dropPct   = expectedW > 0
    ? ((expectedW - latest) / expectedW * 100).toFixed(1)
    : "0.0";

  warnMessage.textContent =
    `The output of the system has decreased ${dropPct}% from the expected value ` +
    `for ${CONDITIONS[activeCondition].label} mode ` +
    `(Expected: ${(expectedW * 1000).toFixed(1)} mW, ` +
    `Current avg: ${(latest * 1000).toFixed(1)} mW).`;

  warnPopup.style.display   = "block";
  warnOverlay.style.display = "block";
});

function closeWarnPopup() {
  warnPopup.style.display   = "none";
  warnOverlay.style.display = "none";
}

function updateWarnSymbol(latest, expectedW) {
  const belowExpected = latest < expectedW;

  if (belowExpected) {
    if (warnBelowSince === null) {
      warnBelowSince = Date.now();
    }

    const elapsed = Date.now() - warnBelowSince;

    if (elapsed >= WARN_THRESHOLD_MS) {
      warnActive = true;
      warnSymbol.classList.add("warn-active");
      warnSymbol.classList.add("warn-blink");
    }
  } else {
    warnBelowSince = null;
    warnActive     = false;
    warnSymbol.classList.remove("warn-active", "warn-blink");
    closeWarnPopup();
  }
}

/* ================= MOVING AVERAGE ================= */

function calculateMovingAverage(arr, window = 5) {
  if (arr.length === 0) return 0;
  const slice = arr.slice(-Math.min(window, arr.length));
  return slice.reduce((a, b) => a + b, 0) / slice.length;
}

/* ================= DYNAMIC AXIS HELPER ================= */

/**
 * Computes a nice { min, max, stepSize } that adapts to the visible
 * data range, always encompassing both the moving-average values AND
 * the current expected baseline so neither line is ever clipped.
 *
 * Rules:
 *  - Always starts at 0.
 *  - Adds 15% headroom above the observed ceiling.
 *  - Rounds up to the nearest "nice" step for clean tick labels.
 *  - Falls back to a sensible default when there is no data yet.
 */
function niceAxis(values, fallbackMax, fallbackStep) {
  if (!values || values.length === 0) {
    return { min: 0, max: fallbackMax, stepSize: fallbackStep };
  }

  const dataMax = Math.max(...values);

  if (dataMax === 0) {
    return { min: 0, max: fallbackMax * 0.2 || fallbackMax, stepSize: fallbackStep * 0.2 || fallbackStep };
  }

  const rawCeil   = dataMax * 1.15;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawCeil)));
  const niceSteps = [1, 2, 2.5, 5, 10];

  let niceCeil = Infinity;
  for (const s of niceSteps) {
    const candidate = Math.ceil(rawCeil / (magnitude * s)) * (magnitude * s);
    if (candidate >= rawCeil && candidate < niceCeil) {
      niceCeil = candidate;
    }
  }

  const stepSize = niceCeil / 5;

  return { min: 0, max: niceCeil, stepSize };
}

/**
 * Recalculates the Y axis so it always fits both the moving-average
 * data AND the current expected baseline line.
 */
function updateAxis() {
  const expectedW = getExpectedW();

  // Include expectedW in the candidate values so the dashed baseline
  // is never clipped, even before real data arrives.
  const combined = [...movingAvgData, expectedW];

  const axis = niceAxis(combined, expectedW * 2, expectedW * 0.4);

  const yScale = healthChart.options.scales.y;
  yScale.min              = axis.min;
  yScale.max              = axis.max;
  yScale.ticks.stepSize   = axis.stepSize;
}

/* ================= CONDITION SELECTOR UI ================= */

function buildConditionSelector() {
  const crt = document.querySelector(".crt");
  if (!crt) return;

  const wrapper = document.createElement("div");
  wrapper.id = "conditionSelector";
  wrapper.style.cssText = `
    display:         flex;
    gap:             10px;
    justify-content: center;
    margin-bottom:   12px;
    flex-wrap:       wrap;
  `;

  Object.entries(CONDITIONS).forEach(([key, cond]) => {
    const btn = document.createElement("button");
    btn.id          = "btn-" + key;
    btn.textContent = cond.label;
    btn.style.cssText = `
      background:     transparent;
      border:         1px solid ${cond.color};
      color:          ${cond.color};
      font-family:    monospace;
      font-size:      11px;
      letter-spacing: 1px;
      padding:        6px 14px;
      cursor:         pointer;
      text-transform: uppercase;
      opacity:        0.5;
      transition:     opacity 0.2s, box-shadow 0.2s;
    `;

    btn.addEventListener("click", () => {
      activeCondition = key;

      // Reset warning when condition changes — new baseline, fresh timer
      warnBelowSince = null;
      warnActive     = false;
      warnSymbol.classList.remove("warn-active", "warn-blink");
      closeWarnPopup();

      updateButtonStyles();
      rebuildExpectedLine();
      updateAxis();
      healthChart.update();
    });

    wrapper.appendChild(btn);
  });

  const overlay = document.getElementById("healthOverlay");
  if (overlay) {
    crt.insertBefore(wrapper, overlay);
  } else {
    crt.insertBefore(wrapper, crt.querySelector("canvas"));
  }

  updateButtonStyles();
}

function updateButtonStyles() {
  Object.keys(CONDITIONS).forEach(key => {
    const btn = document.getElementById("btn-" + key);
    if (!btn) return;
    if (key === activeCondition) {
      btn.style.opacity   = "1";
      btn.style.boxShadow = `0 0 8px ${CONDITIONS[key].color}`;
    } else {
      btn.style.opacity   = "0.4";
      btn.style.boxShadow = "none";
    }
  });
}

/* ================= EXPECTED LINE ================= */

function getExpectedW() {
  return CONDITIONS[activeCondition].expectedW;
}

function rebuildExpectedLine() {
  const expected = getExpectedW();
  healthChart.data.datasets[0].data        = Array(timeLabels.length).fill(expected);
  healthChart.data.datasets[0].borderColor = CONDITIONS[activeCondition].color;
  healthChart.data.datasets[0].label       = `Expected: ${CONDITIONS[activeCondition].label} (W)`;
}

/* ================= CHART ================= */

const chartOptions = {
  responsive:          true,
  maintainAspectRatio: true,
  animation:           false,
  plugins: {
    legend: {
      labels: { color: "#ff8800", font: { family: "monospace" } }
    },
    tooltip: {
      callbacks: {
        label: ctx => {
          const val = ctx.parsed.y;
          return `${ctx.dataset.label}: ${(val * 1000).toFixed(1)} mW`;
        }
      }
    }
  },
  scales: {
    x: {
      ticks: { color: "#ff8800", maxRotation: 45 },
      grid:  { color: "rgba(255,136,0,0.1)" }
    },
    y: {
      min: 0,
      max: CONDITIONS[activeCondition].expectedW * 2,   // sensible initial range
      ticks: {
        color:    "#ff8800",
        stepSize: CONDITIONS[activeCondition].expectedW * 0.4,
        callback: v => (v * 1000).toFixed(1) + " mW"
      },
      grid: { color: "rgba(255,136,0,0.1)" }
    }
  }
};

const healthChart = new Chart(
  document.getElementById("healthChart"),
  {
    type: "line",
    data: {
      labels: timeLabels,
      datasets: [
        {
          label:       `Expected: ${CONDITIONS[activeCondition].label} (W)`,
          data:        [],
          borderColor: CONDITIONS[activeCondition].color,
          borderDash:  [6, 6],
          tension:     0,
          borderWidth: 2,
          pointRadius: 2
        },
        {
          label:       "Moving Avg Power (W)",
          data:        movingAvgData,
          borderColor: "#ff8800",
          tension:     0.3,
          borderWidth: 2,
          pointRadius: 2
        }
      ]
    },
    options: chartOptions
  }
);

/* ================= BUILD UI ================= */

buildConditionSelector();

/* ================= REAL-TIME LIVE LISTENER ================= */

liveRef.on("value", snap => {
  const d = snap.val();
  if (!d) return;

  if (timeLabels.length >= MAX_POINTS) {
    timeLabels.shift();
    powerData.shift();
    movingAvgData.shift();
    if (healthChart.data.datasets[0].data.length >= MAX_POINTS) {
      healthChart.data.datasets[0].data.shift();
    }
  }

  const now   = new Date();
  const power = d.power ?? 0;

  timeLabels.push(now.toLocaleTimeString());
  powerData.push(power);

  const avg = calculateMovingAverage(powerData);
  movingAvgData.push(avg);

  healthChart.data.datasets[0].data.push(getExpectedW());
  healthChart.data.datasets[0].borderColor = CONDITIONS[activeCondition].color;
  healthChart.data.datasets[0].label       = `Expected: ${CONDITIONS[activeCondition].label} (W)`;

  // Dynamically rescale the Y axis then redraw
  updateAxis();
  healthChart.update();

  /* ---- Health % overlay ---- */
  const expectedW = getExpectedW();
  const healthPct = Math.min(100, (avg / expectedW) * 100).toFixed(1);

  const overlay = document.getElementById("healthOverlay");
  if (overlay) {
    overlay.textContent = `HEALTH: ${healthPct}%  [${CONDITIONS[activeCondition].label}]`;
  }

  /* ---- Warning system ---- */
  updateWarnSymbol(avg, expectedW);
});

/* ================= CUSTOM CRT CURSOR ================= */

const cursor = document.querySelector(".crt-cursor");
document.addEventListener("mousemove", (e) => {
  cursor.style.left = e.clientX + "px";
  cursor.style.top  = e.clientY + "px";
});