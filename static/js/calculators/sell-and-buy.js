/**
 * Sell and Buy Another Calculator
 * Calculate the financial impact of selling one property and buying another
 */

class SellAndBuyCalculator {
  constructor() {
    // Cache DOM elements
    this.sellingForm = document.getElementById('sellingForm');
    this.buyingForm = document.getElementById('buyingForm');
    this.inputs = {
      salePrice: document.getElementById('salePrice'),
      outstandingLoan: document.getElementById('outstandingLoan'),
      agentCommission: document.getElementById('agentCommission'),
      sellingConveyancerCosts: document.getElementById('sellingConveyancerCosts'),
      currentRepayment: document.getElementById('currentRepayment'),
      purchasePrice: document.getElementById('purchasePrice'),
      interestRate: document.getElementById('interestRate'),
      loanTerm: document.getElementById('loanTerm'),
      state: document.getElementById('state'),
      buyingConveyancerCosts: document.getElementById('buyingConveyancerCosts')
    };
    this.formSection = document.getElementById('propertyDetails');
    this.resultsContainer = document.getElementById('resultsContainer');
    this.moneyFields = ['salePrice', 'outstandingLoan', 'sellingConveyancerCosts', 'currentRepayment',
      'purchasePrice', 'buyingConveyancerCosts'];

    // Field IDs for URL sharing
    this.shareableFields = [
      'salePrice',
      'outstandingLoan',
      'agentCommission',
      'sellingConveyancerCosts',
      'currentRepayment',
      'purchasePrice',
      'interestRate',
      'loanTerm',
      'state',
      'buyingConveyancerCosts'
    ];

    this.attachEventListeners();
    FinanceUtils.setupShareButton(this.shareableFields, 'shareButton');

    // A shared link carries the values, so show its results straight away
    if (FinanceUtils.loadFromUrl(this.shareableFields)) {
      this.moneyFields.forEach(field => this.inputs[field].dispatchEvent(new Event('input')));
      this.buyingForm.requestSubmit();
    }
  }

