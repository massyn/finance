/**
 * Buy vs Rent Calculator
 * Over the loan term, compares buying a home with renting and investing.
 * The buyer borrows the whole price: deposit, purchase duty and selling costs
 * are not modelled, and the page says so.
 */

class BuyVsRentCalculator {
  constructor() {
    this.form = document.getElementById('buyVsRentForm');
    this.section = document.getElementById('scenarioDetails');
    this.results = document.getElementById('results');
    this.frequency = document.getElementById('investmentFrequency');
    this.moneyFields = ['propertyPrice', 'councilRates', 'insurance', 'maintenance', 'weeklyRent', 'investmentAmount'];

    this.moneyFields.forEach(id => FinanceUtils.attachThousandsSeparator(document.getElementById(id)));
    FinanceUtils.bindCalculator(this.form, {
      calculate: () => this.calculate(),
      section: this.section,
      results: this.results,
      clear: () => { this.results.style.display = 'none'; }
    });
    this.frequency.addEventListener('change', () => {
      document.getElementById('investmentAmountLabel').textContent =
        `${this.frequency.value === 'weekly' ? 'Weekly' : 'Monthly'} Investment Amount ($) *`;
    });
    this.form.addEventListener('input', () => this.updateWeeklyCosts());
  }

  /** Current inputs. Blank optional fields count as zero; rates are fractions. */
  inputs() {
    const read = (id) => FinanceUtils.read(id, 0);
    const amount = read('investmentAmount');
    return {
      cpi: read('cpiRate') / 100,
      price: read('propertyPrice'),
      term: read('loanTerm'),
      rate: read('interestRate') / 100,
      ongoing: read('councilRates') + read('insurance') + read('maintenance'),
      growth: read('propertyGrowth') / 100,
      weeklyRent: read('weeklyRent'),
      rentIncrease: read('rentIncrease') / 100,
      weeklyInvestment: this.frequency.value === 'monthly' ? amount * 12 / 52 : amount,
      investmentIncrease: read('investmentIncrease') / 100,
      investmentReturn: read('investmentReturn') / 100
    };
  }

  updateWeeklyCosts() {
    const i = this.inputs();
    const money = (value) => FinanceUtils.formatCurrency(value);
    const monthly = i.price > 0 && i.term > 0
      ? LoanMaths.monthlyPayment(i.price, i.rate, Math.round(i.term * 12)) : 0;
    const weeklyMortgage = monthly * 12 / 52;
    const buying = weeklyMortgage + i.ongoing / 52;
    const set = (id, value) => { document.getElementById(id).textContent = money(value); };

    set('monthlyMortgage', monthly);
    set('weeklyMortgage', weeklyMortgage);
    set('buyingWeeklyCost', buying);
    set('weeklyRentDisplay', i.weeklyRent);
    set('weeklyInvestmentDisplay', i.weeklyInvestment);
    set('rentingWeeklyCost', i.weeklyRent + i.weeklyInvestment);

    const gap = buying - i.weeklyRent;
    document.getElementById('investmentHelper').textContent = gap > 0
      ? `To spend the same as the buyer (${money(buying)} a week), invest ${money(gap)} a week on top of rent.`
      : 'Rent alone is at least the buyer\'s weekly cost.';
  }

  validate() {
    return FinanceUtils.validate([
      { id: 'cpiRate', label: 'the inflation rate', optional: true, max: 100 },
      { id: 'propertyPrice', label: 'the property price', positive: true },
      { id: 'loanTerm', label: 'the loan term', positive: true, integer: true, max: 40 },
      { id: 'interestRate', label: 'the interest rate', max: 100 },
      { id: 'councilRates', label: 'council rates', optional: true },
      { id: 'insurance', label: 'insurance', optional: true },
      { id: 'maintenance', label: 'maintenance', optional: true },
      { id: 'propertyGrowth', label: 'property growth', optional: true, max: 100 },
      { id: 'weeklyRent', label: 'the weekly rent', positive: true },
      { id: 'rentIncrease', label: 'the rent increase', optional: true, max: 100 },
      { id: 'investmentAmount', label: 'the investment amount (0 if none)' },
      { id: 'investmentIncrease', label: 'the investment increase', optional: true, max: 100 },
      { id: 'investmentReturn', label: 'the investment return', optional: true, max: 100 }
    ]);
  }

