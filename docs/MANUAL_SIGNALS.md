# Manual signal workflow

Admin and Owner can publish a Market, Limit, or Stop signal in **Signal → Team Expert → Add Signal**. Market signals start immediately at the entered reference price. Limit and Stop signals appear as **Waiting for entry**. After publication, the order type, entry, stop, targets, session, and expiry are locked.

Enter expiry in WIB. Leaving it blank sets expiry to the next midnight WIB. The local API checks for expiry every 15 seconds. Pending or running signals expire at the deadline, and expired signals do not count as settled wins or losses.

## Try a sample quote locally

1. Apply the database migration and run the local app.
2. As Admin, publish a **BUY Limit EURUSD** signal with entry `1.1000`, stop loss `1.0900`, and targets `1.1100` and `1.1200`. Choose an expiry in the future.
3. Open the signal and copy its Signal ID from the footer. In the project directory, run the commands below in order with that ID.

```powershell
npm run signals:simulate -- <signal-id> EURUSD 1.0998 1.1000
npm run signals:simulate -- <signal-id> EURUSD 1.1100 1.1102
npm run signals:simulate -- <signal-id> EURUSD 1.0900 1.0902
```

The first quote activates the signal. The second records TP1. The third stops the remaining half, producing a breakeven result. Refresh the list or wait for the open details to refresh. A signal that receives a sample quote is marked as sample data and excluded from dashboard performance totals.

Buy entries use ask and sell entries use bid. Exits use the opposite side. The entry and take profit levels supply the reference prices. Stop exits use the triggering quote. Multiple targets receive equal weight. These rules estimate signal outcomes without placing broker orders.

The price adapter will call `processSignalQuote` with trusted, ordered bid/ask quotes. Production still needs the live feed and a worker to ingest prices and run expiry jobs. The hosted preview supports the publish form and expiry with browser data. Sample quote commands use the local PostgreSQL app.
