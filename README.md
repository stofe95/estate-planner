# RRSP withdrawal planner

Open `index.html` in a modern browser. Enter your RRSP savings, current age, expected age at death, other annual taxable income, and applicable marginal tax brackets, then select **Calculate plan**. The charts show the rates and how withdrawals are distributed across them. Inputs are saved only in the browser's local storage, when available; **Reset saved inputs** removes them. No data is sent to a server.

The comparison spreads withdrawals equally over each year from the current age through the expected age at death, inclusive, versus withdrawing the entire balance at death. Tax is the incremental tax on RRSP withdrawals above the specified other income. With fixed income and non-decreasing marginal rates, equal withdrawals minimize tax in this simplified model.

The default brackets are illustrative **2024 federal** rates, not current or combined rates. Edit them for your circumstances. The model excludes growth, inflation, provincial and territorial taxes, credits, benefit clawbacks, RRIF minimum withdrawals, withholding, and changing income or tax rules. It is not financial or tax advice; consult a qualified Canadian tax professional.

To run the calculation tests, use `npm test` with Node.js.
