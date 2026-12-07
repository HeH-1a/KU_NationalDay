// js/animations/index.js
import { gsap as gsap8 } from "gsap";
import { ScrollTrigger as ScrollTrigger4 } from "gsap/ScrollTrigger";
import { ScrollToPlugin as ScrollToPlugin2 } from "gsap/ScrollToPlugin";
import { TextPlugin } from "gsap/TextPlugin";

// js/animations/core.js
if (typeof gsap === "undefined") {
  console.warn("GSAP not loaded \u2014 animations disabled");
}
function initCore() {
  if (typeof gsap === "undefined") return;
  if (typeof ScrollTrigger !== "undefined") {
    gsap.registerPlugin(ScrollTrigger);
  }
  gsap.defaults({
    duration: 0.3,
    ease: "power2.out"
  });
  mm.add("(prefers-reduced-motion: reduce)", () => {
    gsap.defaults({ duration: 0 });
    gsap.set("*", { clearProps: "transform" });
    ScrollTrigger.getAll?.().forEach((st) => {
      if (st.animation) st.animation.progress(1).pause();
      st.refresh();
    });
  });
  mm.add("(pointer: fine)", () => {
    gsap.defaults({ duration: 0.3 });
    document.documentElement.classList.add("pointer-fine");
  });
  mm.add("(pointer: coarse)", () => {
    gsap.defaults({ duration: 0.2 });
    document.documentElement.classList.add("pointer-coarse");
    ScrollTrigger.getAll?.().forEach((st) => {
      if (st.vars.pin) st.disable();
      if (st.vars.scrub) st.vars.scrub = false;
    });
  });
}
var mm = typeof gsap !== "undefined" ? gsap.matchMedia() : {
  add: () => ({ revert: () => {
  } })
};
function reducedMotion2() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function isMobile() {
  return window.matchMedia("(pointer: coarse)").matches;
}
function refreshScroll() {
  if (typeof ScrollTrigger !== "undefined") ScrollTrigger.refresh();
}

// js/animations/entrance.js
import { gsap as gsap2 } from "gsap";
import { ScrollTrigger as ScrollTrigger2 } from "gsap/ScrollTrigger";
gsap2.registerPlugin(ScrollTrigger2);
function initEntrance() {
  if (reducedMotion2()) return;
  const hero = document.querySelector(".hero");
  if (hero) {
    const heroItems = hero.querySelectorAll(".reveal-item");
    if (heroItems.length) {
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap2.from(heroItems, {
          y: 30,
          opacity: 0,
          duration: 0.7,
          ease: "power2.out",
          stagger: 0.1,
          delay: 0.2
        });
      });
    }
  }
  gsap2.utils.toArray(".section--reveal").forEach((section) => {
    const items = section.querySelectorAll(".reveal-item");
    if (!items.length) return;
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap2.from(items, {
        y: 24,
        opacity: 0,
        duration: 0.5,
        ease: "power2.out",
        stagger: 0.06,
        scrollTrigger: {
          trigger: section,
          start: "top 85%",
          toggleActions: "play none none reverse"
        }
      });
    });
  });
  gsap2.utils.toArray(".stagger-reveal").forEach((list) => {
    const items = list.querySelectorAll(".stagger-item");
    if (!items.length) return;
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap2.from(items, {
        y: 16,
        opacity: 0,
        duration: 0.4,
        ease: "power2.out",
        stagger: 0.04,
        scrollTrigger: {
          trigger: list,
          start: "top 90%",
          toggleActions: "play none none reverse"
        }
      });
    });
  });
  const valueProps = document.querySelector(".value-prop-strip");
  if (valueProps) {
    const items = valueProps.querySelectorAll(".reveal-item");
    if (items.length) {
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap2.from(items, {
          y: 20,
          opacity: 0,
          duration: 0.5,
          ease: "power2.out",
          stagger: 0.08,
          scrollTrigger: {
            trigger: valueProps,
            start: "top 90%",
            toggleActions: "play none none reverse"
          }
        });
      });
    }
  }
  gsap2.utils.toArray(".page-header.reveal-item").forEach((header) => {
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap2.from(header, {
        y: 20,
        opacity: 0,
        duration: 0.5,
        ease: "power2.out",
        scrollTrigger: {
          trigger: header,
          start: "top 95%",
          toggleActions: "play none none reverse"
        }
      });
    });
  });
  gsap2.utils.toArray(".stat__value[data-count]").forEach((el) => {
    const target = parseFloat(el.dataset.count);
    if (isNaN(target)) return;
    const isInt = Number.isInteger(target);
    const decimals = el.dataset.countDecimals ? parseInt(el.dataset.countDecimals) : 0;
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap2.from(el, {
        textContent: 0,
        duration: 1.5,
        ease: "power2.out",
        snap: { textContent: decimals ? 0.1 : 1 },
        scrollTrigger: {
          trigger: el,
          start: "top 90%",
          toggleActions: "play none none reverse"
        },
        onUpdate: function() {
          const val = this.targets()[0].textContent;
          el.textContent = isInt ? Math.round(val).toLocaleString() : parseFloat(val).toFixed(decimals);
        }
      });
    });
  });
  gsap2.utils.toArray(".progress__bar[data-progress]").forEach((bar) => {
    const target = parseFloat(bar.dataset.progress);
    if (isNaN(target)) return;
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap2.from(bar, {
        width: "0%",
        duration: 1,
        ease: "power2.out",
        scrollTrigger: {
          trigger: bar,
          start: "top 90%",
          toggleActions: "play none none reverse"
        }
      });
    });
  });
}

