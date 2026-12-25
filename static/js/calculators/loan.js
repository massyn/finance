/**
 * Loan Repayment
 * Calculates loan payments, amortisation schedules, and extra payment impacts
 */

class LoanCalculator {
  constructor() {
    // Cache DOM elements
    this.form = document.getElementById('loanForm');
    this.inputs = {
      loanAmount: document.getElementById('loanAmount'),
      interestRate: document.getElementById('interestRate'),
      loanTerm: document.getElementById('loanTerm'),
      extraPayment: document.getElementById('extraPayment'),
      paymentFrequency: document.getElementById('paymentFrequency')
    };
    this.formSection = document.getElementById('loanDetails');
    this.resultsContainer = document.getElementById('resultsContainer');
    this.extraPaymentLabel = document.getElementById('extraPaymentLabel');

    // Attach event listeners
    this.attachEventListeners();
  }

  attachEventListeners() {
    FinanceUtils.bindCalculator(this.form, {
      calculate: () => this.calculate(),
      section: this.formSection,
      results: this.resultsContainer
    });

    this.resultsContainer.addEventListener('click', (event) => {
      const extra = event.target.closest('[data-extra]');
      if (extra) {
        this.inputs.extraPayment.value = extra.dataset.extra;
        this.inputs.extraPayment.dispatchEvent(new Event('input'));
        this.form.requestSubmit();
      }
      const more = event.target.closest('[data-show-all]');
      if (more) {
        this.resultsContainer.querySelectorAll('tr.d-none').forEach((row) => row.classList.remove('d-none'));
        more.remove();
      }
    });

    // Thousand-separate the money fields as the user types
    FinanceUtils.attachThousandsSeparator(this.inputs.loanAmount);
    FinanceUtils.attachThousandsSeparator(this.inputs.extraPayment);

    // Update extra payment label when frequency changes
    this.inputs.paymentFrequency.addEventListener('change', () => {
      const frequency = this.inputs.paymentFrequency.value;
      this.extraPaymentLabel.textContent = `Extra Payment per ${frequency === 'weekly' ? 'Week' : 'Month'} ($)`;

      // Update placeholder
      const placeholder = frequency === 'weekly' ? 'e.g., 50' : 'e.g., 200';
      this.inputs.extraPayment.placeholder = placeholder;
    });
  }

  validate() {
    return FinanceUtils.validate([
      { id: 'loanAmount', label: 'the loan amount', positive: true },
      { id: 'interestRate', label: 'the interest rate', max: 100 },
      { id: 'loanTerm', label: 'the loan term', positive: true, max: 50 },
      { id: 'extraPayment', label: 'the extra payment', optional: true }
    ]);
  }

  /** Standard schedule, and one with a monthly extra added to the repayment. */
  project(principal, annualRate, months, monthlyExtra) {
    const payment = LoanMaths.monthlyPayment(principal, annualRate, months);
    const schedule = LoanMaths.amortise(principal, annualRate, payment, months);
    const interest = LoanMaths.totalInterest(schedule);
    const extraSchedule = LoanMaths.amortise(principal, annualRate, payment + monthlyExtra, months);
    const extraInterest = LoanMaths.totalInterest(extraSchedule);
    return {
      payment, schedule, interest, extraSchedule, extraInterest,
      interestSaved: interest - extraInterest,
      yearsSaved: (schedule.length - extraSchedule.length) / 12
    };
  }

