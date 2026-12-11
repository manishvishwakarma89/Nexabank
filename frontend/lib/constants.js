// Shared by the browser and the API routes.
export const BILLERS = ["Electricity", "Water", "Gas", "Internet", "Mobile", "Rent", "Insurance"];
export const LOAN = { apr: 12, terms: [6, 12, 24, 36], min: 100, max: 50000, maxActive: 3 };

// Fixed monthly instalment (EMI) for a loan of p over n months.
export const emi = (p, n, apr = LOAN.apr) => {
  const r = apr / 1200;
  return Math.round(((p * r) / (1 - Math.pow(1 + r, -n))) * 100) / 100;
};
