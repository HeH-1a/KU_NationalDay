/**
 * draw-service.js — asks the server for the next grand prize winner (POST /api/draws/draw).
 *
 * The wheel (draw-wheel.js) never chooses a winner: it asks this service and animates to the
 * Guest ID the server returns. The server picks at random from the entry pool, records the
 * draw at once as waiting for a decision, and never picks a Guest ID already drawn this year.
 * If a draw is already waiting (for example another desk drew it), that one comes back.
 */
(function () {
  "use strict";

  var API = window.KUND_API;
  function toast(msg) { if (window.KUND_KIT) window.KUND_KIT.toast(msg); }

  window.KUND_DRAW = {
    /**
     * @returns Promise of {id, name, no, draw} for the next winner, null when nobody is left, or
     * {failed: true} when the draw was refused (the reason is shown as a message).
     */
    next: function () {
      if (!API) return Promise.resolve(null);
      return API.post("draws/draw", {}).then(function (r) {
        if (!r.ok) {
          if (r.data.error.code === "empty") return null;
          toast(r.data.error.message);
          return { failed: true };
        }
        var d = r.data.draw;
        return { id: d.guest, name: d.name, no: d.no, draw: d };
      });
    }
  };
})();
