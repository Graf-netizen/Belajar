      // =====================================================================
      // UI (Fase 1): helper komponen dasar. Namespace global: BELAJAR.ui
      // Stepper: <div class="ui-stepper" data-min="0" data-max="20" data-value="5"> lihat BELAJAR.ui.stepperHtml
      // Perubahan nilai memicu event "stepper-change" (bubbles) dengan detail { value }.
      // =====================================================================
      window.BELAJAR = window.BELAJAR || {};
      BELAJAR.ui = (function () {
        const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
        function stepperHtml(id, opt) {
          const o = Object.assign({ min: 0, max: 99, value: 0, step: 1, label: "Jumlah" }, opt || {});
          return `<div class="ui-stepper" id="${id}" role="group" aria-label="${o.label}" data-min="${o.min}" data-max="${o.max}" data-step="${o.step}" data-value="${o.value}">` +
            `<button type="button" data-dir="-1" aria-label="Kurangi ${o.label}">−</button>` +
            `<output aria-live="polite">${o.value}</output>` +
            `<button type="button" data-dir="1" aria-label="Tambah ${o.label}">+</button></div>`;
        }
        function setStepper(el, value, silent) {
          const lo = +el.dataset.min, hi = +el.dataset.max, v = clamp(Math.round(+value), lo, hi);
          const changed = String(v) !== el.dataset.value;
          el.dataset.value = String(v);
          el.querySelector("output").textContent = v;
          const [dn, up] = el.querySelectorAll("button");
          dn.disabled = v <= lo; up.disabled = v >= hi;
          if (changed && !silent) el.dispatchEvent(new CustomEvent("stepper-change", { bubbles: true, detail: { value: v } }));
          return v;
        }
        const stepperValue = (el) => +el.dataset.value;
        // Satu pendengar klik untuk semua stepper (juga yang dibuat belakangan).
        document.addEventListener("click", (e) => {
          const b = e.target.closest(".ui-stepper button[data-dir]");
          if (!b) return;
          const el = b.closest(".ui-stepper");
          setStepper(el, +el.dataset.value + +b.dataset.dir * (+el.dataset.step || 1));
        });
        function initSteppers(root) { (root || document).querySelectorAll(".ui-stepper").forEach((el) => setStepper(el, el.dataset.value, true)); }
        // Segmented tabs/radio: tandai satu tombol terpilih lewat aria-checked.
        function markSeg(seg, match) {
          seg.querySelectorAll("button").forEach((b) => { const on = match(b); b.setAttribute("aria-checked", on ? "true" : "false"); });
        }
        return { stepperHtml, setStepper, stepperValue, initSteppers, markSeg, clamp };
      })();