// js/animations/scroll.js
import { gsap as gsap3 } from "gsap";
import { ScrollTrigger as ScrollTrigger3 } from "gsap/ScrollTrigger";
gsap3.registerPlugin(ScrollTrigger3);
function initScroll() {
  if (reducedMotion2()) return;
  const pearlField = document.querySelector(".hero .pearl-field");
  if (pearlField && !isMobile()) {
    mm.add("(pointer: fine)", () => {
      gsap3.to(pearlField, {
        yPercent: 15,
        ease: "none",
        scrollTrigger: {
          trigger: ".hero",
          start: "top top",
          end: "bottom top",
          scrub: 0.5
        }
      });
    });
  }
  document.querySelectorAll(".wave-divider").forEach((wave) => {
    const section = wave.closest("section");
    if (!section) return;
    mm.add("(pointer: fine)", () => {
      gsap3.to(wave, {
        yPercent: 10,
        ease: "none",
        scrollTrigger: {
          trigger: section,
          start: "top bottom",
          end: "bottom top",
          scrub: 0.3
        }
      });
    });
  });
  document.querySelectorAll(".timeline").forEach((timeline) => {
    const items = timeline.querySelectorAll(".timeline__item:not(.is-past)");
    if (!items.length) return;
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap3.from(items, {
        x: -30,
        opacity: 0,
        duration: 0.5,
        ease: "power2.out",
        stagger: 0.08,
        scrollTrigger: {
          trigger: timeline,
          start: "top 85%",
          toggleActions: "play none none reverse"
        }
      });
    });
  });
  function initScrollShadow(container) {
    const scrollEl = container.querySelector(".table-wrap, .chips, .tabs");
    if (!scrollEl) return;
    if (container.querySelector(".scroll-shadow")) return;
    const shadow = document.createElement("div");
    shadow.className = "scroll-shadow";
    shadow.style.cssText = `
      position: absolute;
      inset-inline-end: 0;
      top: 0;
      bottom: 0;
      width: 40px;
      background: linear-gradient(to right, transparent, var(--color-surface));
      pointer-events: none;
      opacity: 0;
      transition: opacity 200ms ease;
      z-index: 1;
    `;
    container.style.position = "relative";
    container.appendChild(shadow);
    const handleScroll = () => {
      const atEnd = scrollEl.scrollLeft + scrollEl.clientWidth >= scrollEl.scrollWidth - 10;
      shadow.style.opacity = atEnd ? "0" : "1";
    };
    scrollEl.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
  }
  document.querySelectorAll(".table-wrap, .chips, .tabs").forEach(initScrollShadow);
  gsap3.utils.toArray(".card--interactive:not(.reveal-item)").forEach((card) => {
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap3.from(card, {
        y: 20,
        opacity: 0,
        duration: 0.5,
        ease: "power2.out",
        scrollTrigger: {
          trigger: card,
          start: "top 90%",
          toggleActions: "play none none reverse"
        }
      });
    });
  });
}

