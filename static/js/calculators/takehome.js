/**
 * Take Home Pay Calculator
 * Calculates take-home pay based on Australian tax rates
 */

class TakeHomeCalculator {
  constructor() {
    // Cache DOM elements
    this.form = document.getElementById('takeHomeForm');
    this.inputs = {
      annualSalary: document.getElementById('annualSalary'),
      includesSuper: document.getElementById('includesSuper'),
      medicareLevy: document.getElementById('medicareLevy'),
      salarySacrifice: document.getElementById('salarySacrifice'),
      taxYear: document.getElementById('taxYear')
    };
    this.formSection = document.getElementById('salaryDetails');
    this.resultsContainer = document.getElementById('resultsContainer');
    this.taxData = window.TAX_DATA;

    this.selectCurrentTaxYear();

    // Attach event listeners
    this.attachEventListeners();
  }

  /**
   * Default the tax year to the current Australian financial year
   * (1 July - 30 June), e.g. "2026-27". Done in the browser rather than at
   * build time so the default stays right without a rebuild. If the current
   * year has no rates yet, the dropdown keeps its first (latest) option.
   */
  selectCurrentTaxYear() {
    const today = new Date();
    const startYear = today.getMonth() >= 6 ? today.getFullYear() : today.getFullYear() - 1;
    const current = `${startYear}-${String(startYear + 1).slice(-2)}`;
    if (this.taxData.rates[current]) {
      this.inputs.taxYear.value = current;
    }
  }

  attachEventListeners() {
    FinanceUtils.bindCalculator(this.form, {
      calculate: () => this.calculate(),
      section: this.formSection,
      results: this.resultsContainer
    });

    // Thousand-separate the salary as the user types
    FinanceUtils.attachThousandsSeparator(this.inputs.annualSalary);
  }

  getSalary() {
    return FinanceUtils.parseAmount(this.inputs.annualSalary.value);
  }

  validate() {
    return FinanceUtils.validate([
      { id: 'annualSalary', label: 'the annual salary', positive: true },
      { id: 'salarySacrifice', label: 'the salary sacrifice', optional: true, max: 100 }
    ]);
  }

  /**
   * Income tax on an amount for one year's brackets. The bracket is chosen by
   * its "over" threshold (the highest one the income exceeds), so incomes that
   * fall between one bracket's to_range and the next's from_range, such as
   * fractional dollars, still land in the right bracket.
   */
  incomeTax(income, brackets) {
    const bracket = brackets.reduce((match, b) => (income > b.over ? b : match), brackets[0]);
    return { tax: bracket.base + Math.max(0, income - bracket.over) * bracket.c, bracket };
  }

  /** Low income tax offset: reduces income tax (not the Medicare levy) to no less than zero. */
  lowIncomeOffset(income) {
    const o = this.taxData.lito;
    if (income <= o.first_threshold) return o.maximum;
    if (income <= o.second_threshold) return o.maximum - (income - o.first_threshold) * o.first_taper;
    return Math.max(0, o.second_amount - (income - o.second_threshold) * o.second_taper);
  }

  /** Medicare levy, with nil and phase-in for low incomes (single person). */
  medicareLevy(income, year) {
    const excess = Math.max(0, income - year.medicare_threshold);
    return Math.min(income * year.medicare_levy, excess * year.medicare_phase_in);
  }

  /**
   * Personal tax on a base salary after sacrificing part of it. Contributions
   * over the concessional cap are taxed as income, less a 15% offset.
   */
  assess(baseSalary, sacrifice, employerSuper, taxYear, payMedicareLevy) {
    const year = this.taxData.lookup[taxYear];
    const contributionsRate = this.taxData.super_tax.contributions;
    const excess = Math.max(0, employerSuper + sacrifice - year.concessional_cap);
    const taxableIncome = baseSalary - sacrifice + excess;

    const gross = this.incomeTax(taxableIncome, this.taxData.rates[taxYear]);
    const lowIncomeOffset = Math.min(gross.tax, this.lowIncomeOffset(taxableIncome));
    const excessOffset = Math.min(gross.tax - lowIncomeOffset, excess * contributionsRate);
    const incomeTax = gross.tax - lowIncomeOffset - excessOffset;
    const medicare = payMedicareLevy ? this.medicareLevy(taxableIncome, year) : 0;

    const concessional = employerSuper + sacrifice - excess;
    const over = taxableIncome + concessional - this.taxData.super_tax.division_293_threshold;
    const division293 = Math.max(0, Math.min(over, concessional)) * this.taxData.super_tax.division_293;

    return {
      bracket: gross.bracket, incomeTax, lowIncomeOffset, medicare, excess, division293,
      takeHome: baseSalary - sacrifice - incomeTax - medicare,
      // What reaches the fund after contributions tax
      superAdded: (employerSuper + sacrifice) * (1 - contributionsRate)
    };
  }

