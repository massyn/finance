/**
 * Refinance Calculator
 * Compares current loan with potential refinance options
 */

class RefinanceCalculator {
  constructor() {
    // Cache DOM elements
    this.form = document.getElementById('refinanceForm');
    this.inputs = {
      currentOutstandingAmount: document.getElementById('currentOutstandingAmount'),
      currentInterestRate: document.getElementById('currentInterestRate'),
      currentPaymentAmount: document.getElementById('currentPaymentAmount'),
      currentPaymentFrequency: document.getElementById('currentPaymentFrequency'),
      newInterestRate: document.getElementById('newInterestRate'),
      newLoanTerm: document.getElementById('newLoanTerm')
    };
    this.formSection = document.getElementById('refinanceDetails');
    this.resultsContainer = document.getElementById('resultsContainer');
    this.currentPaymentLabel = document.getElementById('currentPaymentLabel');

    // Attach event listeners
    this.attachEventListeners();
  }

  attachEventListeners() {
    FinanceUtils.bindCalculator(this.form, {
      calculate: () => this.calculate(),
      section: this.formSection,
      results: this.resultsContainer
    });

    // Thousand-separate the money fields as the user types
    FinanceUtils.attachThousandsSeparator(this.inputs.currentOutstandingAmount);
    FinanceUtils.attachThousandsSeparator(this.inputs.currentPaymentAmount);

    // Update payment label when frequency changes
    this.inputs.currentPaymentFrequency.addEventListener('change', () => {
      const frequency = this.inputs.currentPaymentFrequency.value;
      this.currentPaymentLabel.textContent = `${frequency === 'weekly' ? 'Weekly' : 'Monthly'} Payment ($) *`;

      // Update placeholder
      const placeholder = frequency === 'weekly' ? 'e.g., 550' : 'e.g., 2,400';
      this.inputs.currentPaymentAmount.placeholder = placeholder;
    });
  }

  validate() {
    return FinanceUtils.validate([
      { id: 'currentOutstandingAmount', label: 'the outstanding amount', positive: true },
      { id: 'currentInterestRate', label: 'the current interest rate', max: 100 },
      { id: 'currentPaymentAmount', label: 'the current payment', positive: true },
      { id: 'newInterestRate', label: 'the new interest rate', max: 100 },
      { id: 'newLoanTerm', label: 'the new loan term', positive: true, max: 50 }
    ]);
  }

  calculate() {
    if (!this.validate()) {
      return false;
    }

    // Parse input values
    const outstandingAmount = FinanceUtils.parseAmount(this.inputs.currentOutstandingAmount.value);
    const currentRate = parseFloat(this.inputs.currentInterestRate.value) / 100;
    const currentPayment = FinanceUtils.parseAmount(this.inputs.currentPaymentAmount.value);
    const newRate = parseFloat(this.inputs.newInterestRate.value) / 100;
    const newTermYears = parseFloat(this.inputs.newLoanTerm.value);

    const isCurrentWeekly = this.inputs.currentPaymentFrequency.value === 'weekly';
    const currentMonthlyPayment = LoanMaths.toMonthly(currentPayment, isCurrentWeekly ? 'weekly' : 'monthly');

    const currentMonthlyRate = currentRate / 12;
    const newNumberOfPayments = newTermYears * 12;

    // The current loan only pays off if the payment covers more than the interest
    const monthlyInterest = outstandingAmount * currentMonthlyRate;
    if (currentMonthlyPayment <= monthlyInterest) {
      const interestPerPeriod = isCurrentWeekly ? monthlyInterest / (52/12) : monthlyInterest;
      const period = isCurrentWeekly ? 'weekly' : 'monthly';
      FinanceUtils.setError(this.inputs.currentPaymentAmount,
        `Payment must be more than the ${period} interest of ${FinanceUtils.formatCurrency(Math.ceil(interestPerPeriod))}, or the loan never pays off`);
      this.inputs.currentPaymentAmount.focus();
      return false;
    }

    // Calculate new loan payment
    const newMonthlyPayment = LoanMaths.monthlyPayment(outstandingAmount, newRate, newNumberOfPayments);
    const newWeeklyPayment = LoanMaths.fromMonthly(newMonthlyPayment, 'weekly');

    // Calculate current loan remaining payments
    const currentRemainingPayments = LoanMaths.monthsToRepay(outstandingAmount, currentRate, currentMonthlyPayment);

    const currentRemainingYears = currentRemainingPayments / 12;
    const currentTotalRemaining = currentMonthlyPayment * currentRemainingPayments;
    const currentRemainingInterest = currentTotalRemaining - outstandingAmount;

    // Calculate new loan totals
    const newTotalAmount = newMonthlyPayment * newNumberOfPayments;
    const newTotalInterest = newTotalAmount - outstandingAmount;

    // Calculate comparison metrics
    const interestSavings = currentRemainingInterest - newTotalInterest;
    const paymentDifference = newMonthlyPayment - currentMonthlyPayment;
    const timeDifference = newTermYears - currentRemainingYears;

    // Display results
    this.displayResults({
      outstandingAmount,
      currentLoan: {
        monthlyPayment: Math.round(currentMonthlyPayment),
        weeklyPayment: Math.round(currentMonthlyPayment / (52/12)),
        remainingYears: currentRemainingYears.toFixed(1),
        totalRemaining: Math.round(currentTotalRemaining),
        remainingInterest: Math.round(currentRemainingInterest),
        paymentFrequency: this.inputs.currentPaymentFrequency.value
      },
      newLoan: {
        monthlyPayment: Math.round(newMonthlyPayment),
        weeklyPayment: Math.round(newWeeklyPayment),
        loanTerm: newTermYears,
        totalAmount: Math.round(newTotalAmount),
        totalInterest: Math.round(newTotalInterest)
      },
      comparison: {
        interestSavings: Math.round(interestSavings),
        paymentDifference: Math.round(paymentDifference),
        timeDifference: timeDifference.toFixed(1),
        totalSavings: Math.round(interestSavings + (paymentDifference * newNumberOfPayments))
      }
    });

    return true;
  }

