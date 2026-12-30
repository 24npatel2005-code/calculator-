# EMI Studio

**PA2 — CO2, Unit II (JavaScript ES6+) · Roll No. 51 · Domain: EMI Calculator**

Created by **Nensi Kothari**.

EMI Studio is a simple, framework-free EMI calculator. Pick a product, adjust the loan details, and instantly see your monthly EMI, total interest, currency conversion, repayment schedule and saved plans.

- **Domain:** 51 mod 5 = 1 → EMI Calculator
- **First product:** `Nensi Kothari_51` at **₹815** (51 × 15 + 50)
- **Stack:** HTML5, CSS3, vanilla JavaScript (ES6+) — no frameworks or libraries

---

## Features

- **EMI calculator** — monthly EMI, total interest, total payable and a principal-vs-interest donut.
- **Personalised first pick** — `Nensi Kothari_51` at ₹815 is the first product in the list and the default plan.
- **Form validation** — clear inline error messages for amount, rate, tenure, borrower name and product.
- **Live currency conversion** — `fetch()` pulls real INR → USD, EUR, GBP and JPY rates from the free Frankfurter API. Loading, offline and retry states are handled.
- **Repayment schedule** — switch between yearly and monthly views, then export the monthly schedule as CSV.
- **Product quick picks** — seven products that prefill the loan amount when clicked.
- **Saved plans** — history is stored in `localStorage` with summary stats, load, delete and a two-tap "Clear all".
- **Remembers your session** — the form draft and light/dark theme are restored on your next visit.
- **Responsive** — works from 320 px mobile screens up to wide desktops.

---

## Demo

### 1. Calculator and live FX conversion (light theme)

![EMI Studio calculator showing the Nensi Kothari_51 plan at ₹815, EMI ₹37.80 and live currency conversions](screenshots/01-calculator-light.png)

### 2. Product quick picks

`Nensi Kothari_51` is always the first card, priced at ₹815.

![Product cards with Nensi Kothari_51 first at ₹815, followed by six other products](screenshots/02-catalogue.png)

### 3. Amortisation schedule

The final instalment is adjusted so the closing balance is exactly ₹0.00.

![Yearly amortisation schedule for a used hatchback loan of ₹3,25,000](screenshots/03-amortisation-schedule.png)

### 4. Saved plans (dark theme)

Plans are saved automatically whenever you calculate an EMI.

![Saved plans panel in dark theme with three plans, principal total and lowest EMI](screenshots/04-saved-plans-dark.png)

### 5. Form validation

Invalid fields are highlighted, explained inline, and the first invalid field receives focus.

![Validation errors shown below the amount, interest rate, tenure and borrower fields](screenshots/05-validation-errors.png)

### 6. Mobile view

<img src="screenshots/06-mobile-home.png" width="330" alt="EMI Studio on a 390 px mobile screen showing the title, loan form and Nensi Kothari_51 option" />

---

## Quick start

No installation or build step is needed.

### Option 1 — Open the file

Double-click **`index.html`** to open the app in any modern browser (Chrome, Edge, Firefox or Safari).

### Option 2 — Run the local server

Node.js 18 or newer is recommended for the local server and tests. There are no npm dependencies to install.

```bash
npm start
# or
node scripts/serve.mjs
```

Then open **http://127.0.0.1:4173**.

Use `PORT=5500 node scripts/serve.mjs` if you want a different port.

### Run the tests

```bash
npm test
# or
node --test
```

All **7 unit tests** in `tests/emi.test.js` should pass.

---

## How to use

1. Choose a product from the list, or keep the default **Nensi Kothari_51 — ₹815**.
2. Adjust the **loan amount**, **interest rate**, **tenure** (or use a 12m / 24m / 36m / 60m chip) and **borrower name**.
3. Click **Calculate EMI**. The result panel updates with the EMI, totals, interest share and currency conversions.
4. Click **View schedule** to see the yearly or monthly repayment table, or **Export CSV** to download it.
5. Saved plans stay under **Saved plans** on this device for quick comparisons later.

