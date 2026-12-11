/**
 * draw-wheel.js — prize wheel for the grand prize draw ceremony (pages/staff/draw.html).
 *
 * Visual only. The wheel NEVER chooses the winner: it reads the Guest ID already chosen
 * by the draw (data-winner on [data-wheel]; phase 2 fills it from the draw API) and
 * animates so that exact segment stops under the pointer.
 *
 *   [data-wheel]          data-winner, data-winner-name, data-entries (sample of the pool),
 *                         data-drawn (grand prize Guest IDs already drawn — confirmed or cancelled)
 *   [data-wheel-spin]     Start spin button
 *   [data-wheel-reveal]   opener that shows the existing result without spinning ("Show again")
 *   [data-wheel-decision] "confirm" / "cancel" — enabled once the winner is shown. They record the
 *                         decision and keep the ceremony open (phase 2: sends it to the draw API);
 *                         Start spin is then available again for the next draw.
 *
 * Next draw: after a decision, Start spin asks window.KUND_DRAW (draw-service.js) for the next
 * winner — it never returns an already-drawn Guest ID — then spins to it.
 *
 * Guest pop-up: the "you won the grand prize" notice (js/notices.js) is sent when the winner is
 * confirmed, never when the wheel stops: a guest never sees a win that is then cancelled.
 *
 * Draw records (draw-records.js): every winner the wheel stops on is recorded as "waiting for
 * a decision" — the page then shows the waiting message with Show again, even after the
 * ceremony is closed or the page reloaded — until Confirm or Cancel records the decision.
 *
 * Already-drawn guard: IDs in data-drawn never appear on the wheel, and the wheel refuses to
 * spin if it is given a winner who was already drawn. A confirmed or cancelled winner is added
 * to data-drawn straight away (phase 2: the server keeps this list in the database, and the
 * next draw sets a new data-winner / data-winner-name before Start spin).
 *
 * Phase 2 (server): the draw records load from the server first (KUND_DRAW_RECORDS.ready), then
 * the wheel starts. Each new draw is picked and recorded by the server (draw-service.js); the
 * wheel waits for its answer before spinning. Viewing a past event year: nothing can be drawn.
 */
