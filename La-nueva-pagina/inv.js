"use strict";

/* ============================================================
   🔵 CONTROL DE PANTALLAS
   ============================================================ */
function showSection(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("activa"));
  const el = document.getElementById(id);
  if (el) el.classList.add("activa");
}

/* botón para ir a votar (pantalla 2) */
const btnIrVotar = document.getElementById("btn-ir-votar");
if (btnIrVotar) btnIrVotar.addEventListener("click", () => showSection("pantalla-votar"));

/* ============================================================
   🔵 CARRUSEL (IDs: carousel-track, carousel-viewport)
   ============================================================ */
const track = document.getElementById("carousel-track");
const viewportEl = document.querySelector(".carousel-viewport");

if (!track || !viewportEl) {
  console.warn("Carrusel: faltan elementos #carousel-track o .carousel-viewport en el DOM.");
} else {

  let originalItems = Array.from(track.children);
  const originalCount = originalItems.length || 0;

  // Si no hay items, salir
  if (originalCount === 0) {
    console.warn("Carrusel: no hay elementos .carousel-item dentro de #carousel-track.");
  } else {
    // --- Clones para loop infinito (append + prepend) ---
    // (Si ya existían clones por alguna razón, los dejamos; esto asume estado inicial limpio)
    for (let i = 0; i < originalCount; i++) {
      track.appendChild(originalItems[i].cloneNode(true));
    }
    for (let i = originalCount - 1; i >= 0; i--) {
      track.insertBefore(originalItems[i].cloneNode(true), track.firstChild);
    }

    let allItems = Array.from(track.children);
    let currentTranslate = 0;
    let startTranslate = 0;
    let dragging = false;
    let startX = 0;
    let currentCentroIdx = originalCount; // primero original tras clones left

    /* Aplica translate (y guarda valor) */
    function applyTranslate(tx, animate = true) {
      track.style.transition = animate ? "transform .45s cubic-bezier(.25,1,.5,1)" : "none";
      track.style.transform = `translateX(${tx}px)`;
      currentTranslate = tx;
    }

    /* Calcula tx para centrar un item por índice (allItems) */
    function computeTranslateForIndex(idx) {
      // refrescar rects
      const viewport = viewportEl.getBoundingClientRect();
      const itemRect = allItems[idx].getBoundingClientRect();
      const viewportCenter = viewport.left + viewport.width / 2;
      const itemCenter = itemRect.left + itemRect.width / 2;
      // delta respecto al translate actual
      return currentTranslate + (viewportCenter - itemCenter);
    }

    /* Centrar índice (y corregir loop si es necesario) */
    function centerIndex(idx, animate = true) {
      // seguridad: si idx fuera fuera de rango lo normalizamos
      if (idx < 0) idx = 0;
      if (idx >= allItems.length) idx = allItems.length - 1;
      const targetTx = computeTranslateForIndex(idx);
      applyTranslate(targetTx, animate);

      setTimeout(() => {
        updateCenterClass();
        currentCentroIdx = idx;
        fixLoopIfNeeded();
      }, animate ? 480 : 20);
    }

    /* Actualiza la clase 'centro' según la posición visual actual */
    function updateCenterClass() {
      const viewport = viewportEl.getBoundingClientRect();
      const centerX = viewport.left + viewport.width / 2;
      let best = 0;
      let bestDist = Infinity;
      allItems.forEach((it, i) => {
        it.classList.remove("centro");
        const r = it.getBoundingClientRect();
        const itemCenter = r.left + r.width / 2;
        const d = Math.abs(itemCenter - centerX);
        if (d < bestDist) { bestDist = d; best = i; }
      });
      if (allItems[best]) allItems[best].classList.add("centro");
      currentCentroIdx = best;
    }

    /* Si estamos en clones, saltar silenciosamente al original equivalente */
    function fixLoopIfNeeded() {
      const startOriginal = originalCount;
      const endOriginal = originalCount + originalCount - 1; // clonCount === originalCount
      // derecha (sobrepasó al final)
      if (currentCentroIdx > endOriginal) {
        const offset = currentCentroIdx - (endOriginal + 1); // 0..originalCount-1
        const targetIdx = startOriginal + offset;
        // salto sin animación
        requestAnimationFrame(() => centerIndex(targetIdx, false));
        return;
      }
      // izquierda (antes del inicio)
      if (currentCentroIdx < startOriginal) {
        const offset = startOriginal - currentCentroIdx; // 1..originalCount
        const targetIdx = endOriginal - (offset - 1);
        requestAnimationFrame(() => centerIndex(targetIdx, false));
        return;
      }
    }

    /* Inicializar: esperar layout y centrar el primer original */
    window.addEventListener("load", () => {
      setTimeout(() => {
        allItems = Array.from(track.children);
        // base predecible
        applyTranslate(0, false);
        updateCenterClass();
        // centramos en la posición que corresponde al primer original
        centerIndex(currentCentroIdx, false);
      }, 80);
    });

    /* ---------- DRAG (pointer events) ---------- */
    track.addEventListener("pointerdown", (e) => {
      dragging = true;
      startX = e.clientX;
      startTranslate = currentTranslate;
      track.setPointerCapture?.(e.pointerId);
      track.style.transition = "none";
    });

    track.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const newTx = startTranslate + dx;
      applyTranslate(newTx, false);
      updateCenterClass(); // actualiza visualmente mientras arrastras
    });

    function endDrag(e) {
      if (!dragging) return;
      dragging = false;
      const dx = (e && typeof e.clientX === "number") ? (e.clientX - startX) : 0;
      const w = allItems[0].getBoundingClientRect().width || 1;
      const threshold = w * 0.22; // umbral ligeramente menor para mejor UX

      updateCenterClass(); // asegúrate de tener el centro actualizado antes de decidir

      if (dx < -threshold) {
        centerIndex(currentCentroIdx + 1, true);
      } else if (dx > threshold) {
        centerIndex(currentCentroIdx - 1, true);
      } else {
        centerIndex(currentCentroIdx, true);
      }
    }

    track.addEventListener("pointerup", endDrag);
    track.addEventListener("pointercancel", endDrag);
    // también por si sueltas fuera del track
    document.addEventListener("pointerup", endDrag);

    // prevenir scroll dentro del viewport al arrastrar en móvil
    viewportEl.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });

    /* ---------- CLICK en item: si no es centro => centrar; si es centro => confirmar voto ---------- */
    // Referencias al overlay y botones de confirm (si existen en tu HTML)
    const overlay = document.getElementById("confirmOverlay");
    const btnConfirmYes = document.getElementById("confirmYes");
    const btnConfirmNo = document.getElementById("confirmNo");
    const confirmTitleEl = document.getElementById("confirmTitle");
    const confirmTextEl = document.getElementById("confirmText");

    function openConfirm(titleText) {
      // fallback: si no existe overlay, usar window.confirm
      if (!overlay) {
        const ok = window.confirm(`¿Deseas votar por "${titleText}"?`);
        if (ok) showSection("pantalla-gracias");
        return;
      }
      if (confirmTitleEl) confirmTitleEl.textContent = `Votar por: ${titleText}`;
      if (confirmTextEl) confirmTextEl.textContent = `¿Deseas confirmar tu voto por "${titleText}"?`;
      overlay.classList.remove("hidden");
      overlay.style.display = "flex";
    }

    function closeConfirm() {
      if (!overlay) return;
      overlay.classList.add("hidden");
      overlay.style.display = "none";
    }

    if (btnConfirmYes) btnConfirmYes.addEventListener("click", () => {
      closeConfirm();
      showSection("pantalla-gracias");
    });
    if (btnConfirmNo) btnConfirmNo.addEventListener("click", () => {
      closeConfirm();
    });

    track.addEventListener("click", (e) => {
      // si venías arrastrando, ignorar el click fantasma
      if (dragging) return;

      // refrescar lista por si el DOM cambió
      allItems = Array.from(track.children);

      const item = e.target.closest(".carousel-item");
      if (!item) return;

      const idx = allItems.indexOf(item);
      if (idx === -1) return;

      // actualizar clases para determinar correctamente el centro actual
      updateCenterClass();

      // si el item clicado ya es el centro, abrimos confirm
      if (item.classList.contains("centro")) {
        // obtener título del item: usa data-title o alt
        const img = item.querySelector("img");
        const titleText = (img && (img.dataset?.title || img.alt)) || "Equipo";
        openConfirm(titleText);
      } else {
        centerIndex(idx, true);
      }
    });
  }
}