If live rates cannot be loaded, the header shows **FX offline** and a **Retry** button appears next to "Live FX unavailable." The rest of the calculator continues to work normally.

---

## PA2 requirements checklist

| Requirement | How this project meets it |
|---|---|
| `fetch()` to a free public API | `loadRates()` in `app.js` requests `https://api.frankfurter.dev/v1/latest?from=INR&to=USD,EUR,GBP,JPY` (Frankfurter — no API key). Includes loading, error and retry handling. |
| Array manipulation (`map`, `filter`, `reduce`) | `emi.js`: `filter` + `reduce` + `map` shape the yearly summary, `reduce` totals the schedule, `map` builds CSV rows. `app.js`: `map` renders product cards, `filter`/`reduce` maintain saved plans and stats. |
| DOM manipulation | `app.js` renders the product cards, product dropdown, result values, donut share, FX chips, schedule rows, saved plans, toasts and error messages. |
| Form validation with error messages | `validateAmount`, `validateRate`, `validateMonths` and `validateBorrower` show inline messages, mark fields, focus the first invalid field and keep invalid values out of the result and history. |
| `localStorage` last-session memory | `emi-studio.draft.v1` restores your last form values, `emi-studio.history.v1` restores saved plans, `emi-studio.theme.v1` restores the theme. |
| Personalisation rule | First product name is `Nensi Kothari_51` (`student name + _51`) and price is `51 × 15 + 50 = ₹815`. |
| At least 5 meaningful commits | The local Git history has separate commits for the calculation engine, UI, app logic, server, personalisation, simplification and documentation. |

---

## Project structure

```text
calculater/
├── index.html            # Semantic page structure
├── styles.css            # Design system, themes and responsive layout
├── emi.js                # Pure EMI, schedule, summary and CSV engine
├── app.js                # UI state, validation, fetch, localStorage and DOM
├── favicon.svg           # App icon
├── scripts/
│   └── serve.mjs         # Zero-dependency static server (Node built-ins only)
├── tests/
│   └── emi.test.js       # 7 Node unit tests for the calculation engine
├── screenshots/          # Images used in this README
├── package.json          # start / test scripts
└── README.md
```

### A few implementation notes

- **EMI formula:** `EMI = P × r × (1 + r)ⁿ / ((1 + r)ⁿ − 1)`, where `r` is the monthly rate and `n` is the tenure in months.
- **Live rate host:** the current Frankfurter API is served at `api.frankfurter.dev`. The older `.app` host redirects without CORS headers, which browsers block.
- **Privacy:** plans, drafts and theme stay in your browser's `localStorage`. The only network request made by the app is the anonymous FX rate lookup (plus optional Google Fonts).
- **Tests:** `emi.js` works both in the browser (`window.EMICore`) and in Node (`require("../emi.js")`), so the same calculation code is tested and used.

---

## Customising the name

The student name and roll number are defined once at the top of `app.js`:

```js
const STUDENT = Object.freeze({ name: "Nensi Kothari", rollNo: 51 });
```

Changing `name` updates the first product, its dropdown option, the borrower default and the reset state automatically. If the roll number changes, also update the related text in `index.html` and `tests/emi.test.js`.

---

## Notes for submission

- Commit author name is set to **Nensi Kothari** with the placeholder email `nensi.kothari@example.com`. Before pushing to GitHub, set your own Git email so commits link to your profile:

  ```bash
  git config user.email "your-email@example.com"
  ```

- The repository is ready to push:

  ```bash
  git remote add origin https://github.com/<your-username>/<repo-name>.git
  git push -u origin main
  ```

- If the page is opened on a different port than expected, use the local server (`npm start`) so the FX request and fonts load consistently.

---

## Credits

- **Created by:** Nensi Kothari (Roll No. 51)
- **Fonts:** Instrument Serif and Manrope via Google Fonts
- **Exchange rates:** [Frankfurter](https://frankfurter.dev) using European Central Bank reference rates
- Built with semantic HTML, CSS custom properties and plain JavaScript — no frameworks, no libraries, no build tools.
