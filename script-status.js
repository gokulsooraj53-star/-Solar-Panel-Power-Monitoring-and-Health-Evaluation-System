/* ================= BOOT SEQUENCE ================= */

const bootLines = [
  "Loading Panel Status...",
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

/* ================= GAUGES ================= */

class SemiGauge {
  constructor(id, max, label, decimals = 3) {
    this.canvas    = document.getElementById(id);
    this.ctx       = this.canvas.getContext("2d");
    this.max       = max;
    this.label     = label;
    this.decimals  = decimals;
    this.value     = 0;
    this.target    = 0;
    this.animating = false;
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  resize() {
    const size         = this.canvas.parentElement.offsetWidth;
    this.canvas.width  = size;
    this.canvas.height = size * 0.65;
    this.draw();
  }

  set(v) {
    this.target = Math.min(v, this.max);
    if (!this.animating) this.animate();
  }

  animate() {
    this.animating = true;
    const diff = this.target - this.value;
    if (Math.abs(diff) < 0.0001) {
      this.value     = this.target;
      this.animating = false;
      this.draw();
      return;
    }
    this.value += diff * 0.1;
    this.draw();
    requestAnimationFrame(() => this.animate());
  }

  draw() {
    const { ctx, canvas } = this;
    const w  = canvas.width;
    const h  = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx       = w / 2;
    const cy       = h;
    const r        = w * 0.42;
    const segments = 60;
    const start    = Math.PI;
    const segAngle = Math.PI / segments;

    // Dim background track
    ctx.lineWidth   = w * 0.03;
    ctx.strokeStyle = "rgba(255,136,0,0.25)";
    for (let i = 0; i < segments; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, start + i * segAngle, start + i * segAngle + segAngle * 0.8);
      ctx.stroke();
    }

    // Active fill — driven by target so the arc always matches the label
    const active = Math.floor((this.target / this.max) * segments);
    ctx.lineWidth   = w * 0.035;
    ctx.strokeStyle = "#ff8800";
    ctx.shadowColor = "#ff8800";
    ctx.shadowBlur  = 10;
    for (let i = 0; i < active; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, start + i * segAngle, start + i * segAngle + segAngle * 0.8);
      ctx.stroke();
    }

    ctx.shadowBlur = 0;

    // Value label — identical string to the DOM readout, uniform style
    ctx.fillStyle = "#ff8800";
    ctx.textAlign = "center";
    ctx.font      = `${w * 0.12}px monospace`;
    ctx.fillText(this.target.toFixed(this.decimals), cx, h - h * 0.22);
  }
}

/*
  Panel rated: 6 V, 250 mA, 1.5 W
  All gauges show exactly 3 decimal places, same value as the DOM readout below.
*/
const voltageGauge = new SemiGauge("voltageGauge", 6,    "Voltage", 3);
const currentGauge = new SemiGauge("currentGauge", 0.25, "Current", 3);
const powerGauge   = new SemiGauge("powerGauge",   1.5,  "Power",   3);

/* ================= REAL-TIME LIVE LISTENER ================= */

liveRef.on("value", snap => {
  const d = snap.val();
  if (!d) return;

  const voltage = d.voltage || 0;
  const current = d.current || 0;
  const power   = d.power   || 0;

  // DOM readouts — 3 decimal places, no rounding beyond Firebase precision
  document.getElementById("voltage").innerText = voltage.toFixed(3);
  document.getElementById("current").innerText = (current * 1000).toFixed(3); // A → mA
  document.getElementById("power").innerText   = power.toFixed(3);

  voltageGauge.set(voltage);
  currentGauge.set(current);   // stored in A, gauge max is 0.25 A
  powerGauge.set(power);
});

/* ================= CUSTOM CRT CURSOR ================= */

const cursor = document.querySelector(".crt-cursor");
document.addEventListener("mousemove", (e) => {
  cursor.style.left = e.clientX + "px";
  cursor.style.top  = e.clientY + "px";
});