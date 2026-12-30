"use strict";

/**
 * EMI Studio — interactive behaviour (vanilla ES6+, no frameworks).
 *
 * Responsibilities:
 *  - form validation, live preview and saved calculations
 *  - product catalogue (filter + map rendering)
 *  - amortisation schedule (monthly + yearly views) and CSV export
 *  - localStorage session restore, saved plans and theme
 *  - fetch() live FX rates with honest loading / error states
 */
(() => {
  const {
    calculateEMI,
    buildMonthlySchedule,
    summariseSchedule,
    summariseByYear,
    scheduleToCSV,
  } = window.EMICore;

  /* ------------------------------------------------------------------------
     Configuration
     ------------------------------------------------------------------------ */

  // Personalisation rule: first item = student's name + "_" + roll_no.
  // To personalise further, change the name below. The price is always
  // roll_no * 15 + 50, which is 815 for roll number 51.
  const STUDENT = Object.freeze({ name: "Nensi Kothari", rollNo: 51 });
  const PERSONALISED_NAME = `${STUDENT.name}_${STUDENT.rollNo}`;
  const PERSONALISED_PRICE = STUDENT.rollNo * 15 + 50;

  const LIMITS = Object.freeze({
    amount: { min: 500, max: 10000000 },
    rate: { min: 1, max: 36 },
    months: { min: 3, max: 360 },
    borrower: { min: 3, max: 40 },
    history: 8,
  });

  const STORAGE_KEYS = Object.freeze({
    draft: "emi-studio.draft.v1",
    history: "emi-studio.history.v1",
    theme: "emi-studio.theme.v1",
  });

  // Frankfurter's .dev host serves the current API directly (the old .app
  // host redirects without CORS headers, which browsers block).
  const FX_API_URL =
    "https://api.frankfurter.dev/v1/latest?from=INR&to=USD,EUR,GBP,JPY";

  const FX_CURRENCIES = Object.freeze(["USD", "EUR", "GBP", "JPY"]);

  // First product is always the personalised item (Nensi Kothari_51 at ₹815).
  const PRODUCTS = Object.freeze([
    {
      id: "nensi_kothari_51",
      name: PERSONALISED_NAME,
      price: PERSONALISED_PRICE,
      category: "Personalised",
      icon: "sparkles",
      featured: true,
    },
    {
      id: "smartphone",
      name: "Flagship Smartphone",
      price: 24999,
      category: "Gadgets",
      icon: "smartphone",
    },
    {
      id: "laptop",
      name: "Creator Laptop",
      price: 64990,
      category: "Gadgets",
      icon: "laptop",
    },
    {
      id: "hatchback",
      name: "Used Hatchback",
      price: 325000,
      category: "Mobility",
      icon: "car",
    },
    {
      id: "scooter",
      name: "City Scooter",
      price: 82000,
      category: "Mobility",
      icon: "bike",
    },
    {
      id: "makeover",
      name: "Home Makeover",
      price: 150000,
      category: "Home",
      icon: "home",
    },
    {
      id: "course",
      name: "Certification Course",
      price: 48000,
      category: "Education",
      icon: "education",
    },
  ]);

  /* ------------------------------------------------------------------------
     Icons (static inline SVG paths — no icon library)
     ------------------------------------------------------------------------ */

  const ICON_PATHS = Object.freeze({
    sparkles:
      '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/><path d="M5 16l.6 1.4L7 18l-1.4.6L5 20l-.6-1.4L3 18l1.4-.6L5 16z"/>',
    smartphone:
      '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
    laptop:
      '<rect x="4" y="5" width="16" height="11" rx="2"/><path d="M2 19h20"/>',
    car: '<path d="M5 11l1.7-4.2A2 2 0 018.5 5.5h7a2 2 0 011.8 1.3L19 11"/><path d="M3 12.5a2 2 0 012-2h14a2 2 0 012 2V16a1 1 0 01-1 1h-2"/><path d="M6 17H4a1 1 0 01-1-1v-3.5"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/><path d="M9.5 17h5"/>',
    bike: '<circle cx="5.5" cy="17" r="3.5"/><circle cx="18.5" cy="17" r="3.5"/><path d="M5.5 17l4-8h4l2.5 5.5"/><path d="M9 9h5"/><path d="M14 9.5L16.5 17"/><path d="M15 5h2.5"/>',
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M9.5 20v-6h5v6"/>',
    education:
      '<path d="M2 9.5L12 5l10 4.5-10 4.5L2 9.5z"/><path d="M6 11.5V16c2 1.5 4 2.2 6 2.2s4-.7 6-2.2v-4.5"/><path d="M22 9.5V16"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
    moon: '<path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/>',
    "arrow-right": '<path d="M5 12h14M13 6l6 6-6 6"/>',
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    trash:
      '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
    download:
      '<path d="M12 3v12M7.5 10.5L12 15l4.5-4.5M4 20h16"/>',
    "chevron-down": '<path d="M6 9l6 6 6-6"/>',
    globe:
      '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',
    rotate:
      '<path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    table:
      '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    wallet:
      '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2"/>',
  });

  function fillIcon(el, name) {
    const path = ICON_PATHS[name] || ICON_PATHS.info;
    el.dataset.icon = name;
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">${path}</svg>`;
  }

  function hydrateIcons(root = document) {
    root.querySelectorAll("[data-icon]").forEach((el) => {
      fillIcon(el, el.dataset.icon);
    });
  }

  function createIcon(name, extraClass = "") {
    const span = document.createElement("span");
    span.className = `icon${extraClass ? ` ${extraClass}` : ""}`;
    fillIcon(span, name);
    return span;
  }

  /* ------------------------------------------------------------------------
     Small utilities
     ------------------------------------------------------------------------ */

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const prefersReducedMotion = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const inrFormatter = (decimals = 0) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });

  const numberFormatter = (decimals = 0) =>
    new Intl.NumberFormat("en-IN", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });

  function formatINR(value, decimals = 0) {
    return inrFormatter(decimals).format(Number.isFinite(value) ? value : 0);
  }

  function formatNumber(value, decimals = 0) {
    return numberFormatter(decimals).format(Number.isFinite(value) ? value : 0);
  }

  function formatRate(rate) {
    return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(rate);
  }

  function formatForeign(value, currency) {
    const digits = currency === "JPY" ? 0 : 2;
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(value);
  }

  function formatApiDate(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return "";
    const date = new Date(`${isoDate}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  }

  function timeAgo(isoDate) {
    const timestamp = new Date(isoDate).getTime();
    if (!Number.isFinite(timestamp)) return "Saved recently";
    const diff = Math.max(0, Date.now() - timestamp);
    if (diff < 45000) return "Saved just now";
    const minutes = Math.round(diff / 60000);
    if (minutes < 60) return `Saved ${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `Saved ${hours} hr${hours === 1 ? "" : "s"} ago`;
    const days = Math.round(hours / 24);
    if (days < 7) return `Saved ${days} day${days === 1 ? "" : "s"} ago`;
    return `Saved on ${new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(timestamp))}`;
  }

  /** Parse numeric text. Commas are accepted ("25,000"); exponents are not. */
  function parseNumericInput(rawValue) {
    const cleaned = String(rawValue ?? "").replace(/,/g, "").trim();
    if (cleaned === "") return { empty: true, value: Number.NaN };
    if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
      return { empty: false, value: Number.NaN };
    }
    return { empty: false, value: Number(cleaned) };
  }

  /* ------------------------------------------------------------------------
     Storage helpers
     ------------------------------------------------------------------------ */

  let storageOK = (() => {
    try {
      const probe = "__emi_studio_probe__";
      window.localStorage.setItem(probe, "1");
      window.localStorage.removeItem(probe);
      return true;
    } catch {
      return false;
    }
  })();

  function readJSON(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function readText(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function writeJSON(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function writeText(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  /* ------------------------------------------------------------------------
     DOM references + state
     ------------------------------------------------------------------------ */

  const els = {
    themeToggle: $("#themeToggle"),
    themeIcon: $("#themeIcon"),
    fxPill: $("#fxPill"),
    fxPillText: $("#fxPillText"),
    form: $("#emiForm"),
    product: $("#product"),
    amount: $("#amount"),
    rate: $("#rate"),
    months: $("#months"),
    borrower: $("#borrower"),
    tenureChips: $("#tenureChips"),
    resetBtn: $("#resetBtn"),
    calculator: $("#calculator"),
    resultProductPill: $("#resultProductPill"),
    emiHero: $(".emi-hero"),
    emiValue: $("#emiValue"),
    emiCaption: $("#emiCaption"),
    donut: $("#donut"),
    donutPrincipalShare: $("#donutPrincipalShare"),
    principalValue: $("#principalValue"),
    interestValue: $("#interestValue"),
    totalInterestValue: $("#totalInterestValue"),
    totalPayableValue: $("#totalPayableValue"),
    fxResultDate: $("#fxResultDate"),
    fxConversions: $("#fxConversions"),
    scheduleToggle: $("#scheduleToggle"),
    scheduleToggleText: $("#scheduleToggleText"),
    downloadCsv: $("#downloadCsv"),
    resultAnnouncement: $("#resultAnnouncement"),
    schedule: $("#schedule"),
    scheduleSummary: $("#scheduleSummary"),
    viewYearly: $("#viewYearly"),
    viewMonthly: $("#viewMonthly"),
    scheduleClose: $("#scheduleClose"),
    scheduleScroll: $("#scheduleScroll"),
    scheduleHead: $("#scheduleHead"),
    scheduleBody: $("#scheduleBody"),
    catalogueGrid: $("#catalogueGrid"),
    clearHistoryBtn: $("#clearHistoryBtn"),
    clearHistoryLabel: $("#clearHistoryLabel"),
    historyStats: $("#historyStats"),
    statCount: $("#statCount"),
    statPrincipal: $("#statPrincipal"),
    statLowest: $("#statLowest"),
    planList: $("#planList"),
    historyEmpty: $("#historyEmpty"),
    emptyCta: $("#emptyCta"),
    toastRegion: $("#toastRegion"),
  };

  const state = {
    theme: "light",
    storageWarned: false,
    history: [],
    plan: null,
    scheduleView: "yearly",
    rates: null,
    ratesStatus: "loading",
  };

  let previewTimer = null;
  let clearArmed = false;
  let clearTimer = null;

  /* ------------------------------------------------------------------------
     Theme
     ------------------------------------------------------------------------ */

  function applyTheme(theme, persist = true) {
    state.theme = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = state.theme;

    fillIcon(els.themeIcon, state.theme === "dark" ? "sun" : "moon");
    const label =
      state.theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
    els.themeToggle.setAttribute("aria-label", label);
    els.themeToggle.title = label;

    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = state.theme === "dark" ? "#0b1814" : "#f3efe4";

    if (persist && !writeText(STORAGE_KEYS.theme, state.theme)) {
      handleStorageFailure();
    }
  }

  function initTheme() {
    const stored = readText(STORAGE_KEYS.theme);
    applyTheme(stored === "dark" ? "dark" : "light", false);
  }

  /* ------------------------------------------------------------------------
     Toasts
     ------------------------------------------------------------------------ */

  function showToast(message, tone = "success") {
    const toast = document.createElement("div");
    toast.className = `toast${tone === "warn" ? " toast--warn" : ""}`;
    toast.setAttribute("role", "status");
    toast.append(createIcon(tone === "warn" ? "info" : "check"));

    const text = document.createElement("span");
    text.textContent = message;
    toast.appendChild(text);

    els.toastRegion.appendChild(toast);
    while (els.toastRegion.children.length > 3) {
      els.toastRegion.firstElementChild.remove();
    }

    window.setTimeout(() => {
      toast.classList.add("is-leaving");
      toast.addEventListener("animationend", () => toast.remove(), { once: true });
      window.setTimeout(() => toast.remove(), 450);
    }, 3200);
  }

  /* ------------------------------------------------------------------------
     Field validation
     ------------------------------------------------------------------------ */

  function getFieldElements(name) {
    const control = els[name];
    const errorEl = $(`#${name}Error`);
    const fieldEl = control.closest(".field");
    return { control, errorEl, fieldEl };
  }

  function validateAmount(rawValue) {
    const { empty, value } = parseNumericInput(rawValue);
    if (empty) return "Enter the loan amount.";
    if (!Number.isFinite(value)) return "Enter a valid amount, like 25000.";
    if (!Number.isInteger(value)) return "Use whole rupees for the loan amount.";
    if (value < LIMITS.amount.min) {
      return `Amount must be at least ${formatINR(LIMITS.amount.min)}.`;
    }
    if (value > LIMITS.amount.max) {
      return `Amount can't exceed ${formatINR(LIMITS.amount.max)}.`;
    }
    return "";
  }

  function validateRate(rawValue) {
    const { empty, value } = parseNumericInput(rawValue);
    if (empty) return "Enter the interest rate.";
    if (!Number.isFinite(value)) return "Enter a valid rate, like 10.5.";
    if (!/^\d+(\.\d{1,2})?$/.test(String(rawValue).replace(/,/g, "").trim())) {
      return "Use up to 2 decimal places for the rate.";
    }
    if (value < LIMITS.rate.min) {
      return `Rate must be at least ${LIMITS.rate.min}% p.a.`;
    }
    if (value > LIMITS.rate.max) {
      return `Rate can't exceed ${LIMITS.rate.max}% p.a.`;
    }
    return "";
  }

  function validateMonths(rawValue) {
    const { empty, value } = parseNumericInput(rawValue);
    if (empty) return "Enter the tenure in months.";
    if (!Number.isFinite(value)) return "Enter a valid tenure, like 24.";
    if (!Number.isInteger(value)) return "Tenure must be a whole number of months.";
    if (value < LIMITS.months.min) {
      return `Tenure must be at least ${LIMITS.months.min} months.`;
    }
    if (value > LIMITS.months.max) {
      return `Tenure can't exceed ${LIMITS.months.max} months (30 years).`;
    }
    return "";
  }

  function validateBorrower(rawValue) {
    const value = String(rawValue ?? "").trim();
    if (value === "") return "Enter the borrower's name.";
    if (value.length < LIMITS.borrower.min) {
      return `Name must be at least ${LIMITS.borrower.min} characters.`;
    }
    if (value.length > LIMITS.borrower.max) {
      return `Name can't be longer than ${LIMITS.borrower.max} characters.`;
    }
    if (!/^[\p{L}\p{M}]/u.test(value)) return "Name must start with a letter.";
    if (!/^[\p{L}\p{M}\p{N}\s.'_-]+$/u.test(value)) {
      return "Use letters, spaces, digits and . ' - _ only.";
    }
    return "";
  }

  function isValidProductChoice(productId) {
    return productId === "custom" || PRODUCTS.some((product) => product.id === productId);
  }

  function validateField(name, rawValues) {
    if (name === "product") {
      return isValidProductChoice(rawValues.productId)
        ? ""
        : "Choose a product or custom amount.";
    }
    if (name === "amount") return validateAmount(rawValues.amountRaw);
    if (name === "rate") return validateRate(rawValues.rateRaw);
    if (name === "months") return validateMonths(rawValues.monthsRaw);
    if (name === "borrower") return validateBorrower(rawValues.borrower);
    return "";
  }

  function setFieldError(name, message) {
    const { control, errorEl, fieldEl } = getFieldElements(name);
    if (!control || !errorEl || !fieldEl) return;

    errorEl.textContent = message;
    fieldEl.classList.toggle("has-error", Boolean(message));

    if (message) {
      control.setAttribute("aria-invalid", "true");
    } else {
      control.removeAttribute("aria-invalid");
    }
  }

  function clearFieldError(name) {
    setFieldError(name, "");
  }

  function clearAllErrors() {
    ["product", "amount", "rate", "months", "borrower"].forEach(clearFieldError);
  }

  function readRawForm() {
    return {
      productId: els.product.value,
      amountRaw: els.amount.value,
      rateRaw: els.rate.value,
      monthsRaw: els.months.value,
      borrower: els.borrower.value,
    };
  }

  function validateForm({ showErrors = true } = {}) {
    const raw = readRawForm();
    const errors = {
      product: validateField("product", raw),
      amount: validateField("amount", raw),
      rate: validateField("rate", raw),
      months: validateField("months", raw),
      borrower: validateField("borrower", raw),
    };

    if (showErrors) {
      Object.entries(errors).forEach(([name, message]) => setFieldError(name, message));
    }

    if (Object.values(errors).some(Boolean)) {
      return { valid: false, errors, values: null };
    }

    return {
      valid: true,
      errors,
      values: {
        productId: raw.productId,
        amount: parseNumericInput(raw.amountRaw).value,
        annualRate: parseNumericInput(raw.rateRaw).value,
        months: parseNumericInput(raw.monthsRaw).value,
        borrower: raw.borrower.trim(),
      },
    };
  }

  function focusFirstInvalid(errors) {
    const order = ["product", "amount", "rate", "months", "borrower"];
    const firstName = order.find((name) => errors[name]);
    if (!firstName) return;

    const { control, fieldEl } = getFieldElements(firstName);
    control.focus({ preventScroll: false });

    if (!prefersReducedMotion()) {
      fieldEl.classList.remove("shake");
      void fieldEl.offsetWidth;
      fieldEl.classList.add("shake");
      fieldEl.addEventListener("animationend", () => fieldEl.classList.remove("shake"), {
        once: true,
      });
    }
  }

  /* ------------------------------------------------------------------------
     Products, catalogue + product select
     ------------------------------------------------------------------------ */

  function getSelectedProduct() {
    return PRODUCTS.find((product) => product.id === els.product.value) || null;
  }

  function isProductSelected(productId) {
    return els.product.value === productId;
  }

  function populateProductSelect() {
    const fragment = document.createDocumentFragment();

    PRODUCTS.forEach((product) => {
      const option = document.createElement("option");
      option.value = product.id;
      option.textContent = `${product.name} — ${formatINR(product.price)}`;
      fragment.appendChild(option);
    });

    const custom = document.createElement("option");
    custom.value = "custom";
    custom.textContent = "Custom loan amount";
    fragment.appendChild(custom);

    els.product.replaceChildren(fragment);
  }

  function createProductCard(product) {
    const selected = isProductSelected(product.id);

    const button = document.createElement("button");
    button.type = "button";
    button.dataset.productId = product.id;
    button.className = [
      "product-card",
      product.featured ? "product-card--featured" : "",
      selected ? "is-selected" : "",
    ]
      .filter(Boolean)
      .join(" ");
    button.setAttribute("aria-pressed", String(selected));
    button.setAttribute(
      "aria-label",
      `${product.name}, ${formatINR(product.price)}. ${
        selected ? "Selected" : "Use this pick in the EMI calculator"
      }.`
    );

    const top = document.createElement("span");
    top.className = "product-top";
    top.append(createIcon(product.icon, "product-icon"));

    if (product.featured) {
      const tag = document.createElement("span");
      tag.className = "product-cat";
      tag.textContent = "Personalised pick";
      top.append(tag);
    }

    const name = document.createElement("span");
    name.className = "product-name";
    name.textContent = product.name;

    const foot = document.createElement("span");
    foot.className = "product-foot";
    foot.append(
      Object.assign(document.createElement("span"), {
        className: "product-price",
        textContent: formatINR(product.price),
      }),
      createProductCta(selected)
    );

    button.append(top, name, foot);
    return button;
  }

  function createProductCta(selected) {
    const cta = document.createElement("span");
    cta.className = "product-cta";
    cta.append(
      document.createTextNode(selected ? "Selected" : "Calculate EMI"),
      createIcon(selected ? "check" : "arrow-right")
    );
    return cta;
  }

  /** map(): every product becomes a clickable pick card, first one included. */
  function renderProductGrid() {
    const fragment = document.createDocumentFragment();
    PRODUCTS.map(createProductCard).forEach((card) => fragment.appendChild(card));
    els.catalogueGrid.replaceChildren(fragment);
  }

  /** Keep card selected states in sync without destroying keyboard focus. */
  function syncCatalogueSelection() {
    $$(".product-card", els.catalogueGrid).forEach((card) => {
      const product = PRODUCTS.find((item) => item.id === card.dataset.productId);
      if (!product) return;

      const selected = isProductSelected(product.id);
      card.classList.toggle("is-selected", selected);
      card.setAttribute("aria-pressed", String(selected));
      card.setAttribute(
        "aria-label",
        `${product.name}, ${formatINR(product.price)}. ${
          selected ? "Selected" : "Use this pick in the EMI calculator"
        }.`
      );

      const cta = $(".product-cta", card);
      if (cta) cta.replaceWith(createProductCta(selected));
    });
  }

  function handleCatalogueClick(event) {
    const card = event.target.closest(".product-card");
    if (!card) return;

    const product = PRODUCTS.find((item) => item.id === card.dataset.productId);
    if (!product) return;

    els.product.value = product.id;
    els.amount.value = String(product.price);
    clearFieldError("product");
    clearFieldError("amount");
    syncCatalogueSelection();
    saveDraft();
    commitCalculation({ source: "product" });
  }

  /* ------------------------------------------------------------------------
     Draft persistence (remembers the last session)
     ------------------------------------------------------------------------ */

  function getDefaultDraft() {
    return {
      productId: PRODUCTS[0].id,
      amount: String(PRODUCTS[0].price),
      rate: "10.5",
      months: "24",
      borrower: PERSONALISED_NAME,
    };
  }

  function applyDraft(draft) {
    els.product.value = draft.productId;
    els.amount.value = draft.amount;
    els.rate.value = draft.rate;
    els.months.value = draft.months;
    els.borrower.value = draft.borrower;
    updateTenureChips();
  }

  function restoreDraft() {
    const defaults = getDefaultDraft();
    const stored = readJSON(STORAGE_KEYS.draft, null);
    const draft = { ...defaults };

    if (stored && typeof stored === "object") {
      if (
        isValidProductChoice(String(stored.productId)) &&
        validateAmount(String(stored.amount ?? "")) === ""
      ) {
        draft.productId = String(stored.productId);
        draft.amount = String(stored.amount);
      }
      if (validateRate(String(stored.rate ?? "")) === "") {
        draft.rate = String(stored.rate);
      }
      if (validateMonths(String(stored.months ?? "")) === "") {
        draft.months = String(stored.months);
      }
      if (validateBorrower(String(stored.borrower ?? "")) === "") {
        draft.borrower = String(stored.borrower);
      }

      // A product only remains selected while the amount still matches its price.
      const product = PRODUCTS.find((item) => item.id === draft.productId);
      if (product && parseNumericInput(draft.amount).value !== product.price) {
        draft.productId = "custom";
      }
    }

    applyDraft(draft);
  }

  function saveDraft() {
    if (!storageOK) return;
    const raw = readRawForm();
    const draft = {
      productId: raw.productId,
      amount: raw.amountRaw,
      rate: raw.rateRaw,
      months: raw.monthsRaw,
      borrower: raw.borrower,
      updatedAt: new Date().toISOString(),
    };
    if (!writeJSON(STORAGE_KEYS.draft, draft)) handleStorageFailure();
  }

  function handleStorageFailure() {
    if (!storageOK && state.storageWarned) return;
    storageOK = false;

    if (!state.storageWarned) {
      state.storageWarned = true;
      showToast(
        "This browser blocked local storage — your session won't be remembered.",
        "warn"
      );
    }
  }

  /* ------------------------------------------------------------------------
     Build, render and commit a plan
     ------------------------------------------------------------------------ */

  function buildPlan(values) {
    const product = PRODUCTS.find((item) => item.id === values.productId) || null;
    const monthlySchedule = buildMonthlySchedule(
      values.amount,
      values.annualRate,
      values.months
    );
    const totals = summariseSchedule(monthlySchedule);
    const yearlySchedule = summariseByYear(monthlySchedule);
    const { emi } = calculateEMI(values.amount, values.annualRate, values.months);

    return {
      productId: product ? product.id : "custom",
      productName: product ? product.name : "Custom loan",
      productCategory: product ? product.category : "Custom",
      productIcon: product ? product.icon : "wallet",
      amount: values.amount,
      annualRate: values.annualRate,
      months: values.months,
      borrower: values.borrower,
      emi,
      totalInterest: totals.interest,
      totalPayable: totals.payments,
      monthlySchedule,
      yearlySchedule,
    };
  }

  function applyPlan(plan, { animate = false, announce = true } = {}) {
    state.plan = plan;

    els.resultProductPill.textContent = plan.productName;
    els.resultProductPill.title = plan.productName;
    els.emiValue.textContent = formatNumber(plan.emi, 2);
    els.emiCaption.textContent = `${plan.months} monthly instalment${
      plan.months === 1 ? "" : "s"
    } at ${formatRate(plan.annualRate)}% p.a.`;

    const principalShare =
      plan.totalPayable > 0 ? (plan.amount / plan.totalPayable) * 100 : 100;
    const clampedShare = Math.min(100, Math.max(0, principalShare));
    const shareLabel =
      clampedShare >= 99.5 && clampedShare < 100
        ? `${clampedShare.toFixed(1)}%`
        : `${Math.round(clampedShare)}%`;

    els.donut.style.setProperty("--principal-share", `${clampedShare.toFixed(2)}%`);
    els.donutPrincipalShare.textContent = shareLabel;
    els.donut.setAttribute(
      "aria-label",
      `Principal ${shareLabel}, interest ${(100 - clampedShare).toFixed(1)}%`
    );

    els.principalValue.textContent = formatINR(plan.amount);
    els.interestValue.textContent = formatINR(plan.totalInterest);
    els.totalInterestValue.textContent = formatINR(plan.totalInterest);
    els.totalPayableValue.textContent = formatINR(plan.totalPayable);

    if (animate && !prefersReducedMotion()) {
      els.emiHero.classList.remove("is-updated");
      void els.emiHero.offsetWidth;
      els.emiHero.classList.add("is-updated");
    }

    renderFxConversions();
    renderSchedule();

    if (announce) {
      els.resultAnnouncement.textContent = `EMI ${formatINR(
        plan.emi,
        2
      )} per month for ${plan.productName}. Total interest ${formatINR(
        plan.totalInterest
      )}, total payable ${formatINR(plan.totalPayable)}.`;
    }
  }

  function planPreview() {
    window.clearTimeout(previewTimer);
    previewTimer = window.setTimeout(() => {
      const result = validateForm({ showErrors: false });
      if (!result.valid) return;
      applyPlan(buildPlan(result.values), { animate: true, announce: false });
    }, 320);
  }

  function commitCalculation({ source = "form" } = {}) {
    window.clearTimeout(previewTimer);

    const result = validateForm({ showErrors: true });
    if (!result.valid) {
      focusFirstInvalid(result.errors);
      const count = Object.values(result.errors).filter(Boolean).length;
      showToast(
        `Please fix ${count} highlighted field${count === 1 ? "" : "s"} first.`,
        "warn"
      );
      return false;
    }

    const plan = buildPlan(result.values);
    applyPlan(plan, { animate: true, announce: true });
    addToHistory(plan);
    saveDraft();

    if (source === "form") {
      showToast("EMI calculated and saved to your plans.", "success");
    } else if (source === "product") {
      showToast(`${plan.productName} selected — EMI updated and saved.`, "success");
    } else if (source === "chip") {
      showToast(`Tenure set to ${plan.months} months — EMI updated and saved.`, "success");
    }

    return true;
  }

  /* ------------------------------------------------------------------------
     Amortisation schedule (monthly + yearly)
     ------------------------------------------------------------------------ */

  function appendScheduleCell(row, tag, text) {
    const cell = document.createElement(tag);
    cell.textContent = text;
    row.appendChild(cell);
    return cell;
  }

  function renderSchedule() {
    const plan = state.plan;
    const isYearly = state.scheduleView === "yearly";

    els.viewYearly.classList.toggle("is-active", isYearly);
    els.viewMonthly.classList.toggle("is-active", !isYearly);
    els.viewYearly.setAttribute("aria-pressed", String(isYearly));
    els.viewMonthly.setAttribute("aria-pressed", String(!isYearly));

    if (!plan) return;

    els.scheduleSummary.textContent = `${plan.productName} · ${
      plan.months
    } instalments · Total interest ${formatINR(
      plan.totalInterest,
      2
    )} · Total payable ${formatINR(plan.totalPayable, 2)}.`;

    const columns = isYearly
      ? [
          "Year",
          "Opening balance",
          "Principal paid",
          "Interest paid",
          "Total paid",
          "Closing balance",
        ]
      : ["Month", "EMI", "Principal", "Interest", "Closing balance"];

    const headRow = document.createElement("tr");
    columns.forEach((label) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = label;
      headRow.appendChild(th);
    });
    els.scheduleHead.replaceChildren(headRow);

    const fragment = document.createDocumentFragment();

    if (isYearly) {
      plan.yearlySchedule.forEach((row) => {
        const tr = document.createElement("tr");
        const firstCell = document.createElement("td");
        firstCell.append(document.createTextNode(`Year ${row.year}`));

        const muted = document.createElement("span");
        muted.className = "cell-muted";
        muted.textContent = `· ${row.months} EMI${row.months === 1 ? "" : "s"}`;
        firstCell.appendChild(muted);
        tr.appendChild(firstCell);

        [row.opening, row.principal, row.interest, row.emi, row.closing].forEach(
          (value) => appendScheduleCell(tr, "td", formatINR(value, 2))
        );
        fragment.appendChild(tr);
      });
    } else {
      plan.monthlySchedule.forEach((row) => {
        const tr = document.createElement("tr");
        appendScheduleCell(tr, "td", `Month ${row.month}`);
        [row.emi, row.principal, row.interest, row.closing].forEach((value) =>
          appendScheduleCell(tr, "td", formatINR(value, 2))
        );
        fragment.appendChild(tr);
      });
    }

    els.scheduleBody.replaceChildren(fragment);
    els.scheduleScroll.scrollTop = 0;
  }

  function setScheduleView(view) {
    const next = view === "monthly" ? "monthly" : "yearly";
    if (state.scheduleView === next) return;
    state.scheduleView = next;
    renderSchedule();
  }

  function setScheduleOpen(open, { scroll = true } = {}) {
    els.schedule.hidden = !open;
    els.scheduleToggle.setAttribute("aria-expanded", String(open));
    els.scheduleToggleText.textContent = open ? "Hide schedule" : "View schedule";

    if (open) {
      renderSchedule();
      if (scroll) {
        els.schedule.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "start",
        });
      }
    }
  }

  function downloadScheduleCsv() {
    const plan = state.plan;
    if (!plan) {
      showToast("Calculate an EMI first to export a schedule.", "warn");
      return;
    }

    const csv = scheduleToCSV(plan.monthlySchedule);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const slug =
      plan.productName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "loan";

    const link = document.createElement("a");
    link.href = url;
    link.download = `${slug}-emi-schedule.csv`;
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Repayment schedule exported as CSV.", "success");
  }

  /* ------------------------------------------------------------------------
     Saved plans (localStorage + arrays)
     ------------------------------------------------------------------------ */

  function makeId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `plan-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function planSignature(plan) {
    return [
      plan.productId,
      Number(plan.amount),
      Number(plan.annualRate),
      Number(plan.months),
      String(plan.borrower).toLowerCase(),
    ].join("|");
  }

  function sanitiseHistory(raw) {
    if (!Array.isArray(raw)) return [];

    return raw
      .filter(
        (item) =>
          item &&
          typeof item === "object" &&
          typeof item.productName === "string" &&
          Number.isFinite(item.amount) &&
          item.amount > 0 &&
          Number.isFinite(item.annualRate) &&
          Number.isFinite(item.months) &&
          Number.isFinite(item.emi)
      )
      .slice(0, LIMITS.history)
      .map((item) => ({
        id: typeof item.id === "string" && item.id ? item.id : makeId(),
        createdAt: Number.isFinite(Date.parse(item.createdAt))
          ? item.createdAt
          : new Date().toISOString(),
        productId: typeof item.productId === "string" ? item.productId : "custom",
        productName: item.productName.slice(0, 80),
        productCategory:
          typeof item.productCategory === "string" ? item.productCategory : "Custom",
        productIcon:
          typeof item.productIcon === "string" && ICON_PATHS[item.productIcon]
            ? item.productIcon
            : "wallet",
        amount: item.amount,
        annualRate: item.annualRate,
        months: Math.round(item.months),
        borrower:
          typeof item.borrower === "string" && item.borrower
            ? item.borrower.slice(0, 40)
            : "Borrower",
        emi: item.emi,
        totalInterest: Number.isFinite(item.totalInterest) ? item.totalInterest : 0,
        totalPayable: Number.isFinite(item.totalPayable)
          ? item.totalPayable
          : item.emi * item.months,
      }));
  }

  function persistHistory() {
    if (!storageOK) return;
    if (!writeJSON(STORAGE_KEYS.history, state.history)) handleStorageFailure();
  }

  function addToHistory(plan) {
    const record = {
      id: makeId(),
      createdAt: new Date().toISOString(),
      productId: plan.productId,
      productName: plan.productName,
      productCategory: plan.productCategory,
      productIcon: plan.productIcon,
      amount: plan.amount,
      annualRate: plan.annualRate,
      months: plan.months,
      borrower: plan.borrower,
      emi: plan.emi,
      totalInterest: plan.totalInterest,
      totalPayable: plan.totalPayable,
    };

    const signature = planSignature(record);
    state.history = [
      record,
      ...state.history.filter((item) => planSignature(item) !== signature),
    ].slice(0, LIMITS.history);

    persistHistory();
    renderHistory();
  }

  function createPlanItem(plan) {
    const item = document.createElement("li");
    item.className = "plan-item";
    item.dataset.planId = plan.id;

    const badge = createIcon(plan.productIcon, "plan-badge");

    const main = document.createElement("div");
    main.className = "plan-main";

    const nameRow = document.createElement("div");
    nameRow.className = "plan-name-row";

    const name = document.createElement("h3");
    name.className = "plan-name";
    name.textContent = plan.productName;

    const tag = document.createElement("span");
    tag.className = "plan-tag";
    tag.textContent = plan.productCategory;

    nameRow.append(name, tag);

    const meta = document.createElement("p");
    meta.className = "plan-meta";
    meta.textContent = `${formatINR(plan.amount)} · ${formatRate(
      plan.annualRate
    )}% p.a. · ${plan.months} months · ${plan.borrower}`;

    const date = document.createElement("p");
    date.className = "plan-date";
    date.textContent = `${timeAgo(plan.createdAt)} · Interest ${formatINR(
      plan.totalInterest
    )}`;

    main.append(nameRow, meta, date);

    const side = document.createElement("div");
    side.className = "plan-side";

    const emi = document.createElement("div");
    emi.className = "plan-emi";
    const emiLabel = document.createElement("span");
    emiLabel.textContent = "EMI";
    const emiValue = document.createElement("strong");
    emiValue.textContent = formatINR(plan.emi, 2);
    emi.append(emiLabel, emiValue);

    const actions = document.createElement("div");
    actions.className = "plan-actions";

    const loadButton = document.createElement("button");
    loadButton.type = "button";
    loadButton.className = "mini-btn";
    loadButton.dataset.action = "load";
    loadButton.textContent = "Load";
    loadButton.setAttribute("aria-label", `Load saved plan for ${plan.productName}`);

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "icon-btn icon-btn--small";
    deleteButton.dataset.action = "delete";
    deleteButton.setAttribute("aria-label", `Delete saved plan for ${plan.productName}`);
    deleteButton.title = "Delete plan";
    deleteButton.appendChild(createIcon("trash"));

    actions.append(loadButton, deleteButton);
    side.append(emi, actions);
    item.append(badge, main, side);

    return item;
  }

  /** reduce() powers the saved-plan summary strip. */
  function renderHistory() {
    const hasPlans = state.history.length > 0;

    els.planList.hidden = !hasPlans;
    els.historyEmpty.hidden = hasPlans;
    els.historyStats.hidden = !hasPlans;
    els.clearHistoryBtn.hidden = !hasPlans;

    if (!hasPlans) {
      els.planList.replaceChildren();
      resetClearButton();
      return;
    }

    const fragment = document.createDocumentFragment();
    state.history.forEach((plan) => fragment.appendChild(createPlanItem(plan)));
    els.planList.replaceChildren(fragment);

    const summary = state.history.reduce(
      (totals, plan) => {
        totals.count += 1;
        totals.principal += plan.amount;
        totals.lowestEmi =
          totals.lowestEmi === null ? plan.emi : Math.min(totals.lowestEmi, plan.emi);
        return totals;
      },
      { count: 0, principal: 0, lowestEmi: null }
    );

    els.statCount.textContent = String(summary.count);
    els.statPrincipal.textContent = formatINR(summary.principal);
    els.statLowest.textContent = formatINR(summary.lowestEmi ?? 0, 2);

    if (!hasPlans) resetClearButton();
  }

  function loadPlanIntoForm(plan) {
    const product = PRODUCTS.find(
      (item) => item.id === plan.productId && item.price === plan.amount
    );

    els.product.value = product ? product.id : "custom";
    els.amount.value = String(plan.amount);
    els.rate.value = String(plan.annualRate);
    els.months.value = String(plan.months);
    els.borrower.value = plan.borrower;

    clearAllErrors();
    updateTenureChips();
    syncCatalogueSelection();
    saveDraft();

    const record = state.history.find((item) => item.id === plan.id);
    const result = validateForm({ showErrors: false });
    if (result.valid) {
      applyPlan(buildPlan(result.values), { animate: true, announce: true });
    }

    els.calculator.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "start",
    });
    showToast(`Loaded “${record ? record.productName : plan.productName}” into the calculator.`, "success");
  }

  function deletePlan(id) {
    const plan = state.history.find((item) => item.id === id);
    if (!plan) return;

    state.history = state.history.filter((item) => item.id !== id);
    persistHistory();
    renderHistory();
    showToast(`Removed ${plan.productName} from saved plans.`, "success");
  }

  function resetClearButton() {
    clearArmed = false;
    window.clearTimeout(clearTimer);
    if (els.clearHistoryBtn) els.clearHistoryBtn.classList.remove("is-armed");
    if (els.clearHistoryLabel) els.clearHistoryLabel.textContent = "Clear all";
  }

  function handleClearHistory() {
    if (state.history.length === 0) return;

    if (!clearArmed) {
      clearArmed = true;
      els.clearHistoryBtn.classList.add("is-armed");
      els.clearHistoryLabel.textContent = "Tap again to confirm";
      clearTimer = window.setTimeout(resetClearButton, 3500);
      return;
    }

    const removedCount = state.history.length;
    state.history = [];
    resetClearButton();
    persistHistory();
    renderHistory();
    showToast(
      `Cleared ${removedCount} saved plan${removedCount === 1 ? "" : "s"}.`,
      "success"
    );
  }

  function handlePlanListClick(event) {
    const actionButton = event.target.closest("button[data-action]");
    if (!actionButton) return;

    const item = actionButton.closest(".plan-item");
    if (!item) return;

    const plan = state.history.find((entry) => entry.id === item.dataset.planId);
    if (!plan) return;

    if (actionButton.dataset.action === "load") loadPlanIntoForm(plan);
    if (actionButton.dataset.action === "delete") deletePlan(plan.id);
  }

  /* ------------------------------------------------------------------------
     Live FX rates via fetch() — Frankfurter (free, keyless public API)
     ------------------------------------------------------------------------ */

  let ratesRequestId = 0;

  function setFxPill(status, text) {
    els.fxPill.dataset.state = status;
    els.fxPillText.textContent = text;
  }

  function renderFxConversions() {
    const plan = state.plan;
    if (!plan) return;

    els.fxResultDate.textContent = "";

    if (state.ratesStatus === "loading") {
      const placeholder = document.createElement("span");
      placeholder.className = "fx-placeholder is-loading";
      placeholder.textContent = "Fetching live rates…";
      els.fxConversions.replaceChildren(placeholder);
      return;
    }

    if (state.ratesStatus === "error" || !state.rates) {
      const placeholder = document.createElement("span");
      placeholder.className = "fx-placeholder";
      placeholder.textContent = "Live FX unavailable.";

      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "fx-retry";
      retry.dataset.action = "retry-rates";
      retry.textContent = "Retry";

      els.fxConversions.replaceChildren(placeholder, retry);
      return;
    }

    els.fxResultDate.textContent = state.rates.date
      ? `ECB · ${formatApiDate(state.rates.date)}`
      : "ECB reference";

    const fragment = document.createDocumentFragment();
    FX_CURRENCIES.forEach((code) => {
      const chip = document.createElement("span");
      chip.className = "fx-chip";

      const codeLabel = document.createElement("span");
      codeLabel.textContent = code;

      chip.append(
        codeLabel,
        document.createTextNode(
          formatForeign(plan.emi * state.rates.rates[code], code)
        )
      );
      fragment.appendChild(chip);
    });

    els.fxConversions.replaceChildren(fragment);
  }

  async function loadRates() {
    const requestId = ++ratesRequestId;
    state.ratesStatus = "loading";
    setFxPill("loading", "Fetching FX…");
    renderFxConversions();

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 9000);

    try {
      const response = await fetch(FX_API_URL, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
        cache: "no-store",
      });

      if (!response.ok) throw new Error(`FX API responded with ${response.status}`);

      const data = await response.json();
      if (requestId !== ratesRequestId) return;
      if (!data || data.base !== "INR" || !data.rates || typeof data.rates !== "object") {
        throw new Error("Unexpected FX response");
      }

      const rates = {};
      FX_CURRENCIES.forEach((code) => {
        const value = Number(data.rates[code]);
        if (!Number.isFinite(value) || value <= 0) {
          throw new Error(`Missing ${code} rate`);
        }
        rates[code] = value;
      });

      state.rates = {
        base: data.base,
        date: typeof data.date === "string" ? data.date : "",
        rates,
      };
      state.ratesStatus = "success";
      setFxPill("success", "Live FX");
    } catch {
      if (requestId !== ratesRequestId) return;
      state.rates = null;
      state.ratesStatus = "error";
      setFxPill("error", "FX offline");
    } finally {
      window.clearTimeout(timeoutId);
      if (requestId === ratesRequestId) renderFxConversions();
    }
  }

  /* ------------------------------------------------------------------------
     Form interactions
     ------------------------------------------------------------------------ */

  function updateTenureChips() {
    const { value } = parseNumericInput(els.months.value);
    $$(".chip", els.tenureChips).forEach((chip) => {
      const active =
        Number.isInteger(value) && Number(chip.dataset.months) === value;
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-pressed", String(active));
    });
  }

  function handleProductChange() {
    clearFieldError("product");
    const product = getSelectedProduct();

    if (product) {
      els.amount.value = String(product.price);
      clearFieldError("amount");
    }

    syncCatalogueSelection();
    saveDraft();

    if (!product) {
      els.amount.focus();
      els.amount.select();
    }

    planPreview();
  }

  function handleFormInput(event) {
    const name = event.target.id;
    if (!["amount", "rate", "months", "borrower"].includes(name)) return;

    clearFieldError(name);

    if (name === "amount") {
      const product = getSelectedProduct();
      const { value } = parseNumericInput(els.amount.value);
      if (product && value !== product.price) {
        els.product.value = "custom";
        syncCatalogueSelection();
      }
    }

    if (name === "months") updateTenureChips();

    saveDraft();
    planPreview();
  }

  function handleFormBlur(event) {
    const fieldEl = event.target.closest(".field");
    if (!fieldEl || !els.form.contains(fieldEl)) return;

    const name = fieldEl.dataset.field;
    if (!name) return;
    setFieldError(name, validateField(name, readRawForm()));
  }

  function handleTenureChipClick(event) {
    const chip = event.target.closest(".chip[data-months]");
    if (!chip) return;

    els.months.value = chip.dataset.months;
    clearFieldError("months");
    updateTenureChips();
    saveDraft();
    commitCalculation({ source: "chip" });
  }

  function resetForm() {
    window.clearTimeout(previewTimer);
    applyDraft(getDefaultDraft());
    clearAllErrors();
    syncCatalogueSelection();
    saveDraft();
    setScheduleOpen(false, { scroll: false });

    const result = validateForm({ showErrors: false });
    if (result.valid) {
      applyPlan(buildPlan(result.values), { animate: true, announce: true });
    }

    showToast(`Reset to the personalised ${PERSONALISED_NAME} plan.`, "success");
  }

  /* ------------------------------------------------------------------------
     Event wiring + boot
     ------------------------------------------------------------------------ */

  function bindEvents() {
    els.form.addEventListener("submit", (event) => {
      event.preventDefault();
      commitCalculation({ source: "form" });
    });
    els.form.addEventListener("input", handleFormInput);
    els.form.addEventListener("focusout", handleFormBlur);
    els.product.addEventListener("change", handleProductChange);
    els.tenureChips.addEventListener("click", handleTenureChipClick);
    els.resetBtn.addEventListener("click", resetForm);

    els.themeToggle.addEventListener("click", () => {
      applyTheme(state.theme === "dark" ? "light" : "dark");
    });

    els.scheduleToggle.addEventListener("click", () => {
      setScheduleOpen(els.schedule.hidden);
    });
    els.scheduleClose.addEventListener("click", () => {
      setScheduleOpen(false, { scroll: false });
      els.scheduleToggle.focus();
    });
    els.viewYearly.addEventListener("click", () => setScheduleView("yearly"));
    els.viewMonthly.addEventListener("click", () => setScheduleView("monthly"));
    els.downloadCsv.addEventListener("click", downloadScheduleCsv);

    els.fxConversions.addEventListener("click", (event) => {
      const retry = event.target.closest('[data-action="retry-rates"]');
      if (retry) loadRates();
    });
    els.catalogueGrid.addEventListener("click", handleCatalogueClick);

    els.planList.addEventListener("click", handlePlanListClick);
    els.clearHistoryBtn.addEventListener("click", handleClearHistory);
    els.emptyCta.addEventListener("click", () => {
      els.calculator.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      });
      els.amount.focus({ preventScroll: true });
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !els.schedule.hidden) {
        setScheduleOpen(false, { scroll: false });
        els.scheduleToggle.focus();
      }
    });
  }

  function init() {
    hydrateIcons();
    initTheme();

    state.history = sanitiseHistory(readJSON(STORAGE_KEYS.history, []));

    populateProductSelect();
    restoreDraft();
    bindEvents();
    updateTenureChips();
    renderProductGrid();
    syncCatalogueSelection();
    renderHistory();

    const initial = validateForm({ showErrors: false });
    if (initial.valid) {
      applyPlan(buildPlan(initial.values), { animate: false, announce: false });
    }

    loadRates();
  }

  init();
})();