// js/animations/micro.js
import { gsap as gsap4 } from "gsap";
function initMicro() {
  document.querySelectorAll(".btn:not(:disabled):not(.btn--loading)").forEach((btn) => {
    let pressTween;
    const onPress = () => {
      if (btn.classList.contains("btn--loading")) return;
      pressTween = gsap4.to(btn, {
        scale: 0.96,
        duration: 0.08,
        ease: "power2.in"
      });
    };
    const onRelease = () => {
      pressTween?.kill();
      gsap4.to(btn, {
        scale: 1,
        duration: 0.15,
        ease: "back.out(2)"
      });
    };
    btn.addEventListener("pointerdown", onPress);
    btn.addEventListener("pointerup", onRelease);
    btn.addEventListener("pointerleave", onRelease);
    btn.addEventListener("pointercancel", onRelease);
  });
  mm.add("(pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
    document.querySelectorAll(".btn--primary:not(:disabled)").forEach((btn) => {
      const xTo = gsap4.quickTo(btn, "x", { duration: 0.4, ease: "power3.out" });
      const yTo = gsap4.quickTo(btn, "y", { duration: 0.4, ease: "power3.out" });
      btn.addEventListener("mousemove", (e) => {
        const rect = btn.getBoundingClientRect();
        const x = (e.clientX - rect.left - rect.width / 2) * 0.15;
        const y = (e.clientY - rect.top - rect.height / 2) * 0.15;
        xTo(x);
        yTo(y);
      });
      btn.addEventListener("mouseleave", () => {
        xTo(0);
        yTo(0);
      });
    });
  });
  document.querySelectorAll(".card--interactive, .album-card, .choice--card").forEach((card) => {
    card.addEventListener("mouseenter", () => {
      gsap4.to(card, {
        y: -4,
        duration: 0.2,
        ease: "power2.out"
      });
    });
    card.addEventListener("mouseleave", () => {
      gsap4.to(card, {
        y: 0,
        duration: 0.2,
        ease: "power2.in"
      });
    });
  });
  document.querySelectorAll(".tabs, .chips").forEach((container) => {
    const indicator = container.querySelector(".active-indicator");
    if (!indicator) return;
    function updateIndicator(activeEl) {
      if (!activeEl) return;
      const rect = activeEl.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      gsap4.to(indicator, {
        x: rect.left - containerRect.left,
        width: rect.width,
        duration: 0.3,
        ease: "power2.out"
      });
    }
    const active = container.querySelector(".is-active, [aria-selected='true'], [aria-current='page']");
    if (active) updateIndicator(active);
    container.addEventListener("click", (e) => {
      const target = e.target.closest(".tab, .chip, [role='tab']");
      if (target && !target.classList.contains("is-active")) {
        updateIndicator(target);
      }
    });
  });
  document.querySelectorAll(".input, .select, .textarea").forEach((input) => {
    input.addEventListener("focus", () => {
      gsap4.to(input, {
        boxShadow: "0 0 0 3px var(--color-ring)",
        duration: 0.15,
        ease: "power2.out"
      });
    });
    input.addEventListener("blur", () => {
      gsap4.to(input, {
        boxShadow: "none",
        duration: 0.15,
        ease: "power2.in"
      });
    });
  });
  document.querySelectorAll(".photo-tile").forEach((tile) => {
    const overlay = tile.querySelector(".photo-tile__overlay, .photo-tile__body");
    if (!overlay) return;
    tile.addEventListener("mouseenter", () => {
      gsap4.to(overlay, { opacity: 1, duration: 0.2, ease: "power2.out" });
    });
    tile.addEventListener("mouseleave", () => {
      gsap4.to(overlay, { opacity: 0.8, duration: 0.2, ease: "power2.in" });
    });
  });
}