  calculate() {
    if (!this.validate()) {
      return false;
    }

    const principal = FinanceUtils.read('loanAmount');
    const annualRate = FinanceUtils.read('interestRate') / 100;
    const loanTerm = FinanceUtils.read('loanTerm');
    const months = Math.round(loanTerm * 12);
    const extra = FinanceUtils.read('extraPayment', 0);
    const frequency = this.inputs.paymentFrequency.value;

    const run = this.project(principal, annualRate, months, LoanMaths.toMonthly(extra, frequency));
    const suggestion = this.project(principal, annualRate, months, LoanMaths.toMonthly(100, frequency));

    this.displayResults({
      displayPayment: LoanMaths.fromMonthly(run.payment, frequency),
      totalAmount: principal + run.interest,
      totalInterest: run.interest,
      amortizationSchedule: run.schedule,
      paymentFrequency: frequency,
      loanAmount: principal,
      loanTerm,
      suggestion,
      extraResults: extra > 0 ? {
        totalInterestWithExtra: run.extraInterest,
        interestSaved: run.interestSaved,
        yearsSaved: run.yearsSaved.toFixed(1),
        displayExtra: extra,
        extraAmortizationSchedule: run.extraSchedule
      } : null
    });

    return true;
  }

  displayResults(results) {
    const frequencyLabel = results.paymentFrequency === 'weekly' ? 'Weekly' : 'Monthly';
    const frequencyLower = results.paymentFrequency === 'weekly' ? 'week' : 'month';

    let html = `
      <div class="mt-4">
        <div class="card">
          <div class="card-body">
            <h2 class="h5">Loan Comparison</h2>
            <div class="table-responsive">
              <table class="table table-striped">
                <thead>
                  <tr>
                    <th>Scenario</th>
                    <th>${frequencyLabel} Payment</th>
                    <th>Total Amount Paid</th>
                    <th>Total Interest</th>
                    <th>Loan Duration</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Standard Loan</strong></td>
                    <td>${FinanceUtils.formatCurrency(results.displayPayment)}</td>
                    <td>${FinanceUtils.formatCurrency(results.totalAmount)}</td>
                    <td>${FinanceUtils.formatCurrency(results.totalInterest)}</td>
                    <td>${results.loanTerm} years</td>
                  </tr>
    `;

    if (results.extraResults) {
      const totalWithExtra = results.extraResults.totalInterestWithExtra + results.loanAmount;
      const newTerm = (results.loanTerm - parseFloat(results.extraResults.yearsSaved)).toFixed(1);
      const totalSavings = results.totalAmount - totalWithExtra;

      html += `
                  <tr class="table-success">
                    <td>
                      <strong>With Extra Payments</strong><br/>
                      <small class="text-muted">+${FinanceUtils.formatCurrency(results.extraResults.displayExtra)}/${frequencyLower}</small>
                    </td>
                    <td>${FinanceUtils.formatCurrency(results.displayPayment + results.extraResults.displayExtra)}</td>
                    <td>${FinanceUtils.formatCurrency(totalWithExtra)}</td>
                    <td>${FinanceUtils.formatCurrency(results.extraResults.totalInterestWithExtra)}</td>
                    <td>${newTerm} years</td>
                  </tr>
                  <tr class="table-warning">
                    <td><strong>Your Savings</strong></td>
                    <td>-</td>
                    <td>${FinanceUtils.formatCurrency(totalSavings)}</td>
                    <td>${FinanceUtils.formatCurrency(results.extraResults.interestSaved)}</td>
                    <td>${results.extraResults.yearsSaved} years saved</td>
                  </tr>
      `;
    }

    html += `
                </tbody>
              </table>
            </div>

            <h6 class="mt-4">Total Cost of the Loan</h6>
            <p class="small text-muted mb-2">What you borrowed, plus the interest you pay on it.</p>
            <div class="mb-4" style="position: relative; height: ${results.extraResults ? 190 : 130}px;">
              <canvas id="totalCostChart" role="img"
                      aria-label="Bar chart of the amount borrowed and total interest for each scenario"></canvas>
            </div>
    `;

    // Show suggestion if no extra payment
    if (!results.extraResults) {
      const suggestion = results.suggestion;
      html += `
            <div class="alert alert-info">
              <h3 class="h6"><i class="bi bi-lightbulb" aria-hidden="true"></i> Try an extra payment</h3>
              <p class="mb-2">An extra <strong>$100</strong> per ${frequencyLower} would save
                <strong>${suggestion.yearsSaved.toFixed(1)} years</strong> and
                <strong>${FinanceUtils.formatCurrency(suggestion.interestSaved)}</strong> in interest.</p>
              <button type="button" class="btn btn-outline-primary btn-sm" data-extra="100">Add $100 and recalculate</button>
            </div>
      `;
    }

    const splitScenario = results.extraResults ? 'with your extra payments' : 'for the standard loan';
    html += `
          </div>
        </div>

        <div class="card mt-3">
          <div class="card-body">
            <h2 class="h5">Loan Balance Over Time</h2>
            <p class="small text-muted mb-2">How much you still owe at the end of each year.</p>
            <div class="mb-4" style="position: relative; height: 300px;">
              <canvas id="balanceChart" role="img"
                      aria-label="Line chart of the loan balance at the end of each year"></canvas>
            </div>

            <h2 class="h5">Principal vs Interest Each Year</h2>
            <p class="small text-muted mb-2">How each year's repayments split between paying down the loan and interest, ${splitScenario}.</p>
            <div style="position: relative; height: 300px;">
              <canvas id="yearlySplitChart" role="img"
                      aria-label="Stacked bar chart of principal and interest paid in each year"></canvas>
            </div>
          </div>
        </div>

        <div class="card mt-3">
          <div class="card-body">
            <h2 class="h5">Amortisation Schedule</h2>
            <div class="table-responsive table-scroll" tabindex="0" role="region" aria-label="Amortisation schedule">
              <table class="table table-striped table-sm">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Payment</th>
                    <th>Principal</th>
                    <th>Interest</th>
                    <th>Balance</th>
                    ${results.extraResults ? '<th>Extra Payment Balance</th>' : ''}
                  </tr>
                </thead>
                <tbody>
    `;

    // Every month is rendered; only the first 10 years show until asked
    for (let i = 0; i < results.amortizationSchedule.length; i++) {
      const row = results.amortizationSchedule[i];
      html += `
                  <tr class="${i >= 120 ? 'd-none' : ''}">
                    <td>${row.month}</td>
                    <td>${FinanceUtils.formatCurrency(row.payment)}</td>
                    <td>${FinanceUtils.formatCurrency(row.principal)}</td>
                    <td>${FinanceUtils.formatCurrency(row.interest)}</td>
                    <td>${FinanceUtils.formatCurrency(row.balance)}</td>
      `;

      if (results.extraResults) {
        const extraRow = results.extraResults.extraAmortizationSchedule[i];
        html += `<td>${FinanceUtils.formatCurrency(extraRow ? extraRow.balance : 0)}</td>`;
      }

      html += `</tr>`;
    }

    html += `
                </tbody>
              </table>
            </div>
    `;

    if (results.amortizationSchedule.length > 120) {
      html += `<button type="button" class="btn btn-outline-secondary btn-sm mt-2" data-show-all>Show the full schedule</button>`;
    }

    html += `
          </div>
        </div>
      </div>
    `;

    this.resultsContainer.innerHTML = html;

    const scenarios = [
      { label: 'Standard loan', borrowed: results.loanAmount, interest: results.totalInterest }
    ];
    if (results.extraResults) {
      scenarios.push({
        label: 'With extra payments',
        borrowed: results.loanAmount,
        interest: results.extraResults.totalInterestWithExtra
      });
    }
    FinanceCharts.totalCost('totalCostChart', scenarios);

    const balanceScenarios = [
      { label: 'Standard loan', colour: FinanceCharts.colours.baseline, schedule: results.amortizationSchedule }
    ];
    if (results.extraResults) {
      balanceScenarios.push({
        label: 'With extra payments',
        colour: FinanceCharts.colours.alternative,
        schedule: results.extraResults.extraAmortizationSchedule
      });
    }
    LoanCharts.balanceOverTime('balanceChart', results.loanAmount, results.loanTerm, balanceScenarios);

    LoanCharts.yearlySplit('yearlySplitChart',
      results.extraResults ? results.extraResults.extraAmortizationSchedule : results.amortizationSchedule);
  }
}

// Initialize calculator on page load
document.addEventListener('DOMContentLoaded', () => {
  new LoanCalculator();
});
