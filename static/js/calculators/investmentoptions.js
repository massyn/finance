/**
 * Investment Options Calculator
 * Compares different investment strategies (mattress, savings, ETFs, super)
 */

class InvestmentOptionsCalculator {
    constructor() {
        // Cache DOM elements
        this.form = document.getElementById('investmentOptionsForm');
        this.inputs = {
            investmentAmount: document.getElementById('investmentAmount'),
            investmentFrequency: document.getElementById('investmentFrequency'),
            investmentYears: document.getElementById('investmentYears'),
            savingsRate: document.getElementById('savingsRate'),
            etfRate: document.getElementById('etfRate'),
            superRate: document.getElementById('superRate'),
            marginalTaxRate: document.getElementById('marginalTaxRate')
        };
        this.resultsContainer = document.getElementById('results');

        this.formSection = document.getElementById('investmentOptionsDetails');

        this.attachEventListeners();
    }

    attachEventListeners() {
        FinanceUtils.bindCalculator(this.form, {
            calculate: () => this.calculate(),
            section: this.formSection,
            results: this.resultsContainer,
            clear: () => { this.resultsContainer.style.display = 'none'; }
        });

        // Thousand-separate the investment amount as the user types
        FinanceUtils.attachThousandsSeparator(this.inputs.investmentAmount);
    }

    validate() {
        return FinanceUtils.validate([
            { id: 'investmentAmount', label: 'the investment amount', positive: true },
            { id: 'investmentYears', label: 'the number of years', positive: true, integer: true, max: 80 },
            { id: 'savingsRate', label: 'the savings rate', max: 100 },
            { id: 'etfRate', label: 'the ETF return', max: 100 },
            { id: 'superRate', label: 'the super return', max: 100 },
            { id: 'marginalTaxRate', label: 'your tax rate', max: 100 }
        ]);
    }

    calculate() {
        if (!this.validate()) {
            return false;
        }

        // Parse input values
        const amount = FinanceUtils.parseAmount(this.inputs.investmentAmount.value);
        const frequency = this.inputs.investmentFrequency.value;
        const years = parseFloat(this.inputs.investmentYears.value);

        // Parse parameter values
        const savingsRate = parseFloat(this.inputs.savingsRate.value) / 100;
        const etfRate = parseFloat(this.inputs.etfRate.value) / 100;
        const superRate = parseFloat(this.inputs.superRate.value) / 100;
        const marginalTaxRate = parseFloat(this.inputs.marginalTaxRate.value) / 100;

        // Build investment types with user parameters
        const investmentTypes = [
            {
                name: 'Under a Mattress',
                rate: 0,
                taxRate: 0,
                description: 'No investment returns',
                color: FinanceCharts.colours.baseline
            },
            {
                name: 'Savings Account',
                rate: savingsRate,
                taxRate: marginalTaxRate,
                description: `${(savingsRate * 100).toFixed(1)}% p.a. (interest taxed at ${(marginalTaxRate * 100).toFixed(1)}%)`,
                color: FinanceCharts.colours.principal
            },
            {
                name: 'ETFs',
                rate: etfRate,
                taxRate: marginalTaxRate * 0.5, // 50% CGT discount
                taxAtSale: true,
                description: `${(etfRate * 100).toFixed(1)}% p.a. (capital gains tax of ${(marginalTaxRate * 50).toFixed(1)}% when sold)`,
                color: FinanceCharts.colours.interest
            },
            {
                name: 'Superannuation',
                rate: superRate,
                taxRate: 0.15, // Super earnings taxed at 15%
                description: `${(superRate * 100).toFixed(1)}% p.a. (earnings taxed at 15%)`,
                color: FinanceCharts.colours.alternative
            }
        ];

        // Calculate monthly contribution (all calculations use monthly)
        const monthlyContribution = frequency === 'weekly' ? (amount * 52 / 12) : amount;
        const totalMonths = years * 12;
        const totalSaved = monthlyContribution * totalMonths;

        // Calculate results for each investment type (with yearly breakdown)
        const results = investmentTypes.map(type => {
            const yearlyData = this.calculateYearlyGrowth(monthlyContribution, type.rate, type.taxRate, years, type.taxAtSale);
            const finalValue = yearlyData[yearlyData.length - 1].balance;
            const returns = finalValue - totalSaved;
            const taxPaid = yearlyData[yearlyData.length - 1].totalTaxPaid;

            return {
                name: type.name,
                rate: type.rate,
                taxRate: type.taxRate,
                description: type.description,
                color: type.color,
                totalSaved: totalSaved,
                returns: returns,
                finalValue: finalValue,
                taxPaid: taxPaid,
                yearlyData: yearlyData
            };
        });

        // Find best option (excluding mattress)
        const investmentOptions = results.slice(1); // Skip mattress
        const bestOption = investmentOptions.reduce((best, current) =>
            current.finalValue > best.finalValue ? current : best
        );

        // Calculate maximum gain vs mattress
        const mattressValue = results[0].finalValue;
        const maxGain = bestOption.finalValue - mattressValue;

        // Display results
        this.displayResults(results, bestOption, maxGain, {
            amount,
            frequency,
            years,
            totalSaved
        });

        return true;
    }

