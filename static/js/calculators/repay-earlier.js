/**
 * Repay Earlier Calculator
 * Helps users understand the impact of extra repayments or target payoff dates
 */

class RepayEarlierCalculator {
  constructor() {
    this.form = document.getElementById('loanDetailsForm');
    this.tab1Btn = document.getElementById('tab-extra');
    this.tab2Btn = document.getElementById('tab-target');
    this.panel1 = document.getElementById('panel-extra');
    this.panel2 = document.getElementById('panel-target');
    this.calcExtraBtn = document.getElementById('calcExtraBtn');
    this.calcTargetBtn = document.getElementById('calcTargetBtn');
    this.loanDetailsSection = document.getElementById('loanDetailsSection');
    this.resultsContainer = document.getElementById('resultsContainer');

    this.activeTab = 'extra';
    this.attachEventListeners();
  }

  attachEventListeners() {
    this.tab1Btn.addEventListener('click', () => this.switchTab('extra'));
    this.tab2Btn.addEventListener('click', () => this.switchTab('target'));

    const extraForm = document.getElementById('extraForm');
    const targetForm = document.getElementById('targetForm');
    extraForm.addEventListener('submit', (event) => {
      event.preventDefault();
      this.calculateExtra();
    });
    targetForm.addEventListener('submit', (event) => {
      event.preventDefault();
      this.calculateTarget();
    });
    // Enter in the loan details runs whichever approach is open
    this.form.addEventListener('submit', (event) => event.preventDefault());
    this.form.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        (this.activeTab === 'extra' ? extraForm : targetForm).requestSubmit();
      }
    });

    const frequency = document.getElementById('paymentFrequency');
    frequency.addEventListener('change', () => {
      document.getElementById('extraPaymentLabel').textContent =
        `Extra ${frequency.value === 'weekly' ? 'Weekly' : 'Monthly'} Payment ($) *`;
    });

    // Thousand-separate the money fields as the user types
    FinanceUtils.attachThousandsSeparator(document.getElementById('loanAmount'));
    FinanceUtils.attachThousandsSeparator(document.getElementById('extraPayment'));
  }

  /**
   * Collapse the loan details once results are shown so they take focus; the
   * header reopens them. The extra/target panel stays open to recalculate.
   */
  showResults() {
    FinanceUtils.showResults(this.resultsContainer, this.loanDetailsSection);
  }

  switchTab(tab) {
    this.activeTab = tab;
    this.resultsContainer.innerHTML = '';
    this.tab1Btn.setAttribute('aria-pressed', String(tab === 'extra'));
    this.tab2Btn.setAttribute('aria-pressed', String(tab === 'target'));

    if (tab === 'extra') {
      this.tab1Btn.classList.add('active');
      this.tab2Btn.classList.remove('active');
      this.panel1.classList.remove('d-none');
      this.panel2.classList.add('d-none');
    } else {
      this.tab2Btn.classList.add('active');
      this.tab1Btn.classList.remove('active');
      this.panel2.classList.remove('d-none');
      this.panel1.classList.add('d-none');
    }
  }

  getLoanDetails() {
    return {
      principal: FinanceUtils.parseAmount(document.getElementById('loanAmount').value),
      annualRate: parseFloat(document.getElementById('interestRate').value),
      termYears: parseFloat(document.getElementById('loanTerm').value),
      frequency: document.getElementById('paymentFrequency').value
    };
  }

  validateLoanDetails() {
    this.resultsContainer.innerHTML = '';
    return FinanceUtils.validate([
      { id: 'loanAmount', label: 'the loan amount', positive: true },
      { id: 'interestRate', label: 'the interest rate', max: 100 },
      { id: 'loanTerm', label: 'the loan term', positive: true, max: 50 }
    ]);
  }

  // Simulate amortisation, return { months, totalInterest, yearlySchedule }
  simulateLoan(principal, annualRate, monthlyPayment, maxMonths) {
    const schedule = LoanMaths.amortise(principal, annualRate / 100, monthlyPayment, maxMonths);
    const yearlySchedule = [];
    schedule.forEach((row) => {
      const year = Math.ceil(row.month / 12);
      yearlySchedule[year - 1] ??= { year, closingBalance: 0, interestPaid: 0, principalPaid: 0 };
      const entry = yearlySchedule[year - 1];
      entry.closingBalance = row.balance;
      entry.interestPaid += row.interest;
      entry.principalPaid += row.principal;
    });
    return { months: schedule.length, totalInterest: LoanMaths.totalInterest(schedule), yearlySchedule };
  }

  calculateExtra() {
    ['extraPayment', 'targetYears'].forEach((id) => FinanceUtils.clearError(document.getElementById(id)));
    if (!this.validateLoanDetails()) {
      bootstrap.Collapse.getOrCreateInstance(this.loanDetailsSection, { toggle: false }).show();
      return;
    }
    if (!FinanceUtils.validate([{ id: 'extraPayment', label: 'the extra repayment', positive: true }])) return;

    const { principal, annualRate, termYears, frequency } = this.getLoanDetails();
    const totalMonths = Math.round(termYears * 12);
    const basePayment = LoanMaths.monthlyPayment(principal, annualRate / 100, totalMonths);
    const extraPerPeriod = FinanceUtils.read('extraPayment');
    const newPayment = basePayment + LoanMaths.toMonthly(extraPerPeriod, frequency);

    const base = this.simulateLoan(principal, annualRate, basePayment, totalMonths);
    const withExtra = this.simulateLoan(principal, annualRate, newPayment, totalMonths);

    this.displayExtraResults({
      frequency,
      basePayment: LoanMaths.fromMonthly(basePayment, frequency),
      newPayment: LoanMaths.fromMonthly(newPayment, frequency),
      extraPerPeriod,
      originalMonths: base.months,
      newMonths: withExtra.months,
      monthsSaved: base.months - withExtra.months,
      originalInterest: base.totalInterest,
      newInterest: withExtra.totalInterest,
      interestSaved: base.totalInterest - withExtra.totalInterest,
      baseSchedule: base.yearlySchedule,
      extraSchedule: withExtra.yearlySchedule
    });
    this.showResults();
  }

  calculateTarget() {
    ['extraPayment', 'targetYears'].forEach((id) => FinanceUtils.clearError(document.getElementById(id)));
    if (!this.validateLoanDetails()) {
      bootstrap.Collapse.getOrCreateInstance(this.loanDetailsSection, { toggle: false }).show();
      return;
    }
    if (!FinanceUtils.validate([{ id: 'targetYears', label: 'the target years', positive: true }])) return;

    const { principal, annualRate, termYears, frequency } = this.getLoanDetails();
    const targetYears = FinanceUtils.read('targetYears');
    if (targetYears >= termYears) {
      const input = document.getElementById('targetYears');
      FinanceUtils.setError(input, `Target must be less than the original term of ${termYears} years`);
      input.focus();
      return;
    }

    const totalMonths = Math.round(termYears * 12);
    const targetMonths = Math.round(targetYears * 12);
    const basePayment = LoanMaths.monthlyPayment(principal, annualRate / 100, totalMonths);
    const targetPayment = LoanMaths.monthlyPayment(principal, annualRate / 100, targetMonths);

    const base = this.simulateLoan(principal, annualRate, basePayment, totalMonths);
    const target = this.simulateLoan(principal, annualRate, targetPayment, targetMonths);

    this.displayTargetResults({
      frequency,
      basePayment: LoanMaths.fromMonthly(basePayment, frequency),
      targetPayment: LoanMaths.fromMonthly(targetPayment, frequency),
      extraPerPeriod: LoanMaths.fromMonthly(targetPayment - basePayment, frequency),
      originalMonths: base.months,
      targetMonths: target.months,
      targetYears,
      monthsSaved: base.months - target.months,
      originalInterest: base.totalInterest,
      targetInterest: target.totalInterest,
      interestSaved: base.totalInterest - target.totalInterest
    });
    this.showResults();
  }

  formatMonths(months) {
    const y = Math.floor(months / 12);
    const m = Math.round(months % 12);
    if (m === 0) return `${y} year${y !== 1 ? 's' : ''}`;
    return `${y} year${y !== 1 ? 's' : ''}, ${m} month${m !== 1 ? 's' : ''}`;
  }

  buildScheduleRows(baseSchedule, extraSchedule) {
    // Merge by year. The base schedule may run longer than the extra one.
    const maxYear = Math.max(
      baseSchedule[baseSchedule.length - 1].year,
      extraSchedule[extraSchedule.length - 1].year
    );
    const baseMap = Object.fromEntries(baseSchedule.map(r => [r.year, r]));
    const extraMap = Object.fromEntries(extraSchedule.map(r => [r.year, r]));

    let rows = '';
    for (let y = 1; y <= maxYear; y++) {
      const b = baseMap[y];
      const e = extraMap[y];
      const balanceDiff = b && e ? b.closingBalance - e.closingBalance : null;

      const baseBalance = b ? FinanceUtils.formatCurrency(b.closingBalance) : '<span class="text-muted">n/a</span>';
      const extraBalance = e
        ? (e.closingBalance <= 0.01
            ? '<span class="text-success fw-bold">Paid off</span>'
            : FinanceUtils.formatCurrency(e.closingBalance))
        : '<span class="text-success fw-bold">Paid off</span>';

      const diffCell = balanceDiff !== null && balanceDiff > 0
        ? `<span class="text-success">${FinanceUtils.formatCurrency(balanceDiff)} ahead</span>`
        : (e && e.closingBalance <= 0.01 && b && b.closingBalance > 0.01
            ? `<span class="text-success fw-bold">Done!</span>`
            : 'n/a');

      const rowClass = e && e.closingBalance <= 0.01 ? 'table-success' : '';

      rows += `
        <tr class="${rowClass}">
          <td class="text-center">Year ${y}</td>
          <td class="text-center">${baseBalance}</td>
          <td class="text-center">${extraBalance}</td>
          <td class="text-center">${diffCell}</td>
        </tr>`;
    }
    return rows;
  }

  displayExtraResults(r) {
    const freqLabel = r.frequency === 'weekly' ? 'Weekly' : 'Monthly';
    const scheduleRows = this.buildScheduleRows(r.baseSchedule, r.extraSchedule);

    const html = `
      <div class="mt-4">
        <div class="card border-success shadow-sm">
          <div class="card-header bg-success text-white">
            <h2 class="h5 mb-0 text-white"><i class="bi bi-graph-down-arrow" aria-hidden="true"></i> Extra Repayment Impact</h2>
          </div>
          <div class="card-body">

            <div class="row g-3 mb-4">
              <div class="col-12 col-md-4">
                <div class="card bg-light text-center h-100">
                  <div class="card-body">
                    <div class="text-muted small mb-1">Time Saved</div>
                    <div class="h4 text-success fw-bold">${this.formatMonths(r.monthsSaved)}</div>
                    <div class="text-muted small">From ${this.formatMonths(r.originalMonths)} down to ${this.formatMonths(r.newMonths)}</div>
                  </div>
                </div>
              </div>
              <div class="col-12 col-md-4">
                <div class="card bg-light text-center h-100">
                  <div class="card-body">
                    <div class="text-muted small mb-1">Interest Saved</div>
                    <div class="h4 text-success fw-bold">${FinanceUtils.formatCurrency(r.interestSaved)}</div>
                    <div class="text-muted small">Total interest reduced</div>
                  </div>
                </div>
              </div>
              <div class="col-12 col-md-4">
                <div class="card bg-light text-center h-100">
                  <div class="card-body">
                    <div class="text-muted small mb-1">New ${freqLabel} Payment</div>
                    <div class="h4 text-primary fw-bold">${FinanceUtils.formatCurrency(r.newPayment)}</div>
                    <div class="text-muted small">Up from ${FinanceUtils.formatCurrency(r.basePayment)}</div>
                  </div>
                </div>
              </div>
            </div>

            <div class="table-responsive mb-4">
              <table class="table table-striped">
                <thead class="table-light">
                  <tr>
                    <th></th>
                    <th class="text-center">Standard Loan</th>
                    <th class="text-center bg-success-subtle">With Extra Repayments</th>
                    <th class="text-center">Saving</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>${freqLabel} Payment</strong></td>
                    <td class="text-center">${FinanceUtils.formatCurrency(r.basePayment)}</td>
                    <td class="text-center">${FinanceUtils.formatCurrency(r.newPayment)}</td>
                    <td class="text-center text-danger">+${FinanceUtils.formatCurrency(r.extraPerPeriod)}</td>
                  </tr>
                  <tr>
                    <td><strong>Loan Term</strong></td>
                    <td class="text-center">${this.formatMonths(r.originalMonths)}</td>
                    <td class="text-center">${this.formatMonths(r.newMonths)}</td>
                    <td class="text-center text-success fw-bold">${this.formatMonths(r.monthsSaved)} less</td>
                  </tr>
                  <tr>
                    <td><strong>Total Interest</strong></td>
                    <td class="text-center">${FinanceUtils.formatCurrency(r.originalInterest)}</td>
                    <td class="text-center">${FinanceUtils.formatCurrency(r.newInterest)}</td>
                    <td class="text-center text-success fw-bold">${FinanceUtils.formatCurrency(r.interestSaved)} saved</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <h3 class="h6 fw-bold mb-2">Year-by-year balance</h3>
            <div class="table-responsive table-scroll" tabindex="0" role="region" aria-label="Year-by-year balance">
              <table class="table table-sm table-bordered table-hover">
                <thead class="table-dark">
                  <tr>
                    <th class="text-center">Year</th>
                    <th class="text-center">Standard Balance</th>
                    <th class="text-center">With Extra Repayments</th>
                    <th class="text-center">Difference</th>
                  </tr>
                </thead>
                <tbody>
                  ${scheduleRows}
                </tbody>
              </table>
            </div>

          </div>
        </div>
      </div>
    `;

    this.resultsContainer.innerHTML = html;
  }

  displayTargetResults(r) {
    const freqLabel = r.frequency === 'weekly' ? 'Weekly' : 'Monthly';

    const html = `
      <div class="mt-4">
        <div class="card border-primary shadow-sm">
          <div class="card-header bg-primary text-white">
            <h2 class="h5 mb-0 text-white"><i class="bi bi-flag" aria-hidden="true"></i> Target Payoff Plan</h2>
          </div>
          <div class="card-body">

            <div class="row g-3 mb-4">
              <div class="col-12 col-md-4">
                <div class="card bg-light text-center h-100">
                  <div class="card-body">
                    <div class="text-muted small mb-1">Extra Per ${freqLabel === 'Weekly' ? 'Week' : 'Month'}</div>
                    <div class="h4 text-primary fw-bold">${FinanceUtils.formatCurrency(r.extraPerPeriod)}</div>
                    <div class="text-muted small">On top of your regular payment</div>
                  </div>
                </div>
              </div>
              <div class="col-12 col-md-4">
                <div class="card bg-light text-center h-100">
                  <div class="card-body">
                    <div class="text-muted small mb-1">Interest Saved</div>
                    <div class="h4 text-success fw-bold">${FinanceUtils.formatCurrency(r.interestSaved)}</div>
                    <div class="text-muted small">By finishing ${this.formatMonths(r.monthsSaved)} earlier</div>
                  </div>
                </div>
              </div>
              <div class="col-12 col-md-4">
                <div class="card bg-light text-center h-100">
                  <div class="card-body">
                    <div class="text-muted small mb-1">New ${freqLabel} Payment</div>
                    <div class="h4 text-primary fw-bold">${FinanceUtils.formatCurrency(r.targetPayment)}</div>
                    <div class="text-muted small">Up from ${FinanceUtils.formatCurrency(r.basePayment)}</div>
                  </div>
                </div>
              </div>
            </div>

            <div class="table-responsive">
              <table class="table table-striped">
                <thead class="table-light">
                  <tr>
                    <th></th>
                    <th class="text-center">Standard Loan</th>
                    <th class="text-center bg-primary-subtle">Target: ${r.targetYears} Years</th>
                    <th class="text-center">Saving</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>${freqLabel} Payment</strong></td>
                    <td class="text-center">${FinanceUtils.formatCurrency(r.basePayment)}</td>
                    <td class="text-center">${FinanceUtils.formatCurrency(r.targetPayment)}</td>
                    <td class="text-center text-danger">+${FinanceUtils.formatCurrency(r.extraPerPeriod)} extra</td>
                  </tr>
                  <tr>
                    <td><strong>Loan Term</strong></td>
                    <td class="text-center">${this.formatMonths(r.originalMonths)}</td>
                    <td class="text-center">${this.formatMonths(r.targetMonths)}</td>
                    <td class="text-center text-success fw-bold">${this.formatMonths(r.monthsSaved)} less</td>
                  </tr>
                  <tr>
                    <td><strong>Total Interest</strong></td>
                    <td class="text-center">${FinanceUtils.formatCurrency(r.originalInterest)}</td>
                    <td class="text-center">${FinanceUtils.formatCurrency(r.targetInterest)}</td>
                    <td class="text-center text-success fw-bold">${FinanceUtils.formatCurrency(r.interestSaved)} saved</td>
                  </tr>
                </tbody>
              </table>
            </div>

          </div>
        </div>
      </div>
    `;

    this.resultsContainer.innerHTML = html;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new RepayEarlierCalculator();
});