  displayResults(results) {
    const frequencyLabel = results.currentLoan.paymentFrequency === 'weekly' ? 'Weekly' : 'Monthly';
    const currentPayment = results.currentLoan.paymentFrequency === 'weekly'
      ? results.currentLoan.weeklyPayment
      : results.currentLoan.monthlyPayment;

    const newPayment = results.currentLoan.paymentFrequency === 'weekly'
      ? results.newLoan.weeklyPayment
      : results.newLoan.monthlyPayment;

    const paymentDifference = results.currentLoan.paymentFrequency === 'weekly'
      ? Math.round(results.comparison.paymentDifference / (52/12))
      : results.comparison.paymentDifference;

    const totalSavings = results.currentLoan.totalRemaining - results.newLoan.totalAmount;

    let html = `
      <div class="mt-4">
        <div class="card">
          <div class="card-body">
            <div class="alert alert-info mb-3">
              <small>
                <strong>Important:</strong> This comparison is based on the information provided and does not include
                refinancing costs, fees, or other charges that may apply. Ask your lender for the full list of costs.
              </small>
            </div>

            <h2 class="h5">Refinance Comparison</h2>
            <div class="table-responsive">
              <table class="table table-striped">
                <thead>
                  <tr>
                    <th></th>
                    <th class="text-center">
                      Current Loan<br/>
                      <small class="text-muted">Continue as-is</small>
                    </th>
                    <th class="text-center bg-success-subtle">
                      Refinanced Loan<br/>
                      <small class="text-muted">New ${results.newLoan.loanTerm} year term</small>
                    </th>
                    <th class="text-center bg-warning-subtle">Difference</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>${frequencyLabel} Payment</strong></td>
                    <td class="text-center">${FinanceUtils.formatCurrency(currentPayment)}</td>
                    <td class="text-center">${FinanceUtils.formatCurrency(newPayment)}</td>
                    <td class="text-center">
                      <span class="${paymentDifference < 0 ? 'text-success fw-bold' : 'text-danger fw-bold'}">
                        ${paymentDifference < 0 ? '' : '+'}${FinanceUtils.formatCurrency(Math.abs(paymentDifference))}
                        ${paymentDifference < 0 ? ' saved' : ' more'}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td><strong>Loan Term</strong></td>
                    <td class="text-center">${results.currentLoan.remainingYears} years</td>
                    <td class="text-center">${results.newLoan.loanTerm} years</td>
                    <td class="text-center">
                      <span class="${results.comparison.timeDifference > 0 ? 'text-danger fw-bold' : 'text-success fw-bold'}">
                        ${results.comparison.timeDifference > 0 ? '+' : ''}${Math.abs(results.comparison.timeDifference)} years
                        ${results.comparison.timeDifference > 0 ? ' longer' : ' shorter'}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td><strong>Total Interest</strong></td>
                    <td class="text-center">${FinanceUtils.formatCurrency(results.currentLoan.remainingInterest)}</td>
                    <td class="text-center">${FinanceUtils.formatCurrency(results.newLoan.totalInterest)}</td>
                    <td class="text-center">
                      <span class="${results.comparison.interestSavings > 0 ? 'text-success fw-bold' : 'text-danger fw-bold'}">
                        ${results.comparison.interestSavings > 0 ? '' : '+'}${FinanceUtils.formatCurrency(Math.abs(results.comparison.interestSavings))}
                        ${results.comparison.interestSavings > 0 ? ' saved' : ' more'}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td><strong>Total Cost of Loan</strong></td>
                    <td class="text-center">${FinanceUtils.formatCurrency(results.currentLoan.totalRemaining)}</td>
                    <td class="text-center">${FinanceUtils.formatCurrency(results.newLoan.totalAmount)}</td>
                    <td class="text-center">
                      <span class="${totalSavings > 0 ? 'text-success fw-bold' : 'text-danger fw-bold'}">
                        ${totalSavings > 0 ? '' : '+'}${FinanceUtils.formatCurrency(Math.abs(totalSavings))}
                        ${totalSavings > 0 ? ' saved' : ' more'}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="row g-4 mt-1 mb-4">
              <div class="col-12 col-lg-6">
                <h3 class="h6">Monthly Repayments</h3>
                <p class="small text-muted mb-2">What each loan costs you every month.</p>
                <div style="position: relative; height: 170px;">
                  <canvas id="repaymentChart" role="img"
                          aria-label="Bar chart comparing the monthly repayment of the current and refinanced loans"></canvas>
                </div>
              </div>
              <div class="col-12 col-lg-6">
                <h3 class="h6">Total Cost of the Loan</h3>
                <p class="small text-muted mb-2">The loan, plus the interest you pay on it.</p>
                <div style="position: relative; height: 190px;">
                  <canvas id="refinanceCostChart" role="img"
                          aria-label="Bar chart of the loan and its interest for the current and refinanced loans"></canvas>
                </div>
              </div>
            </div>
    `;

    if (results.comparison.interestSavings > 0) {
      html += `
            <div class="alert alert-success">
              <h6><i class="bi bi-check-circle"></i> Potential Benefits of Refinancing:</h6>
              <div class="row">
                <div class="col-12 col-lg-4">
                  <strong>Interest Savings:</strong><br/>
                  <span class="h5 text-success">${FinanceUtils.formatCurrency(results.comparison.interestSavings)}</span>
                </div>
                <div class="col-12 col-lg-4">
                  <strong>Payment Change:</strong><br/>
                  <span class="h5 ${paymentDifference < 0 ? 'text-success' : 'text-danger'}">
                    ${paymentDifference < 0 ? '-' : '+'}${FinanceUtils.formatCurrency(Math.abs(paymentDifference))}/${results.currentLoan.paymentFrequency === 'weekly' ? 'week' : 'month'}
                  </span>
                </div>
                <div class="col-12 col-lg-4">
                  <strong>Term Change:</strong><br/>
                  <span class="h5 ${results.comparison.timeDifference > 0 ? 'text-danger' : 'text-success'}">
                    ${results.comparison.timeDifference > 0 ? '+' : ''}${Math.abs(results.comparison.timeDifference)} years
                  </span>
                </div>
              </div>
            </div>
      `;
    } else {
      html += `
            <div class="alert alert-warning">
              <h6><i class="bi bi-exclamation-triangle"></i> Refinancing May Not Be Beneficial</h6>
              <p class="mb-0">
                Based on the provided information, refinancing may result in higher total interest costs.
                Consider the impact of refinancing fees and whether the new terms meet your financial goals.
              </p>
            </div>
      `;
    }

    html += `
          </div>
        </div>
      </div>
    `;

    this.resultsContainer.innerHTML = html;

    const c = FinanceCharts.colours;
    FinanceCharts.compareAmounts('repaymentChart', [
      { label: 'Current loan', value: results.currentLoan.monthlyPayment, colour: c.baseline },
      { label: 'Refinanced loan', value: results.newLoan.monthlyPayment, colour: c.alternative }
    ], 'Monthly repayment');
    FinanceCharts.totalCost('refinanceCostChart', [
      { label: 'Current loan', borrowed: results.outstandingAmount, interest: results.currentLoan.remainingInterest },
      { label: 'Refinanced loan', borrowed: results.outstandingAmount, interest: results.newLoan.totalInterest }
    ], 'Loan');
  }
}

// Initialize calculator on page load
document.addEventListener('DOMContentLoaded', () => {
  new RefinanceCalculator();
});