    /**
     * Year by year balances. Interest and super earnings are taxed each year.
     * With taxAtSale, nothing is taxed until sold, and each year shows what
     * would be left after selling then.
     */
    calculateYearlyGrowth(monthlyContribution, annualRate, taxRate, years, taxAtSale = false) {
        const monthlyRate = annualRate / 12;
        const yearlyData = [{ year: 0, contributions: 0, balance: 0, totalTaxPaid: 0 }];
        let balance = 0;
        let contributions = 0;
        let totalTaxPaid = 0;

        for (let year = 1; year <= years; year++) {
            const yearStartBalance = balance;
            for (let month = 1; month <= 12; month++) {
                contributions += monthlyContribution;
                balance = (balance + monthlyContribution) * (1 + monthlyRate);
            }

            if (!taxAtSale) {
                const earned = balance - yearStartBalance - monthlyContribution * 12;
                const yearTax = Math.max(0, earned * taxRate);
                balance -= yearTax;
                totalTaxPaid += yearTax;
            }
            const saleTax = taxAtSale ? Math.max(0, (balance - contributions) * taxRate) : 0;

            yearlyData.push({
                year,
                contributions,
                balance: balance - saleTax,
                totalTaxPaid: totalTaxPaid + saleTax
            });
        }

        return yearlyData;
    }

    displayResults(results, bestOption, maxGain, inputs) {
        // Update summary text
        const frequencyText = inputs.frequency === 'weekly' ? 'week' : 'month';
        document.getElementById('summaryText').textContent =
            `Investing ${FinanceUtils.formatCurrency(inputs.amount)} per ${frequencyText} for ${inputs.years} years`;

        // Build comparison table
        const mattressValue = results[0].finalValue;
        let tableHtml = '';

        results.forEach(result => {
            const differenceVsMattress = result.finalValue - mattressValue;
            const isMattress = result.name === 'Under a Mattress';
            const isBest = result.name === bestOption.name;
            const isSuper = result.name === 'Superannuation';
            const rowClass = isBest ? 'table-success' : '';

            tableHtml += `
                <tr class="${rowClass}">
                    <td>
                        <strong>${result.name}</strong>
                        ${isBest ? '<span class="badge bg-success ms-2">Highest</span>' : ''}
                        ${isSuper ? '<br><small class="text-warning-emphasis"><i class="bi bi-exclamation-triangle" aria-hidden="true"></i> Subject to contribution limits and access restrictions</small>' : ''}
                        <br><small class="text-muted">${result.description}</small>
                    </td>
                    <td class="d-none d-md-table-cell">${result.rate === 0 ? '0%' : (result.rate * 100).toFixed(1) + '% p.a.'}</td>
                    <td class="text-end d-none d-md-table-cell ${result.returns > 0 ? 'text-success' : ''}">
                        ${result.returns > 0 ? '+' : ''}${FinanceUtils.formatCurrency(result.returns)}
                    </td>
                    <td class="text-end d-none d-md-table-cell ${result.taxPaid > 0 ? 'text-danger' : 'text-muted'}">
                        ${result.taxPaid > 0 ? '-' : ''}${FinanceUtils.formatCurrency(result.taxPaid)}
                    </td>
                    <td class="text-end"><strong>${FinanceUtils.formatCurrency(result.finalValue)}</strong></td>
                    <td class="text-end ${differenceVsMattress > 0 ? 'text-success fw-bold' : 'text-muted'}">
                        ${isMattress ? 'n/a' : '+' + FinanceUtils.formatCurrency(differenceVsMattress)}
                    </td>
                </tr>
            `;
        });

        document.getElementById('comparisonBody').innerHTML = tableHtml;

        // Update best option cards
        document.getElementById('bestOption').textContent = bestOption.name;
        document.getElementById('bestValue').textContent =
            `Final value: ${FinanceUtils.formatCurrency(bestOption.finalValue)}`;
        document.getElementById('maxGain').textContent =
            FinanceUtils.formatCurrency(maxGain);

        // Show results
        this.resultsContainer.style.display = 'block';

        // Draw charts
        this.drawCharts(results, inputs.years);
    }

    drawCharts(results, years) {
        const colours = FinanceCharts.colours;
        const labels = Array.from({ length: years + 1 }, (_, year) => year);

        FinanceCharts.compareAmounts('comparisonBarChart',
            results.map(r => ({ label: r.name, value: r.finalValue, colour: r.color })), 'Final value after tax');

        FinanceCharts.lines('summaryChart', labels,
            results.map(r => ({ label: r.name, colour: r.color, data: r.yearlyData.map(d => d.balance) })),
            'Line chart of the value of each investment option by year. The figures are in the comparison table.');

        const container = document.getElementById('individualChartsContainer');
        container.innerHTML = results.map((result, index) => `
            <div class="col-md-6 mb-4">
                <div class="card">
                    <div class="card-body">
                        <h3 class="card-title h6">${result.name}</h3>
                        <div style="position: relative; height: 250px;"><canvas id="individualChart${index}"></canvas></div>
                    </div>
                </div>
            </div>`).join('');

        results.forEach((result, index) => {
            FinanceCharts.lines(`individualChart${index}`, labels, [
                { label: 'Contributions', colour: colours.principal, data: result.yearlyData.map(d => d.contributions) },
                { label: 'Total value', colour: colours.interest, data: result.yearlyData.map(d => d.balance) }
            ], `Line chart of contributions and total value by year for ${result.name}`);
        });

        FinanceCharts.describe('comparisonBarChart', 'Bar chart of each option\'s final value after tax');
    }
}

// Initialize calculator on page load
document.addEventListener('DOMContentLoaded', () => {
    new InvestmentOptionsCalculator();
});
