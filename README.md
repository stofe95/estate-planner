# RRSP withdrawal planner

Open `index.html` in a modern browser. Enter your RRSP savings, current age, expected age at death, other annual taxable income, assumed annual investment return, and applicable marginal tax brackets, then select **Calculate plan**. The charts show the RRSP balance over time, tax rates, and how withdrawals are distributed across brackets. Inputs are saved only in the browser's local storage, when available; **Reset saved inputs** removes them. No data is sent to a server.

The comparison spreads withdrawals equally over each year from the current age through the expected age at death, inclusive, versus withdrawing the entire balance at death. The assumed return is constant, can be negative, and is applied to the RRSP before each year-end withdrawal, including in the year of death. A 0% return reproduces the no-growth model. The planned withdrawal exhausts the RRSP; it is not necessarily tax-optimal when growth is included. The chart shows balances after withdrawals, starting with the opening balance, not money already withdrawn. The comparison shows total withdrawals, incremental tax on RRSP withdrawals above the specified other income, and after-tax proceeds. It does not account for any return on withdrawn funds.

The default brackets are an **estimated 2026 federal plus Ontario** combined marginal-rate schedule. Edit them for your circumstances and verify the current tax year before relying on the result. The model excludes variable returns, inflation, credits, benefit clawbacks, RRIF minimum withdrawals, withholding, and changing income or tax rules. Returns are assumptions, not forecasts. It is not financial or tax advice; consult a qualified Canadian tax professional.

To run the calculation tests, use `npm test` with Node.js.
