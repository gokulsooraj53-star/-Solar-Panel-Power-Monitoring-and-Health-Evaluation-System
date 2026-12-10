/* ================= BOOT SEQUENCE ================= */

const bootLines = ["Loading Analytics...", ""];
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
      line++; char = 0;
      setTimeout(typeBoot, 250);
    }
  } else {
    setTimeout(() => bootScreen.style.display = "none", 800);
  }
}
typeBoot();

/* ================= FIREBASE ================= */

let db, logsRef;

try {
  if (!firebase.apps.length) {
    firebase.initializeApp({
      apiKey:      "AIzaSyBB-AfO-1yOKBCy0OjB8hvGjaRDHQ_j2Jw",
      authDomain:  "solarpanel-monitering-sm.firebaseapp.com",
      databaseURL: "https://solarpanel-monitering-sm-default-rtdb.asia-southeast1.firebasedatabase.app/",
      projectId:   "solarpanel-monitering-sm",
    });
  } else {
    firebase.app();
  }
  db      = firebase.database();
  logsRef = db.ref("solarSystem/logs");
} catch(e) {
  console.error("[Analytics] Firebase init failed:", e);
}

/* ================= AUTO-SCALE ================= */

/*
  Inspects actual data values and picks the most readable unit.
  Unit selection:
    maxWh < 0.001  →  µWh  (×1,000,000)
    maxWh < 1      →  mWh  (×1,000)
    else           →  Wh   (×1)
*/
function autoScale(valuesWh) {
  const maxWh = Math.max(...valuesWh, 1e-9);

  let unit, multiplier;
  if      (maxWh < 0.001) { unit = "µWh"; multiplier = 1e6;  }
  else if (maxWh < 1)     { unit = "mWh"; multiplier = 1000; }
  else                    { unit = "Wh";  multiplier = 1;    }

  const maxConverted = maxWh * multiplier;
  const rawStep      = maxConverted / 6;
  const magnitude    = Math.pow(10, Math.floor(Math.log10(rawStep || 1)));
  const niceStep     = Math.ceil(rawStep / magnitude) * magnitude;
  const niceMax      = Math.ceil(maxConverted / niceStep) * niceStep || niceStep;

  return { unit, multiplier, max: niceMax, stepSize: niceStep };
}

/* ================= APPLY SCALE IN-PLACE ================= */

/*
  Chart.js REQUIRES in-place mutation of chart.options.
  Reassigning chart.options = newObj silently breaks rendering.
  This patches only the y-axis properties that need to change.
*/
function applyScale(chart, scale) {
  const yAxis          = chart.options.scales.y;
  yAxis.min            = 0;
  yAxis.max            = scale.max;
  yAxis.ticks.stepSize = scale.stepSize;
  yAxis.ticks.callback = v => {
    const decimals = scale.stepSize < 1 ? 2 : 0;
    return v.toFixed(decimals) + " " + scale.unit;
  };
}

/* ================= STATUS OVERLAY ================= */

function setStatusOverlay(canvasId, overlayId, label, peakVal, unit) {
  let el = document.getElementById(overlayId);
  if (!el) {
    el = document.createElement("div");
    el.id = overlayId;
    el.style.cssText = `
      font-family:    monospace;
      font-size:      11px;
      color:          #ff8800;
      letter-spacing: 1px;
      margin-bottom:  6px;
      opacity:        0.75;
      text-transform: uppercase;
    `;
    const canvas = document.getElementById(canvasId);
    if (canvas && canvas.parentElement) {
      canvas.parentElement.insertBefore(el, canvas);
    }
  }
  el.textContent = `${label}  |  Peak: ${peakVal.toFixed(2)} ${unit}  |  Scale: ${unit}`;
}

/* ================= BASE CHART OPTIONS ================= */

function makeBaseOptions() {
  return {
    responsive:          true,
    maintainAspectRatio: true,
    animation:           false,
    plugins: {
      legend: {
        labels: { color: "#ff8800", font: { family: "monospace" } }
      },
      tooltip: {
        callbacks: {
          label: ctx => `${ctx.dataset.label}: ${ctx.parsed.y}`
        }
      }
    },
    scales: {
      x: {
        ticks: { color: "#ff8800", maxRotation: 45 },
        grid:  { color: "rgba(255,136,0,0.1)" }
      },
      y: {
        min:  0,
        max:  1,
        ticks: {
          color:    "#ff8800",
          stepSize: 0.2,
          callback: v => v + " Wh"   // overwritten by applyScale after data loads
        },
        grid: { color: "rgba(255,136,0,0.1)" }
      }
    }
  };
}

/* ================= CREATE CHARTS ================= */

