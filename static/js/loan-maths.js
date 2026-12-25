/**
 * Shared loan arithmetic. Rates are annual fractions (0.06 = 6%), compounded
 * monthly, and every schedule runs monthly. A 0% rate is valid.
 */
const LoanMaths = {
  WEEKS_PER_MONTH: 52 / 12,

  toMonthly(amount, frequency) {
    return frequency === 'weekly' ? amount * this.WEEKS_PER_MONTH : amount;
  },

  fromMonthly(amount, frequency) {
    return frequency === 'weekly' ? amount / this.WEEKS_PER_MONTH : amount;
  },

  /** Level principal-and-interest repayment. */
  monthlyPayment(principal, annualRate, months) {
    const r = annualRate / 12;
    if (r === 0) return principal / months;
    return (principal * r) / (1 - Math.pow(1 + r, -months));
  },

  /** Loan a monthly repayment supports (present value of an annuity). */
  principalFor(payment, annualRate, months) {
    const r = annualRate / 12;
    if (r === 0) return payment * months;
    return payment * (1 - Math.pow(1 + r, -months)) / r;
  },

  /** Months needed to repay at a fixed payment, or Infinity if it never does. */
  monthsToRepay(principal, annualRate, payment) {
    const r = annualRate / 12;
    if (r === 0) return principal / payment;
    if (payment <= principal * r) return Infinity;
    return -Math.log(1 - (principal * r) / payment) / Math.log(1 + r);
  },

  /**
   * Month-by-month schedule until the balance is cleared or maxMonths is reached.
   * The final payment is only what is still owing.
   */
  amortise(principal, annualRate, payment, maxMonths) {
    const r = annualRate / 12;
    const schedule = [];
    let balance = principal;
    for (let month = 1; month <= maxMonths && balance > 0.005; month++) {
      const interest = balance * r;
      const repaid = Math.min(payment - interest, balance);
      balance -= repaid;
      schedule.push({ month, payment: repaid + interest, principal: repaid, interest, balance: Math.max(0, balance) });
    }
    return schedule;
  },

  totalInterest(schedule) {
    return schedule.reduce((sum, row) => sum + row.interest, 0);
  }
};

window.LoanMaths = LoanMaths;