(function () {
  "use strict";

  var READY = window.KUND_DRAW_RECORDS && window.KUND_DRAW_RECORDS.ready;
  if (READY) READY.then(start, start); else start();

  function start() {
  var wheel = document.querySelector("[data-wheel]");
  if (!wheel) return;

  var stage = wheel.closest("dialog");
  var disc = wheel.querySelector("[data-wheel-disc]");
  var svg = wheel.querySelector("[data-wheel-svg]");
  var pointer = wheel.querySelector("[data-wheel-pointer]");
  var spinBtn = stage.querySelector("[data-wheel-spin]");
  var drawNoEl = stage.querySelector("[data-draw-number]");
  var drawNo = drawNoEl ? parseInt(drawNoEl.textContent.replace(/\D/g, ""), 10) || 1 : 1;
  var statusEl = stage.querySelector("[data-wheel-status]");
  var codeEl = stage.querySelector("[data-wheel-code]");
  var nameEl = stage.querySelector("[data-wheel-name]");
  var decisionBtns = stage.querySelectorAll("[data-wheel-decision]");

  var NS = "http://www.w3.org/2000/svg";
  var SEGMENTS = 24;
  var R_SEG = 214;          // segment radius
  var R_TEXT = 138;         // where the Guest ID sits
  var COLORS = ["#6a1a1f", "#b9a27f", "#4a1215", "#f4ecdc"]; // Kingdom Post: maroon, sand, deep maroon, cream
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var winner = null;
  var drawn = {};           // Guest IDs already drawn for the grand prize
  (wheel.getAttribute("data-drawn") || "").split(/\s+/).forEach(function (id) { if (id) drawn[id] = true; });

  // Draw records (draw-records.js): decided draws stay off the wheel, and a drawn winner
  // still waiting for a decision is the one the ceremony shows (Show again / Start the draw)
  var records = window.KUND_DRAW_RECORDS || null;
  if (records) {
    records.decidedIds().forEach(function (id) { drawn[id] = true; });
    // Draw numbers come from this year's draw records only (a new year starts at #1)
    drawNo = records.nextNo() - 1;
    var waiting = records.pending();
    if (waiting) {
      wheel.setAttribute("data-winner", waiting.id);
      wheel.setAttribute("data-winner-name", waiting.name);
      if (waiting.no) drawNo = waiting.no;
    }
    // Shows the draw waiting for a decision, otherwise the number the next draw will get
    if (drawNoEl) drawNoEl.textContent = "#" + (waiting ? drawNo : drawNo + 1);
  }

  var ids = [];             // Guest IDs in segment order (clockwise from the top)
  var winnerIndex = 0;
  var rotation = 0;         // current disc rotation in degrees
  var frame = null;
  var state = "idle";       // idle | spinning | done | decided | needs-draw | empty

  /* ---------- Build the segments ---------- */
  function buildIds() {
    var pool = (wheel.getAttribute("data-entries") || "").split(/\s+/).filter(function (id) {
      return id && id !== winner && !drawn[id];
    });
    var list = pool.slice(0, SEGMENTS - 1);
    winnerIndex = -1;
    if (winner && !drawn[winner]) {
      // Where the winner sits on the wheel is purely visual; the winner itself is fixed.
      winnerIndex = Math.floor(Math.random() * (list.length + 1));
      list.splice(winnerIndex, 0, winner);
    }
    ids = list;
  }

  function polar(r, deg) {
    var rad = (deg - 90) * Math.PI / 180; // 0° = top, clockwise
    return [r * Math.cos(rad), r * Math.sin(rad)];
  }

  function el(name, attrs) {
    var node = document.createElementNS(NS, name);
    Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    return node;
  }

  function draw() {
    var n = ids.length;
    var seg = 360 / n;
    svg.textContent = "";

    // Outer rim
    svg.appendChild(el("circle", { r: 246, class: "prize-wheel__rim" }));
    svg.appendChild(el("circle", { r: 222, class: "prize-wheel__rim-inner" }));

    // Segments + labels
    ids.forEach(function (id, i) {
      var start = i * seg, end = start + seg;
      var a = polar(R_SEG, start), b = polar(R_SEG, end);
      var g = el("g", { class: "prize-wheel__seg" + (id === winner ? " is-winner-slot" : ""), "data-index": i });
      var color = COLORS[i % COLORS.length];
      g.appendChild(el("path", {
        d: "M0 0 L" + a[0].toFixed(2) + " " + a[1].toFixed(2) +
           " A" + R_SEG + " " + R_SEG + " 0 0 1 " + b[0].toFixed(2) + " " + b[1].toFixed(2) + " Z",
        fill: color,
        class: "prize-wheel__slice"
      }));
      var mid = start + seg / 2;
      var label = el("text", {
        class: "prize-wheel__label",
        transform: "rotate(" + (mid - 90) + ") translate(" + R_TEXT + " 0)",
        fill: (color === "#f4ecdc" || color === "#b9a27f") ? "#2e1214" : "#fff8ee",   // dark ink on the light segments
        "text-anchor": "middle",
        "dominant-baseline": "central"
      });
      label.textContent = id;
      g.appendChild(label);
      svg.appendChild(g);
    });

    // Rim lights between segments
    for (var i = 0; i < n; i++) {
      var p = polar(234, i * seg);
      svg.appendChild(el("circle", { cx: p[0].toFixed(2), cy: p[1].toFixed(2), r: 4.2, class: "prize-wheel__bulb" + (i % 2 ? " is-alt" : "") }));
    }
  }

  /* ---------- Spin ---------- */
  // Speed rises quickly, then eases down slowly — like a real wheel losing momentum.
  var PROFILE = (function () {
    var steps = 600, accel = 0.1, table = [0], total = 0;
    for (var s = 1; s <= steps; s++) {
      var t = s / steps;
      var v = t < accel ? Math.sin((t / accel) * Math.PI / 2)
                        : Math.pow((1 - t) / (1 - accel), 2.6);
      total += v;
      table.push(total);
    }
    return table.map(function (x) { return x / total; });
  })();

  function progress(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    var f = t * (PROFILE.length - 1), i = Math.floor(f);
    return PROFILE[i] + (PROFILE[i + 1] - PROFILE[i]) * (f - i);
  }

  function setRotation(deg) {
    rotation = deg;
    disc.style.transform = "rotate(" + deg + "deg)";
  }

  function targetRotation(turns) {
    var seg = 360 / ids.length;
    var center = winnerIndex * seg + seg / 2;
    var jitter = (Math.random() - 0.5) * seg * 0.6; // land inside the segment, not always dead centre
    var current = ((rotation % 360) + 360) % 360;
    var needed = ((-center + jitter - current) % 360 + 360) % 360;
    return rotation + turns * 360 + needed;
  }

  function tick() {
    pointer.classList.remove("is-ticking");
    void pointer.offsetWidth; // restart the CSS tick animation
    pointer.classList.add("is-ticking");
  }

  // Ask the server for the next winner (never one already drawn), without leaving the ceremony.
  // The server records the draw at once, so closing mid-spin still leaves it waiting.
  function nextDraw() {
    if (!window.KUND_DRAW) return Promise.resolve(false);
    var before = state;
    state = "drawing";
    spinBtn.disabled = true;
    statusEl.textContent = "Drawing…";
    return window.KUND_DRAW.next(Object.keys(drawn)).then(function (next) {
      if (next && next.failed) {                      // refused (the message is shown): try again later
        state = before;
        spinBtn.disabled = false;
        statusEl.textContent = "Ready for a new draw";
        return false;
      }
      if (!next) {
        state = "empty";
        spinBtn.disabled = true;
        statusEl.textContent = "No eligible entries are left for the draw.";
        return false;
      }
      wheel.setAttribute("data-winner", next.id);
      wheel.setAttribute("data-winner-name", next.name || "");
      drawNo = next.no || drawNo + 1;
      if (drawNoEl) drawNoEl.textContent = "#" + drawNo;
      if (records) records.record(next.draw);
      prepare();
      return state === "idle";
    });
  }

  function spin() {
    if (state === "decided" || state === "needs-draw") {
      nextDraw().then(function (ok) { if (ok) spin(); });
      return;
    }
    if (state !== "idle") return;
    state = "spinning";
    stage.classList.add("is-spinning");
    spinBtn.disabled = true;
    statusEl.textContent = "Spinning…";

    var from = rotation;
    var to = targetRotation(reduceMotion ? 1 : 8);
    var duration = reduceMotion ? 1500 : 8200;
    var seg = 360 / ids.length;
    var lastSeg = Math.floor(from / seg);
    var startTime = null;

    function step(now) {
      if (startTime === null) startTime = now;
      var t = Math.min(1, (now - startTime) / duration);
      var deg = from + (to - from) * progress(t);
      setRotation(deg);
      var current = Math.floor(deg / seg);
      if (current !== lastSeg && !reduceMotion) { lastSeg = current; tick(); }
      if (t < 1) frame = requestAnimationFrame(step);
      else finish();
    }
    frame = requestAnimationFrame(step);
  }

  function finish() {
    frame = null;
    state = "done";
    stage.classList.remove("is-spinning");
    stage.classList.add("is-revealed");
    var slot = svg.querySelector(".is-winner-slot");
    if (slot) slot.classList.add("is-winner");
    statusEl.textContent = "Winner";
    codeEl.hidden = false;
    nameEl.hidden = false;
    decisionBtns.forEach(function (btn) { btn.disabled = false; });
  }

  // "Show again": land on the existing result straight away
  function reveal() {
    if (state !== "idle") return;
    if (frame) cancelAnimationFrame(frame);
    state = "spinning";
    spinBtn.disabled = true;
    setRotation(targetRotation(0));
    finish();
  }

  // Confirm: record the decision, stay on the wheel (an absent winner: an administrator redoes the spin)
  function decide(kind) {
    if (state !== "done") return;
    state = "decided";
    // Decided: this Guest ID is not drawn again (unless an administrator redoes the spin for them)
    drawn[winner] = true;
    wheel.setAttribute("data-drawn", Object.keys(drawn).join(" "));
    if (records) records.decide(winner, kind).then(function (saved) {
      if (!saved) statusEl.textContent = "The decision couldn't be saved. The draw is still waiting.";
    });
    decisionBtns.forEach(function (btn) { btn.disabled = true; });
    statusEl.textContent = kind === "confirm" ? "Winner confirmed" : "Draw cancelled · winner absent";
    stage.classList.toggle("is-cancelled", kind === "cancel");
    if (kind === "confirm" && window.KUND_NOTICES) window.KUND_NOTICES.send({ to: winner, type: "grand" });
    spinBtn.disabled = false;
  }

  function prepare() {
    if (frame) cancelAnimationFrame(frame);
    frame = null;
    stage.classList.remove("is-spinning", "is-revealed", "is-cancelled");
    winner = wheel.getAttribute("data-winner");
    codeEl.textContent = winner;
    nameEl.textContent = wheel.getAttribute("data-winner-name") || "";
    buildIds();
    draw();
    setRotation(((rotation % 360) + 360) % 360);
    codeEl.hidden = true;
    nameEl.hidden = true;
    decisionBtns.forEach(function (btn) { btn.disabled = true; });
    if (winnerIndex === -1) {
      // The current Guest ID was already drawn: never land on it again — Start spin makes a new draw
      state = "needs-draw";
      spinBtn.disabled = !window.KUND_DRAW;
      statusEl.textContent = "Ready for a new draw";
      return;
    }
    state = "idle";
    spinBtn.disabled = false;
    statusEl.textContent = "Ready to spin";
    if (records && records.readOnly()) {
      state = "readonly";
      spinBtn.disabled = true;
      statusEl.textContent = "You're viewing a past event. Its records can't be changed.";
    }
  }

  // After "Redo the spin for guests" (js/pages/draw-redo.js): take the drawn list, the waiting draw
  // and the next number from the records again. Never during a spin.
  function resync() {
    if (!records || state === "spinning" || state === "drawing") return;
    drawn = {};
    records.decidedIds().forEach(function (id) { drawn[id] = true; });
    var w = records.pending();
    if (w) {
      wheel.setAttribute("data-winner", w.id);
      wheel.setAttribute("data-winner-name", w.name);
      drawNo = w.no;
    } else {
      wheel.removeAttribute("data-winner");            // the next spin asks the server for a new draw
      wheel.removeAttribute("data-winner-name");
      drawNo = records.nextNo() - 1;
    }
    if (drawNoEl) drawNoEl.textContent = "#" + (w ? drawNo : drawNo + 1);
    prepare();
  }
  window.KUND_WHEEL = { resync: resync, busy: function () { return state === "spinning" || state === "drawing"; } };

  spinBtn.addEventListener("click", spin);
  decisionBtns.forEach(function (btn) {
    btn.addEventListener("click", function () { decide(btn.getAttribute("data-wheel-decision")); });
  });
  stage.addEventListener("close", prepare);
  document.addEventListener("click", function (event) {
    if (event.target.closest("[data-wheel-reveal]")) setTimeout(reveal, 0);
  });

  prepare();
  }
})();