  calculate() {
    if (!this.validate()) {
      return false;
    }

    const salary = this.getSalary();
    const sacrificePercent = FinanceUtils.read('salarySacrifice', 0);
    const taxYear = this.inputs.taxYear.value;
    const includesSuper = this.inputs.includesSuper.value === 'yes';
    const payMedicareLevy = this.inputs.medicareLevy.value === 'yes';
    const year = this.taxData.lookup[taxYear];

    // A salary that includes super is the package; one that excludes it is the base pay.
    const baseSalary = includesSuper ? salary / (1 + year.super) : salary;
    const superAmount = baseSalary * year.super;
    const sacrificeAmount = baseSalary * (sacrificePercent / 100);

    const actual = this.assess(baseSalary, sacrificeAmount, superAmount, taxYear, payMedicareLevy);
    const without = this.assess(baseSalary, 0, superAmount, taxYear, payMedicareLevy);

    // Values are passed unrounded; formatCurrency rounds for display so the
    // periodic tabs are derived from exact annual figures.
    this.displayResults({
      ...actual,
      baseSalary,
      salaryPackage: baseSalary + superAmount,
      superRate: year.super,
      superAmount,
      sacrificePercent,
      sacrificeAmount,
      medicareRate: year.medicare_levy,
      concessionalCap: year.concessional_cap,
      taxSaved: (without.incomeTax + without.medicare) - (actual.incomeTax + actual.medicare),
      takeHomeReduction: without.takeHome - actual.takeHome,
      extraSuper: actual.superAdded - without.superAdded,
      totalSuper: actual.superAdded,
      taxYear
    });

    return true;
  }

