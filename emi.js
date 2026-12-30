/**
 * EMI Studio — pure calculation engine.
 *
 * Written as a tiny UMD-style module so the exact same formulas power both
 * the browser UI (window.EMICore) and the Node test suite (module.exports).
 */
(function (root, factory) {
  "use strict";

  const api = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.EMICore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const MONTHS_PER_YEAR = 12;

  function assertPositiveNumber(value, label) {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
      throw new RangeError(`${label} must be a positive finite number.`);
    }
  }

  /**
   * Standard reducing-balance EMI formula:
   *   EMI = P × r × (1 + r)^n / ((1 + r)^n − 1)
   * where r is the monthly interest rate and n is the tenure in months.
   */
  function calculateEMI(principal, annualRate, months) {
    assertPositiveNumber(principal, "Principal");
    assertPositiveNumber(months, "Tenure");

    if (!Number.isInteger(months)) {
      throw new RangeError("Tenure must be a whole number of months.");
    }

    if (
      typeof annualRate !== "number" ||
      !Number.isFinite(annualRate) ||
      annualRate < 0
    ) {
      throw new RangeError("Annual rate must be zero or a positive finite number.");
    }

    const monthlyRate = annualRate / (MONTHS_PER_YEAR * 100);
    const growth = Math.pow(1 + monthlyRate, months);

    const emi =
      monthlyRate === 0
        ? principal / months
        : (principal * monthlyRate * growth) / (growth - 1);

    const totalPayable = emi * months;

    return {
      emi,
      monthlyRate,
      totalPayable,
      totalInterest: totalPayable - principal,
    };
  }

  /**
   * Month-by-month reducing-balance schedule. The final instalment is
   * adjusted so the outstanding balance closes at exactly zero.
   */
  function buildMonthlySchedule(principal, annualRate, months) {
    const { emi } = calculateEMI(principal, annualRate, months);
    const monthlyRate = annualRate / (MONTHS_PER_YEAR * 100);
    let balance = principal;

    return Array.from({ length: months }, (_, index) => {
      const month = index + 1;
      const opening = balance;
      const interest = opening * monthlyRate;
      const isFinalMonth = month === months;

      const principalPaid = isFinalMonth ? opening : emi - interest;
      const payment = isFinalMonth ? principalPaid + interest : emi;
      const closing = isFinalMonth ? 0 : Math.max(0, opening - principalPaid);

      balance = closing;

      return {
        month,
        year: Math.ceil(month / MONTHS_PER_YEAR),
        opening,
        emi: payment,
        principal: principalPaid,
        interest,
        closing,
      };
    });
  }

  /** Collapse the monthly rows into principal / interest / payment totals. */
  function summariseSchedule(monthlySchedule) {
    return monthlySchedule.reduce(
      (totals, row) => {
        totals.principal += row.principal;
        totals.interest += row.interest;
        totals.payments += row.emi;
        return totals;
      },
      { principal: 0, interest: 0, payments: 0 }
    );
  }

  /**
   * Yearly view built with array manipulation:
   * Array.from → filter (rows for the year) → reduce (sums) → map (shape).
   */
  function summariseByYear(monthlySchedule) {
    if (!Array.isArray(monthlySchedule) || monthlySchedule.length === 0) {
      return [];
    }

    const yearCount = Math.ceil(monthlySchedule.length / MONTHS_PER_YEAR);

    return Array.from({ length: yearCount }, (_, index) => {
      const year = index + 1;
      const rows = monthlySchedule.filter((row) => row.year === year);

      return {
        year,
        months: rows.length,
        opening: rows[0].opening,
        emi: rows.reduce((sum, row) => sum + row.emi, 0),
        principal: rows.reduce((sum, row) => sum + row.principal, 0),
        interest: rows.reduce((sum, row) => sum + row.interest, 0),
        closing: rows[rows.length - 1].closing,
      };
    });
  }

  /** CSV for the monthly schedule (used by the Export CSV button). */
  function scheduleToCSV(monthlySchedule) {
    const header = ["Month", "EMI", "Principal", "Interest", "Closing Balance"];

    const lines = monthlySchedule.map((row) =>
      [
        row.month,
        row.emi.toFixed(2),
        row.principal.toFixed(2),
        row.interest.toFixed(2),
        row.closing.toFixed(2),
      ].join(",")
    );

    return [header.join(","), ...lines].join("\n");
  }

  return {
    calculateEMI,
    buildMonthlySchedule,
    summariseSchedule,
    summariseByYear,
    scheduleToCSV,
  };
});
