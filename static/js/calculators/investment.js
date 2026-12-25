/**
 * Simple Investment Calculator
 * Calculates investment growth with compound interest
 */

class InvestmentCalculator {
  constructor() {
    // Cache DOM elements
    this.form = document.getElementById('investmentForm');
    this.inputs = {
      monthlyAmount: document.getElementById('monthlyAmount'),
      investmentYears: document.getElementById('investmentYears'),
      annualReturn: document.getElementById('annualReturn')
    };
    this.formSection = document.getElementById('investmentDetails');
    this.resultsContainer = document.getElementById('resultsContainer');

    // Attach event listeners
    this.attachEventListeners();
  }

  attachEventListeners() {
    FinanceUtils.bindCalculator(this.form, {
      calculate: () => this.calculate(),
      section: this.formSection,
      results: this.resultsContainer
    });

    // Thousand-separate the savings amount as the user types
    FinanceUtils.attachThousandsSeparator(this.inputs.monthlyAmount);
  }

  validate() {
    return FinanceUtils.validate([
      { id: 'monthlyAmount', label: 'the monthly amount', positive: true },
      { id: 'investmentYears', label: 'the number of years', positive: true, max: 80 },
      { id: 'annualReturn', label: 'the annual return', max: 100 }
    ]);
  }

  calculate() {
    if (!this.validate()) {
      return false;
    }

    // Parse input values
    const monthly = FinanceUtils.parseAmount(this.inputs.monthlyAmount.value);
    const years = parseFloat(this.inputs.investmentYears.value);
    const returnRate = parseFloat(this.inputs.annualReturn.value) / 100;
    const monthlyRate = returnRate / 12;
    const totalMonths = Math.round(years * 12);

    // Calculate total amount saved (principal)
    const totalSaved = monthly * totalMonths;

    // Simple return: each monthly deposit earns simple interest for the months it is invested
    const simpleReturn = monthly * (returnRate / 12) * totalMonths * (totalMonths + 1) / 2;
    const totalWithSimpleReturn = totalSaved + simpleReturn;

    // Compound return: future value of an annuity, FV = PMT * ((1 + r)^n - 1) / r
    const futureValue = monthlyRate === 0
      ? totalSaved
      : monthly * (Math.pow(1 + monthlyRate, totalMonths) - 1) / monthlyRate;
    const compoundReturn = futureValue - totalSaved;

    // Display results
    this.displayResults({
      monthlyAmount: monthly,
      years: years,
      returnRate: returnRate,
      totalSaved: Math.round(totalSaved),
      simpleReturn: Math.round(simpleReturn),
      totalWithSimpleReturn: Math.round(totalWithSimpleReturn),
      compoundReturn: Math.round(compoundReturn),
      futureValue: Math.round(futureValue),
      compoundAdvantage: Math.round(compoundReturn - simpleReturn)
    });

    return true;
  }