  displayResults(results) {
    const pct = (rate) => `${parseFloat((rate * 100).toFixed(2))}%`;

    // Super is split out of the package under Income; everything else
    // reduces base salary to take-home pay.
    const expenses = [];
    if (results.sacrificeAmount > 0) {
      expenses.push([`Salary sacrifice (${pct(results.sacrificePercent / 100)})`, results.sacrificeAmount]);
    }
    const offset = results.lowIncomeOffset > 0
      ? `, after ${FinanceUtils.formatCurrency(results.lowIncomeOffset)} low income offset` : '';
    expenses.push([`Income tax (${pct(results.bracket.c)} marginal rate${offset})`, results.incomeTax]);
    if (results.medicare > 0) {
      expenses.push([`Medicare levy (up to ${pct(results.medicareRate)})`, results.medicare]);
    }
    const totalExpenses = expenses.reduce((sum, [, amount]) => sum + amount, 0);

    // A ledger per tab, scaled from annual figures: itemised amounts sit in the
    // middle column, totals in the right, so base salary - total expenses = take-home.
    const breakdownTable = (divisor) => {
      const money = (annual) => FinanceUtils.formatCurrency(annual / divisor);
      const bold = (text) => `<strong>${text}</strong>`;
      const section = (title) => `
                  <tr class="table-light">
                    <th colspan="3" class="text-uppercase small text-muted">${title}</th>
                  </tr>`;
      const item = (label, annual) => `
                  <tr>
                    <td class="ps-4">${label}</td>
                    <td class="text-end">${money(annual)}</td>
                    <td></td>
                  </tr>`;
      const total = (label, annual, rowClass = '') => `
                  <tr class="${rowClass}">
                    <td>${bold(label)}</td>
                    <td></td>
                    <td class="text-end">${bold(money(annual))}</td>
                  </tr>`;

      return `
              <div class="table-responsive">
                <table class="table mb-0">
                  <thead class="table-success">
                    <tr><th>Component</th><th></th><th class="text-end">Amount</th></tr>
                  </thead>
                  <tbody>
                    ${section('Income')}
                    ${total('Salary package', results.salaryPackage)}
                    ${item(`Super (${pct(results.superRate)})`, results.superAmount)}
                    ${total('Base salary', results.baseSalary)}
                    ${section('Expenses')}
                    ${expenses.map(([label, amount]) => item(label, amount)).join('')}
                    ${total('Total expenses', totalExpenses)}
                    ${section('Net')}
                    ${total('Take-home pay', results.takeHome, 'table-success')}
                  </tbody>
                </table>
              </div>`;
    };

    const tabs = [
      { id: 'breakdown-annual', label: 'Annual', divisor: 1 },
      { id: 'breakdown-monthly', label: 'Monthly', divisor: 12 },
      { id: 'breakdown-weekly', label: 'Weekly', divisor: 52 }
    ];

    let html = `
      <div class="mt-4">
        <div class="card">
          <div class="card-body">
            <div class="alert alert-info mb-3">
              <small>
                <strong>Important:</strong> Estimate for a single resident in ${results.taxYear}. It applies the low income
                tax offset and Medicare levy reduction, but not the Medicare levy surcharge, study loan repayments,
                deductions or other offsets.
              </small>
            </div>

            <h2 class="h5">Take Home Pay Breakdown</h2>
            <ul class="nav nav-tabs" role="tablist">
              ${tabs.map((tab, i) => `
              <li class="nav-item" role="presentation">
                <button class="nav-link${i === 0 ? ' active' : ''}" id="${tab.id}-tab" data-bs-toggle="tab"
                        data-bs-target="#${tab.id}" type="button" role="tab" aria-controls="${tab.id}"
                        aria-selected="${i === 0}">${tab.label}</button>
              </li>`).join('')}
            </ul>
            <div class="tab-content border border-top-0 rounded-bottom p-2 mb-3">
              ${tabs.map((tab, i) => `
              <div class="tab-pane fade${i === 0 ? ' show active' : ''}" id="${tab.id}" role="tabpanel"
                   aria-labelledby="${tab.id}-tab">
                ${breakdownTable(tab.divisor)}
              </div>`).join('')}
            </div>
    `;

    if (results.sacrificeAmount > 0) {
      const money = (value) => FinanceUtils.formatCurrency(value);
      html += `
            <div class="alert alert-success mt-3">
              <h3 class="h6 alert-heading">Salary sacrifice impact</h3>
              <div class="row">
                <div class="col-12 col-md-4"><strong>Income tax and levy saved:</strong> ${money(results.taxSaved)}</div>
                <div class="col-12 col-md-4"><strong>Take-home pay falls by:</strong> ${money(results.takeHomeReduction)}</div>
                <div class="col-12 col-md-4"><strong>Extra super after 15% tax:</strong> ${money(results.extraSuper)}</div>
              </div>
              <hr>
              <small>Total added to your fund this year, after contributions tax: ${money(results.totalSuper)}.</small>
            </div>
      `;
    }
    if (results.excess > 0) {
      html += `
            <div class="alert alert-warning">Contributions are ${FinanceUtils.formatCurrency(results.excess)} over the
              ${FinanceUtils.formatCurrency(results.concessionalCap)} concessional cap. The excess is taxed here as income,
              less a 15% offset. Unused caps from earlier years are not considered.</div>
      `;
    }
    if (results.division293 > 0) {
      html += `
            <div class="alert alert-warning">Division 293 tax of about ${FinanceUtils.formatCurrency(results.division293)}
              also applies to your super contributions. The ATO bills it separately, so it is not taken from the pay above.</div>
      `;
    }

    html += `
          </div>
        </div>
      </div>
    `;

    this.resultsContainer.innerHTML = html;
  }
}

// Initialize calculator on page load
document.addEventListener('DOMContentLoaded', () => {
  new TakeHomeCalculator();
});