const dailyChart = new Chart(
  document.getElementById("dailyChart"),
  {
    type: "bar",
    data: {
      labels: [],
      datasets: [{
        label:           "Energy (Wh)",
        data:            [],
        backgroundColor: "rgba(255,136,0,0.6)",
        borderColor:     "#ff8800",
        borderWidth:     2
      }]
    },
    options: makeBaseOptions()
  }
);

const monthlyChart = new Chart(
  document.getElementById("monthlyChart"),
  {
    type: "line",
    data: {
      labels: [],
      datasets: [{
        label:           "Monthly Energy (Wh)",
        data:            [],
        borderColor:     "#ffaa00",
        tension:         0.3,
        borderWidth:     2,
        fill:            true,
        backgroundColor: "rgba(255,170,0,0.08)"
      }]
    },
    options: makeBaseOptions()
  }
);

/* ================= PROCESS LOGGED DATA ================= */

logsRef.once("value").then(snapshot => {

  const logs = snapshot.val();

  if (!logs) {
    console.warn("[Analytics] No log data found at solarSystem/logs");
    setStatusOverlay("dailyChart",   "dailyStatus",   "Daily Energy",   0, "mWh");
    setStatusOverlay("monthlyChart", "monthlyStatus", "Monthly Energy", 0, "mWh");
    return;
  }

  const dailyEnergyWh   = {};
  const monthlyEnergyWh = {};

  // Sort dates chronologically
  Object.keys(logs).sort().forEach(date => {
    const dayLogs = logs[date];

    // Cast keys to numbers and sort numerically —
    // string sort breaks ordering for Unix timestamps
    const timestamps = Object.keys(dayLogs).map(Number).sort((a, b) => a - b);

    let energyWh = 0;

    for (let i = 1; i < timestamps.length; i++) {
      const prev = dayLogs[timestamps[i - 1]];
      const curr = dayLogs[timestamps[i]];

      // Guard: skip incomplete or null entries —
      // happens when ESP32 loses WiFi mid-write and Firebase
      // saves the timestamp key but never writes the fields beneath it
      if (!prev || !curr || prev.power == null || curr.power == null) continue;

      const dt       = timestamps[i] - timestamps[i - 1];          // seconds
      const avgPower = (prev.power + curr.power) / 2;               // Watts
      energyWh      += avgPower * (dt / 3600);                      // → Wh
    }

    dailyEnergyWh[date] = energyWh;

    const month = date.substring(0, 7);
    monthlyEnergyWh[month] = (monthlyEnergyWh[month] || 0) + energyWh;
  });

  /* ---------- Daily chart ---------- */
  const dailyValuesWh  = Object.values(dailyEnergyWh);
  const dailyScale     = autoScale(dailyValuesWh);
  const dailyConverted = dailyValuesWh.map(v => v * dailyScale.multiplier);
  const dailyPeak      = Math.max(...dailyConverted, 0);

  dailyChart.data.labels            = Object.keys(dailyEnergyWh);
  dailyChart.data.datasets[0].data  = dailyConverted;
  dailyChart.data.datasets[0].label = `Energy (${dailyScale.unit})`;

  applyScale(dailyChart, dailyScale);
  dailyChart.options.plugins.tooltip.callbacks.label =
    ctx => `Energy: ${ctx.parsed.y.toFixed(2)} ${dailyScale.unit}`;

  dailyChart.update();
  setStatusOverlay("dailyChart", "dailyStatus", "Daily Energy", dailyPeak, dailyScale.unit);

  /* ---------- Monthly chart ---------- */
  const monthlyValuesWh  = Object.values(monthlyEnergyWh);
  const monthlyScale     = autoScale(monthlyValuesWh);
  const monthlyConverted = monthlyValuesWh.map(v => v * monthlyScale.multiplier);
  const monthlyPeak      = Math.max(...monthlyConverted, 0);

  monthlyChart.data.labels            = Object.keys(monthlyEnergyWh);
  monthlyChart.data.datasets[0].data  = monthlyConverted;
  monthlyChart.data.datasets[0].label = `Monthly Energy (${monthlyScale.unit})`;

  applyScale(monthlyChart, monthlyScale);
  monthlyChart.options.plugins.tooltip.callbacks.label =
    ctx => `Energy: ${ctx.parsed.y.toFixed(2)} ${monthlyScale.unit}`;

  monthlyChart.update();
  setStatusOverlay("monthlyChart", "monthlyStatus", "Monthly Energy", monthlyPeak, monthlyScale.unit);

}).catch(err => {
  console.error("[Analytics] Firebase read failed:", err);
});

/* ================= CUSTOM CRT CURSOR ================= */

const cursor = document.querySelector(".crt-cursor");
document.addEventListener("mousemove", e => {
  cursor.style.left = e.clientX + "px";
  cursor.style.top  = e.clientY + "px";
});