  attachEventListeners() {
    FinanceUtils.bindCalculator(this.buyingForm, {
      calculate: () => this.calculate(),
      section: this.formSection,
      results: this.resultsContainer
    });
    // Enter in the selling column calculates too
    this.sellingForm.addEventListener('submit', (event) => event.preventDefault());
    this.sellingForm.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        this.buyingForm.requestSubmit();
      }
    });

    // Thousand-separate the money fields as the user types
    this.moneyFields.forEach(field => FinanceUtils.attachThousandsSeparator(this.inputs[field]));
  }

  validate() {
    return FinanceUtils.validate([
      { id: 'salePrice', label: 'the sale price', positive: true },
      { id: 'outstandingLoan', label: 'the outstanding loan (0 if none)' },
      { id: 'agentCommission', label: 'the agent commission', max: 100 },
      { id: 'sellingConveyancerCosts', label: 'the conveyancer costs', optional: true },
      { id: 'currentRepayment', label: 'the current repayment', optional: true },
      { id: 'purchasePrice', label: 'the purchase price', positive: true },
      { id: 'interestRate', label: 'the interest rate', max: 100 },
      { id: 'loanTerm', label: 'the loan term', positive: true, max: 50 },
      { id: 'buyingConveyancerCosts', label: 'the conveyancer costs', optional: true }
    ]);
  }

  /**
   * Transfer duty on an established home the buyer will live in, without first
   * home buyer concessions. Rates come from static/data/stamp-duty.json.
   */
  calculateStampDuty(price, state) {
    const rules = window.STAMP_DUTY.states[state];
    const brackets = rules.concession && price <= rules.concession.up_to
      ? rules.concession.brackets
      : rules.brackets;
    const bracket = brackets.reduce((match, b) => (price > b.over ? b : match), brackets[0]);
    // Most offices charge per $100 "or part of $100"
    const hundreds = (value) => Math.ceil(value / 100) * 100;

    if (bracket.quadratic) {
      const thousands = price / 1000;
      return bracket.quadratic * thousands * thousands + bracket.linear * thousands;
    }
    if (bracket.flat) return hundreds(price) * bracket.flat;
    return Math.max(rules.minimum || 0, bracket.base + hundreds(price - bracket.over) * bracket.rate);
  }

  calculate() {
    if (!this.validate()) {
      return false;
    }

    // Parse selling inputs
    const salePrice = FinanceUtils.parseAmount(this.inputs.salePrice.value);
    const outstandingLoan = FinanceUtils.parseAmount(this.inputs.outstandingLoan.value);
    const agentCommission = parseFloat(this.inputs.agentCommission.value) / 100;
    const sellingConveyancerCosts = FinanceUtils.parseAmount(this.inputs.sellingConveyancerCosts.value) || 0;
    const currentRepayment = FinanceUtils.parseAmount(this.inputs.currentRepayment.value) || 0;

    // Calculate selling costs
    const commissionAmount = salePrice * agentCommission;
    const totalSellingCosts = commissionAmount + sellingConveyancerCosts;
    const netFromSale = salePrice - commissionAmount - sellingConveyancerCosts - outstandingLoan;

    // Parse buying inputs
    const purchasePrice = FinanceUtils.parseAmount(this.inputs.purchasePrice.value);
    const interestRate = parseFloat(this.inputs.interestRate.value) / 100;
    const loanTerm = parseFloat(this.inputs.loanTerm.value);
    const state = this.inputs.state.value;
    const buyingConveyancerCosts = FinanceUtils.parseAmount(this.inputs.buyingConveyancerCosts.value) || 0;

    // Calculate buying costs
    const stampDuty = this.calculateStampDuty(purchasePrice, state);
    const transferFees = window.STAMP_DUTY.states[state].transfer_fee;
    const totalBuyingCosts = stampDuty + transferFees + buyingConveyancerCosts;

    // Calculate new loan amount
    const deposit = netFromSale;
    const newLoanAmount = Math.max(0, purchasePrice + totalBuyingCosts - deposit);

    // Calculate monthly payment
    const monthlyPayment = LoanMaths.monthlyPayment(newLoanAmount, interestRate, Math.round(loanTerm * 12));

    // Calculate deltas
    const loanDelta = newLoanAmount - outstandingLoan;
    const repaymentDelta = currentRepayment > 0 ? monthlyPayment - currentRepayment : null;

    // Display results
    this.displayResults({
      // Selling
      salePrice,
      commissionAmount,
      sellingConveyancerCosts,
      outstandingLoan,
      netFromSale,

      // Buying
      purchasePrice,
      stampDuty,
      transferFees,
      buyingConveyancerCosts,
      totalBuyingCosts,
      deposit,
      newLoanAmount,
      monthlyPayment,

      // Deltas
      loanDelta,
      repaymentDelta,
      currentRepayment,

      // Config
      state,
      interestRate,
      loanTerm
    });

    return true;
  }

  displayResults(results) {
    const loanIncreased = results.loanDelta > 0;
    const repaymentIncreased = results.repaymentDelta !== null && results.repaymentDelta > 0;

    let html = `
      <div class="card mt-4 border-primary shadow">
        <div class="card-body">
          <h2 class="card-title h5 text-primary mb-4"><i class="bi bi-clipboard-data" aria-hidden="true"></i> Quick snapshot</h2>

          <!-- Quick Summary Table -->
          <div class="table-responsive mb-4">
            <table class="table table-bordered">
              <thead class="table-light">
                <tr>
                  <th style="width: 30%">Item</th>
                  <th class="text-end" style="width: 23%">Current (Selling)</th>
                  <th class="text-end" style="width: 23%">New (Buying)</th>
                  <th class="text-end" style="width: 24%">Total Costs</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>Property Value</strong></td>
                  <td class="text-end">${FinanceUtils.formatCurrency(results.salePrice)}</td>
                  <td class="text-end">${FinanceUtils.formatCurrency(results.purchasePrice)}</td>
                  <td class="text-end ${results.purchasePrice > results.salePrice ? 'text-success' : 'text-danger'}">
                    ${results.purchasePrice > results.salePrice ? '+' : ''}${FinanceUtils.formatCurrency(results.purchasePrice - results.salePrice)}
                  </td>
                </tr>
                <tr class="table-warning">
                  <td><strong>Transaction Costs</strong></td>
                  <td class="text-end text-danger">
                    ${FinanceUtils.formatCurrency(results.commissionAmount + results.sellingConveyancerCosts)}
                    <br><small class="text-muted">Agent + Conveyancing</small>
                  </td>
                  <td class="text-end text-danger">
                    ${FinanceUtils.formatCurrency(results.totalBuyingCosts)}
                    <br><small class="text-muted">Stamp + Transfer + Conveyancing</small>
                  </td>
                  <td class="text-end text-danger fw-bold">
                    ${FinanceUtils.formatCurrency(results.commissionAmount + results.sellingConveyancerCosts + results.totalBuyingCosts)}
                  </td>
                </tr>
                <tr>
                  <td><strong>Loan Balance</strong></td>
                  <td class="text-end">${FinanceUtils.formatCurrency(results.outstandingLoan)}</td>
                  <td class="text-end">${FinanceUtils.formatCurrency(results.newLoanAmount)}</td>
                  <td class="text-end ${loanIncreased ? 'text-danger' : 'text-success'} fw-bold">
                    ${loanIncreased ? '+' : ''}${FinanceUtils.formatCurrency(results.loanDelta)}
                    ${loanIncreased ? '<i class="bi bi-arrow-up"></i>' : '<i class="bi bi-arrow-down"></i>'}
                  </td>
                </tr>
                ${results.repaymentDelta !== null ? `
                <tr>
                  <td><strong>Monthly Repayment</strong></td>
                  <td class="text-end">${FinanceUtils.formatCurrency(results.currentRepayment)}</td>
                  <td class="text-end">${FinanceUtils.formatCurrency(results.monthlyPayment)}</td>
                  <td class="text-end ${repaymentIncreased ? 'text-danger' : 'text-success'} fw-bold">
                    ${repaymentIncreased ? '+' : ''}${FinanceUtils.formatCurrency(results.repaymentDelta)}
                    ${repaymentIncreased ? '<i class="bi bi-arrow-up"></i>' : '<i class="bi bi-arrow-down"></i>'}
                  </td>
                </tr>
                ` : ''}
                <tr class="table-info">
                  <td><strong>Cash from Sale</strong></td>
                  <td class="text-end">-</td>
                  <td class="text-end" colspan="2"><strong>${FinanceUtils.formatCurrency(results.netFromSale)}</strong></td>
                </tr>
              </tbody>
            </table>
          </div>

          <hr class="my-4">
          <h2 class="h5 text-secondary mb-3"><i class="bi bi-file-earmark-text"></i> Detailed breakdown</h2>

          <!-- Selling Summary -->
          <div class="mb-4">
            <h3 class="h6 text-danger"><i class="bi bi-house-dash"></i> Sale proceeds</h3>
            <div class="table-responsive">
              <table class="table table-sm">
                <tbody>
                  <tr>
                    <td>Sale Price</td>
                    <td class="text-end fw-bold">${FinanceUtils.formatCurrency(results.salePrice)}</td>
                  </tr>
                  <tr>
                    <td>Agent Commission (${(results.commissionAmount / results.salePrice * 100).toFixed(2)}%)</td>
                    <td class="text-end text-danger">-${FinanceUtils.formatCurrency(results.commissionAmount)}</td>
                  </tr>
                  <tr>
                    <td>Conveyancer Costs</td>
                    <td class="text-end text-danger">-${FinanceUtils.formatCurrency(results.sellingConveyancerCosts)}</td>
                  </tr>
                  <tr>
                    <td>Outstanding Loan</td>
                    <td class="text-end text-danger">-${FinanceUtils.formatCurrency(results.outstandingLoan)}</td>
                  </tr>
                  <tr class="table-success">
                    <td><strong>Net Proceeds</strong></td>
                    <td class="text-end fw-bold">${FinanceUtils.formatCurrency(results.netFromSale)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Buying Summary -->
          <div class="mb-4">
            <h3 class="h6 text-success"><i class="bi bi-house-add"></i> New Purchase (${results.state})</h3>
            <div class="table-responsive">
              <table class="table table-sm">
                <tbody>
                  <tr>
                    <td>Purchase Price</td>
                    <td class="text-end fw-bold">${FinanceUtils.formatCurrency(results.purchasePrice)}</td>
                  </tr>
                  <tr>
                    <td>Stamp Duty (${results.state})</td>
                    <td class="text-end text-danger">+${FinanceUtils.formatCurrency(results.stampDuty)}</td>
                  </tr>
                  <tr>
                    <td>Transfer Fees</td>
                    <td class="text-end text-danger">+${FinanceUtils.formatCurrency(results.transferFees)}</td>
                  </tr>
                  <tr>
                    <td>Conveyancer Costs</td>
                    <td class="text-end text-danger">+${FinanceUtils.formatCurrency(results.buyingConveyancerCosts)}</td>
                  </tr>
                  <tr>
                    <td><strong>Total Cost</strong></td>
                    <td class="text-end fw-bold">${FinanceUtils.formatCurrency(results.purchasePrice + results.totalBuyingCosts)}</td>
                  </tr>
                  <tr class="table-info">
                    <td>Deposit (from sale proceeds)</td>
                    <td class="text-end text-success">-${FinanceUtils.formatCurrency(results.deposit)}</td>
                  </tr>
                  <tr class="table-warning">
                    <td><strong>New Loan Required</strong></td>
                    <td class="text-end fw-bold">${FinanceUtils.formatCurrency(results.newLoanAmount)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Loan Comparison -->
          <div class="mb-4">
            <h3 class="h6 text-primary"><i class="bi bi-arrow-left-right"></i> Loan comparison</h3>
            <div class="table-responsive">
              <table class="table table-striped">
                <thead>
                  <tr>
                    <th>Metric</th>
                    <th class="text-end">Previous</th>
                    <th class="text-end">New</th>
                    <th class="text-end">Change</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Loan Balance</strong></td>
                    <td class="text-end">${FinanceUtils.formatCurrency(results.outstandingLoan)}</td>
                    <td class="text-end">${FinanceUtils.formatCurrency(results.newLoanAmount)}</td>
                    <td class="text-end ${loanIncreased ? 'text-danger' : 'text-success'} fw-bold">
                      ${loanIncreased ? '+' : ''}${FinanceUtils.formatCurrency(results.loanDelta)}
                      ${loanIncreased ? '<i class="bi bi-arrow-up"></i>' : '<i class="bi bi-arrow-down"></i>'}
                    </td>
                  </tr>
    `;

    if (results.repaymentDelta !== null) {
      html += `
                  <tr>
                    <td><strong>Monthly Repayment</strong></td>
                    <td class="text-end">${FinanceUtils.formatCurrency(results.currentRepayment)}</td>
                    <td class="text-end">${FinanceUtils.formatCurrency(results.monthlyPayment)}</td>
                    <td class="text-end ${repaymentIncreased ? 'text-danger' : 'text-success'} fw-bold">
                      ${repaymentIncreased ? '+' : ''}${FinanceUtils.formatCurrency(results.repaymentDelta)}
                      ${repaymentIncreased ? '<i class="bi bi-arrow-up"></i>' : '<i class="bi bi-arrow-down"></i>'}
                    </td>
                  </tr>
      `;
    } else {
      html += `
                  <tr>
                    <td><strong>New Monthly Repayment</strong></td>
                    <td class="text-end" colspan="2">-</td>
                    <td class="text-end fw-bold">${FinanceUtils.formatCurrency(results.monthlyPayment)}</td>
                  </tr>
      `;
    }

    html += `
                </tbody>
              </table>
            </div>
          </div>

          <!-- Key Insights -->
          <div class="alert alert-info">
            <h3 class="h6 alert-heading"><i class="bi bi-info-circle" aria-hidden="true"></i> Key points</h3>
            <ul class="mb-0">
              <li>Your net proceeds from the sale are <strong>${FinanceUtils.formatCurrency(results.netFromSale)}</strong></li>
              <li>Your new loan will be <strong>${FinanceUtils.formatCurrency(results.newLoanAmount)}</strong> over ${results.loanTerm} years at ${(results.interestRate * 100).toFixed(2)}%</li>
              ${results.deposit >= (results.purchasePrice + results.totalBuyingCosts)
                ? '<li class="text-success">The sale covers the purchase, so no new loan is needed.</li>'
                : `<li>Monthly repayment will be <strong>${FinanceUtils.formatCurrency(results.monthlyPayment)}</strong></li>`
              }
              ${loanIncreased
                ? `<li>Your loan will increase by <strong>${FinanceUtils.formatCurrency(results.loanDelta)}</strong></li>`
                : `<li class="text-success">Your loan will decrease by <strong>${FinanceUtils.formatCurrency(Math.abs(results.loanDelta))}</strong></li>`
              }
              ${results.repaymentDelta !== null && repaymentIncreased
                ? `<li>Your monthly repayments will increase by <strong>${FinanceUtils.formatCurrency(results.repaymentDelta)}</strong></li>`
                : results.repaymentDelta !== null && !repaymentIncreased
                ? `<li class="text-success">Your monthly repayments will decrease by <strong>${FinanceUtils.formatCurrency(Math.abs(results.repaymentDelta))}</strong></li>`
                : ''
              }
            </ul>
          </div>

          <!-- Additional Costs Note -->
          <div class="alert alert-secondary">
            <small>
              <strong>Note:</strong> Stamp duty uses ${window.STAMP_DUTY.as_at} rates for an established home you will live in,
              without first home buyer or other concessions that need more detail. Transfer fees are a rough estimate.
              Building and pest inspections, removalists and loan application fees are not included.
            </small>
          </div>
        </div>
      </div>
    `;

    this.resultsContainer.innerHTML = html;
  }
}

// Initialize calculator on page load
document.addEventListener('DOMContentLoaded', () => {
  new SellAndBuyCalculator();
});