// js/animations/drawers.js
import { gsap as gsap5 } from "gsap";
function initDrawers() {
  const navToggles = document.querySelectorAll("[data-drawer-toggle='site-nav']");
  const navDrawer = document.getElementById("site-nav");
  if (navDrawer) {
    let buildTimeline = function() {
      if (navTimeline) navTimeline.kill();
      navTimeline = gsap5.timeline({ paused: true, reversed: true });
      navTimeline.to(navDrawer, {
        translateX: "0%",
        visibility: "visible",
        duration: 0.25,
        ease: "power2.out"
      }).from(navDrawer.querySelectorAll(".site-nav__list a, .site-nav__actions > *"), {
        x: 20,
        opacity: 0,
        duration: 0.2,
        stagger: 0.04,
        ease: "power2.out"
      }, "<0.1");
      const backdrop = document.querySelector(".drawer-backdrop");
      if (backdrop) {
        navTimeline.from(backdrop, { opacity: 0, duration: 0.2 }, "<");
      }
    }, toggleNav = function(open) {
      if (reducedMotion()) {
        navDrawer.classList.toggle("is-open", open);
        document.body.classList.toggle("no-scroll", open);
        navToggles.forEach((btn) => btn.setAttribute("aria-expanded", open));
        return;
      }
      buildTimeline();
      if (open) navTimeline.play();
      else navTimeline.reverse();
      navDrawer.classList.toggle("is-open", open);
      document.body.classList.toggle("no-scroll", open);
      navToggles.forEach((btn) => btn.setAttribute("aria-expanded", open));
    };
    let navTimeline = null;
    navToggles.forEach((btn) => {
      btn.addEventListener("click", () => toggleNav(!navDrawer.classList.contains("is-open")));
    });
    document.addEventListener("click", (e) => {
      if (e.target.classList.contains("drawer-backdrop")) {
        toggleNav(false);
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && navDrawer.classList.contains("is-open")) {
        toggleNav(false);
      }
    });
    window.addEventListener("resize", () => {
      if (navDrawer.classList.contains("is-open")) buildTimeline();
    });
  }
  const sidebar = document.getElementById("staff-sidebar");
  const sidebarToggle = document.querySelector("[data-drawer-toggle='staff-sidebar']");
  const sidebarClose = sidebar?.querySelector(".staff-sidebar__close");
  if (sidebar) {
    const collapseBtn = sidebar.querySelector("[data-sidebar-collapse]");
    if (collapseBtn) {
      collapseBtn.addEventListener("click", () => {
        const collapsed = sidebar.classList.toggle("collapsed");
        gsap5.to(sidebar, {
          width: collapsed ? "72px" : "272px",
          duration: 0.25,
          ease: "power2.out"
        });
        gsap5.to(sidebar.querySelectorAll(".staff-nav__label, .staff-nav a span:not(.icon)"), {
          opacity: collapsed ? 0 : 1,
          duration: 0.15,
          ease: "power2.inOut"
        });
        collapseBtn.setAttribute("aria-expanded", !collapsed);
      });
    }
    if (isMobile()) {
      let buildSidebarTimeline = function() {
        if (sidebarTimeline) sidebarTimeline.kill();
        sidebarTimeline = gsap5.timeline({ paused: true, reversed: true });
        sidebarTimeline.to(sidebar, {
          translateX: "0%",
          visibility: "visible",
          duration: 0.25,
          ease: "power2.out"
        }).from(sidebar.querySelectorAll(".staff-nav a, .staff-sidebar__brand, .staff-sidebar__user"), {
          x: -20,
          opacity: 0,
          duration: 0.2,
          stagger: 0.03,
          ease: "power2.out"
        }, "<0.1");
      }, toggleSidebar = function(open) {
        if (reducedMotion()) {
          sidebar.classList.toggle("is-open", open);
          return;
        }
        buildSidebarTimeline();
        if (open) sidebarTimeline.play();
        else sidebarTimeline.reverse();
        sidebar.classList.toggle("is-open", open);
      };
      let sidebarTimeline = null;
      sidebarToggle?.addEventListener("click", () => toggleSidebar(!sidebar.classList.contains("is-open")));
      sidebarClose?.addEventListener("click", () => toggleSidebar(false));
      sidebar.querySelectorAll(".staff-nav a").forEach((link) => {
        link.addEventListener("click", () => toggleSidebar(false));
      });
      window.addEventListener("resize", () => {
        if (sidebar.classList.contains("is-open")) buildSidebarTimeline();
      });
    }
  }
}