  simulate(i) {
    const months = i.term * 12;
    const payment = LoanMaths.monthlyPayment(i.price, i.rate, months);
    const schedule = LoanMaths.amortise(i.price, i.rate, payment, months);
    const annualMortgage = payment * 12;

    let rent = i.weeklyRent * 52;
    let investment = i.weeklyInvestment * 52;
    let property = i.price;
    let portfolio = 0;
    let rentPaid = 0;
    let invested = 0;
    const rows = [];

    for (let year = 1; year <= i.term; year++) {
      property *= 1 + i.growth;
      rentPaid += rent;
      invested += investment;
      portfolio = (portfolio + investment) * (1 + i.investmentReturn);
      rows.push({
        year,
        buyerSpend: (annualMortgage + i.ongoing) * year,
        renterSpend: rentPaid + invested,
        property,
        portfolio,
        buyerMonthly: (annualMortgage + i.ongoing) / 12,
        renterMonthly: (rent + investment) / 12
      });
      rent *= 1 + i.rentIncrease;
      investment *= 1 + i.investmentIncrease;
    }

    const mortgagePaid = annualMortgage * i.term;
    const interest = LoanMaths.totalInterest(schedule);
    const ongoingPaid = i.ongoing * i.term;
    const buyerSpend = mortgagePaid + ongoingPaid;
    const renterSpend = rentPaid + invested;
    return {
      rows, property, portfolio, mortgagePaid, interest, ongoingPaid, rentPaid, invested,
      buyerSpend, renterSpend,
      buyerNet: property - buyerSpend,
      renterNet: portfolio - renterSpend,
      nextYearRent: rent
    };
  }

  /** Two-column comparison table with a heading for screen readers. */
  table(caption, rows) {
    const body = rows.map(([label, buying, renting, bold]) => `
          <tr class="${bold ? 'table-light fw-bold' : ''}">
            <th scope="row">${label}</th>
            <td class="text-end">${buying}</td>
            <td class="text-end">${renting}</td>
          </tr>`).join('');
    return `
      <h2 class="h5 mt-4">${caption}</h2>
      <div class="table-responsive">
        <table class="table">
          <thead class="table-success">
            <tr><th><span class="visually-hidden">Item</span></th><th class="text-end">Buying</th><th class="text-end">Renting</th></tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
      </div>`;
  }

  calculate() {
    if (!this.validate()) {
      return false;
    }

    const i = this.inputs();
    const r = this.simulate(i);
    this.updateWeeklyCosts();

    const money = (value) => FinanceUtils.formatCurrency(value);
    const buyingWins = r.buyerNet > r.renterNet;
    const advantage = Math.abs(r.buyerNet - r.renterNet);
    const deflate = Math.pow(1 + i.cpi, i.term);
    const afterYearRent = r.nextYearRent;

    document.getElementById('winnerBanner').innerHTML = `
      <div class="alert alert-success text-center">
        <h2 class="h4">${buyingWins ? 'Buying comes out ahead' : 'Renting comes out ahead'}</h2>
        <p class="display-6 fw-bold mb-1">${money(advantage)}</p>
        <p class="mb-0">better net position after ${i.term} years (${money(advantage / deflate)} in today's dollars)</p>
      </div>`;

    document.getElementById('summaryTables').innerHTML =
      this.table('Cash paid out', [
        ['Mortgage principal', money(i.price), 'n/a'],
        ['Mortgage interest', money(r.interest), 'n/a'],
        ['Rates, insurance, maintenance', money(r.ongoingPaid), 'n/a'],
        ['Rent', 'n/a', money(r.rentPaid)],
        ['Invested', 'n/a', money(r.invested)],
        [`Total paid over ${i.term} years`, money(r.buyerSpend), money(r.renterSpend), true]
      ]) +
      this.table(`Position after ${i.term} years`, [
        ['Property value', money(r.property), 'n/a'],
        ['Investment portfolio', 'n/a', money(r.portfolio)],
        ['Capital gain', money(r.property - i.price), money(r.portfolio - r.invested)],
        ['Net position (assets less total paid)', money(r.buyerNet), money(r.renterNet), true],
        [`Net position in today's dollars (${(i.cpi * 100).toFixed(1)}% inflation)`,
          money(r.buyerNet / deflate), money(r.renterNet / deflate)]
      ]) +
      this.table(`Housing cost in year ${i.term + 1}`, [
        ['Cost for the year', money(i.ongoing), money(afterYearRent)]
      ]);

    this.results.style.display = 'block';

    const c = FinanceCharts.colours;
    const years = r.rows.map(row => row.year);
    const pair = (buyer, renter) => [
      { label: 'Buying', colour: c.principal, data: r.rows.map(row => row[buyer]) },
      { label: 'Renting', colour: c.interest, data: r.rows.map(row => row[renter]) }
    ];
    FinanceCharts.lines('spendingChart', years, pair('buyerSpend', 'renterSpend'),
      'Line chart of total cash paid by the buyer and the renter by year');
    FinanceCharts.lines('wealthChart', years, pair('property', 'portfolio'),
      'Line chart of property value and investment portfolio value by year');
    FinanceCharts.lines('monthlyPaymentChart', years, pair('buyerMonthly', 'renterMonthly'),
      'Line chart of monthly outlay for the buyer and the renter by year');
    return true;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new BuyVsRentCalculator();
});