  displayResults(results) {
    const growthMultiplier = (results.futureValue / results.totalSaved).toFixed(1);

    let html = `
      <div class="mt-4">
        <div class="card">
          <div class="card-body">
            <div class="alert alert-info mb-3">
              <small>
                <strong>Important:</strong> This calculator provides estimates based on consistent monthly contributions
                and assumed annual returns. Actual returns vary, and past performance does not guarantee future results.
              </small>
            </div>

            <h2 class="h5">Investment Summary</h2>
            <div class="table-responsive">
              <table class="table table-striped">
                <thead class="table-success">
                  <tr>
                    <th>Investment Component</th>
                    <th>Details</th>
                    <th class="text-end">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Monthly Contribution</strong></td>
                    <td>Regular savings amount</td>
                    <td class="text-end">${FinanceUtils.formatCurrency(results.monthlyAmount)}</td>
                  </tr>
                  <tr>
                    <td><strong>Investment Period</strong></td>
                    <td>Total years of investing</td>
                    <td class="text-end">${results.years} years</td>
                  </tr>
                  <tr>
                    <td><strong>Expected Annual Return</strong></td>
                    <td>Assumed yearly growth rate</td>
                    <td class="text-end">${(results.returnRate * 100).toFixed(1)}%</td>
                  </tr>
                  <tr class="table-warning">
                    <td><strong>Total Amount Saved</strong></td>
                    <td>
                      Your total contributions (${results.years} years × ${FinanceUtils.formatCurrency(results.monthlyAmount)}/month × 12)
                    </td>
                    <td class="text-end">${FinanceUtils.formatCurrency(results.totalSaved)}</td>
                  </tr>
                  <tr>
                    <td><strong>Simple Return (No Compounding)</strong></td>
                    <td>Returns without compound interest</td>
                    <td class="text-end">${FinanceUtils.formatCurrency(results.simpleReturn)}</td>
                  </tr>
                  <tr>
                    <td><strong>Total with Simple Return</strong></td>
                    <td>Principal + Simple returns</td>
                    <td class="text-end">${FinanceUtils.formatCurrency(results.totalWithSimpleReturn)}</td>
                  </tr>
                  <tr class="table-success">
                    <td><strong>Compound Return</strong></td>
                    <td>Returns with monthly compounding</td>
                    <td class="text-end">${FinanceUtils.formatCurrency(results.compoundReturn)}</td>
                  </tr>
                  <tr class="table-success">
                    <td><strong>Total with Compound Interest</strong></td>
                    <td>Principal + Compound returns</td>
                    <td class="text-end"><strong>${FinanceUtils.formatCurrency(results.futureValue)}</strong></td>
                  </tr>
                  <tr class="table-primary">
                    <td><strong>Compound Interest Advantage</strong></td>
                    <td>Additional returns from compounding</td>
                    <td class="text-end"><strong>${FinanceUtils.formatCurrency(results.compoundAdvantage)}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="row mt-4">
              <div class="col-12 col-md-3">
                <div class="card border-warning">
                  <div class="card-body text-center">
                    <h3 class="card-title h6">Total Saved</h3>
                    <p class="h4">${FinanceUtils.formatCurrency(results.totalSaved)}</p>
                    <small class="text-muted">Your contributions</small>
                  </div>
                </div>
              </div>
              <div class="col-12 col-md-3">
                <div class="card border-info">
                  <div class="card-body text-center">
                    <h3 class="card-title h6">Simple Returns</h3>
                    <p class="h4">${FinanceUtils.formatCurrency(results.totalWithSimpleReturn)}</p>
                    <small class="text-muted">Without compounding</small>
                  </div>
                </div>
              </div>
              <div class="col-12 col-md-3">
                <div class="card border-success">
                  <div class="card-body text-center">
                    <h3 class="card-title h6">Compound Returns</h3>
                    <p class="h4 text-success">${FinanceUtils.formatCurrency(results.futureValue)}</p>
                    <small class="text-muted">With compounding</small>
                  </div>
                </div>
              </div>
              <div class="col-12 col-md-3">
                <div class="card border-primary">
                  <div class="card-body text-center">
                    <h3 class="card-title h6">Compound Advantage</h3>
                    <p class="h4 text-primary">${FinanceUtils.formatCurrency(results.compoundAdvantage)}</p>
                    <small class="text-muted">Extra from compounding</small>
                  </div>
                </div>
              </div>
            </div>

            <div class="alert alert-success mt-4">
              <h3 class="h6"><i class="bi bi-lightbulb" aria-hidden="true"></i> Key points</h3>
              <ul class="mb-0">
                <li>
                  <strong>Compounding:</strong> Over ${results.years} years, compound interest adds
                  ${FinanceUtils.formatCurrency(results.compoundAdvantage)} to your returns
                </li>
                <li>
                  <strong>Consistency matters:</strong> Regular ${FinanceUtils.formatCurrency(results.monthlyAmount)}/month
                  contributions grow to ${FinanceUtils.formatCurrency(results.futureValue)}
                </li>
                <li>
                  <strong>Growth multiplier:</strong> Your ${FinanceUtils.formatCurrency(results.totalSaved)} investment
                  grows to ${growthMultiplier}x its original value
                </li>
                <li>
                  <strong>Return assumed:</strong> ${(results.returnRate * 100).toFixed(1)}% a year, compounded monthly
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    `;

    this.resultsContainer.innerHTML = html;
  }
}

// Initialize calculator on page load
document.addEventListener('DOMContentLoaded', () => {
  new InvestmentCalculator();
});