// js/animations/dialogs.js
import { gsap as gsap6 } from "gsap";
function initDialogs() {
  const dialogTriggers = document.querySelectorAll("[data-dialog-open]");
  const dialogClosers = document.querySelectorAll("[data-dialog-close]");
  dialogTriggers.forEach((trigger) => {
    trigger.addEventListener("click", () => {
      const dialogId = trigger.dataset.dialogOpen;
      const dialog = document.getElementById(dialogId);
      if (dialog) openDialog(dialog);
    });
  });
  dialogClosers.forEach((closer) => {
    closer.addEventListener("click", () => {
      const dialog = closer.closest("dialog");
      if (dialog) closeDialog(dialog);
    });
  });
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) closeDialog(dialog);
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const openDialog2 = document.querySelector("dialog[open]");
      if (openDialog2) closeDialog(openDialog2);
    }
  });
  function openDialog(dialog) {
    const previousFocus = document.activeElement;
    dialog.dataset.previousFocus = previousFocus?.id || "";
    dialog.showModal();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap6.from(dialog, {
        scale: 0.92,
        opacity: 0,
        duration: 0.25,
        ease: "power2.out"
      });
      const backdrop = dialog.assignedSlot ? null : dialog.style.getPropertyValue("--backdrop");
      if (dialog.style) {
        const style = window.getComputedStyle(dialog, "::backdrop");
        if (style) {
          gsap6.from(dialog, { opacity: 0, duration: 0.2 });
        }
      }
    });
    setTimeout(() => {
      const focusable = dialog.querySelector(
        "button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])"
      );
      focusable?.focus();
    }, 50);
    trapFocus(dialog);
  }
  function closeDialog(dialog) {
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap6.to(dialog, {
        scale: 0.92,
        opacity: 0,
        duration: 0.15,
        ease: "power2.in",
        onComplete: () => {
          dialog.close();
          const prevId = dialog.dataset.previousFocus;
          if (prevId) document.getElementById(prevId)?.focus();
        }
      });
    });
    if (reducedMotion2()) {
      dialog.close();
      const prevId = dialog.dataset.previousFocus;
      if (prevId) document.getElementById(prevId)?.focus();
    }
  }
  function trapFocus(dialog) {
    const focusable = dialog.querySelectorAll(
      "button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])"
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    function handleTab(e) {
      if (e.key !== "Tab") return;
      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    dialog.addEventListener("keydown", handleTab);
    dialog.addEventListener("close", () => {
      dialog.removeEventListener("keydown", handleTab);
    }, { once: true });
  }
  window.showToast = function(message, type = "info", duration = 4e3) {
    const region = document.querySelector(".toast-region") || createToastRegion();
    const toast = document.createElement("div");
    toast.className = `toast toast--${type}`;
    toast.innerHTML = `
      <svg class="icon" aria-hidden="true"><use href="assets/icons/icons.svg#${type === "success" ? "check-circle" : type === "error" ? "x-circle" : type === "warning" ? "alert" : "info"}"/></svg>
      <span>${message}</span>
      <button class="toast__close" aria-label="Dismiss"><svg class="icon"><use href="assets/icons/icons.svg#x"/></svg></button>
    `;
    region.appendChild(toast);
    gsap6.from(toast, {
      y: 20,
      opacity: 0,
      duration: 0.3,
      ease: "power2.out"
    });
    const timer = setTimeout(() => dismissToast(toast), duration);
    toast.querySelector(".toast__close")?.addEventListener("click", () => {
      clearTimeout(timer);
      dismissToast(toast);
    });
    function dismissToast(el) {
      gsap6.to(el, {
        y: -20,
        opacity: 0,
        duration: 0.2,
        ease: "power2.in",
        onComplete: () => el.remove()
      });
    }
  };
  function createToastRegion() {
    const region = document.createElement("div");
    region.className = "toast-region";
    region.style.cssText = `
      position: fixed;
      inset-inline: 1.5rem;
      bottom: calc(3rem + env(safe-area-inset-bottom));
      z-index: 800;
      display: grid;
      justify-items: center;
      gap: 0.5rem;
      pointer-events: none;
    `;
    document.body.appendChild(region);
    return region;
  }
}

// js/animations/components.js
import { gsap as gsap7 } from "gsap";
function initComponents() {
  document.querySelectorAll("[data-collapse]").forEach((trigger) => {
    const targetId = trigger.dataset.collapse;
    const target = document.getElementById(targetId);
    if (!target) return;
    const isOpen = !target.hidden;
    target.style.overflow = "hidden";
    function toggle(open) {
      if (open === isOpen) return;
      const height = target.scrollHeight;
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (open) {
          target.hidden = false;
          gsap7.fromTo(
            target,
            { height: 0, opacity: 0 },
            { height, opacity: 1, duration: 0.3, ease: "power2.out", onComplete: () => target.style.height = "auto" }
          );
        } else {
          gsap7.to(target, {
            height: 0,
            opacity: 0,
            duration: 0.25,
            ease: "power2.in",
            onComplete: () => {
              target.hidden = true;
              target.style.height = "";
            }
          });
        }
      });
      if (reducedMotion2()) {
        target.hidden = !open;
      }
      trigger.setAttribute("aria-expanded", open);
    }
    trigger.addEventListener("click", () => toggle(!isOpen));
  });
  document.querySelectorAll(".tabs[data-animated-indicator]").forEach((tabs) => {
    const indicator = tabs.querySelector(".tab-indicator, .active-indicator");
    if (!indicator) return;
    function moveIndicator(activeTab) {
      const rect = activeTab.getBoundingClientRect();
      const tabsRect = tabs.getBoundingClientRect();
      gsap7.to(indicator, {
        x: rect.left - tabsRect.left,
        width: rect.width,
        duration: 0.3,
        ease: "power2.out"
      });
    }
    const active = tabs.querySelector(".tab.is-active, .tab[aria-selected='true']");
    if (active) moveIndicator(active);
    tabs.addEventListener("click", (e) => {
      const tab = e.target.closest(".tab");
      if (tab && !tab.classList.contains("is-active")) {
        moveIndicator(tab);
      }
    });
  });
  document.querySelectorAll(".stepper").forEach((stepper) => {
    const input = stepper.querySelector("input");
    const minus = stepper.querySelector("button:first-of-type");
    const plus = stepper.querySelector("button:last-of-type");
    function animateValue(newVal) {
      gsap7.to(input, {
        textContent: newVal,
        duration: 0.15,
        ease: "power2.out",
        snap: { textContent: 1 },
        onUpdate: function() {
          input.value = Math.round(this.targets()[0].textContent);
        }
      });
      gsap7.fromTo(
        input,
        { scale: 1.1 },
        { scale: 1, duration: 0.2, ease: "back.out(2)" }
      );
    }
    minus?.addEventListener("click", () => {
      const val = Math.max(parseInt(input.min) || 0, parseInt(input.value) - 1);
      input.value = val;
      animateValue(val);
    });
    plus?.addEventListener("click", () => {
      const val = Math.min(parseInt(input.max) || 99, parseInt(input.value) + 1);
      input.value = val;
      animateValue(val);
    });
  });
  document.querySelectorAll("[data-tooltip]").forEach((el) => {
    const tooltip = document.createElement("div");
    tooltip.className = "tooltip";
    tooltip.textContent = el.dataset.tooltip;
    tooltip.style.cssText = `
      position: absolute;
      z-index: 1000;
      padding: 0.5rem 0.75rem;
      background: var(--color-foreground);
      color: var(--color-surface);
      border-radius: 6px;
      font-size: 0.75rem;
      white-space: nowrap;
      opacity: 0;
      pointer-events: none;
      transform: translateY(4px);
    `;
    document.body.appendChild(tooltip);
    function show() {
      const rect = el.getBoundingClientRect();
      tooltip.style.left = `${rect.left + rect.width / 2}px`;
      tooltip.style.top = `${rect.top - 8}px`;
      tooltip.style.transform = "translateX(-50%) translateY(-100%)";
      gsap7.to(tooltip, { opacity: 1, y: 0, duration: 0.15, ease: "power2.out" });
    }
    function hide() {
      gsap7.to(tooltip, { opacity: 0, y: 4, duration: 0.1, ease: "power2.in" });
    }
    el.addEventListener("mouseenter", show);
    el.addEventListener("mouseleave", hide);
    el.addEventListener("focus", show);
    el.addEventListener("blur", hide);
  });
}

// js/animations/index.js
window.gsap = gsap8;
window.ScrollTrigger = ScrollTrigger4;
window.ScrollToPlugin = ScrollToPlugin2;
window.TextPlugin = TextPlugin;
gsap8.registerPlugin(ScrollTrigger4, ScrollToPlugin2, TextPlugin);
function initAnimations() {
  initCore();
  initEntrance();
  initScroll();
  initMicro();
  initDrawers();
  initDialogs();
  initComponents();
}
function reinitAnimations() {
  refreshScroll();
  initEntrance();
  initMicro();
  initComponents();
}
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initAnimations);
} else {
  initAnimations();
}
document.addEventListener("components:ready", () => {
  setTimeout(() => {
    reinitAnimations();
  }, 50);
});
window.KUND_Animations = {
  init: initAnimations,
  reinit: reinitAnimations,
  refresh: refreshScroll,
  mm
};
export {
  initAnimations,
  reinitAnimations
};
