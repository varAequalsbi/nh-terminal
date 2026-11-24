import { closeDatabase, database } from '../server/database/client.js';
import { databaseConfig } from '../server/database/config.js';
import { PostgresRepository } from '../server/database/postgres-repository.js';

const { environment, url } = databaseConfig();
const host = new URL(url).hostname;
if (!['test', 'local'].includes(environment) || !['localhost', '127.0.0.1', '[::1]'].includes(host))
  throw new Error('Sample quotes require a local development or test database.');

const [signalId, symbol, bid, ask] = process.argv.slice(2);
if (!signalId || !symbol || !bid || !ask)
  throw new Error('Usage: npm run signals:simulate -- <signal-id> <symbol> <bid> <ask>');

try {
  const repository = new PostgresRepository(database());
  const signal = await repository.signal(signalId);
  if (signal.symbol !== symbol.toUpperCase()) throw new Error('Symbol does not match the signal.');
  const changes = await repository.processSignalQuote(
    { symbol, bid: Number(bid), ask: Number(ask), observedAt: new Date() },
    { sampleSignalId: signalId }
  );
  const current = await repository.signal(signalId);
  console.log(JSON.stringify({ changed: changes.length > 0, signal: current }, null, 2));
} finally {
  await closeDatabase();
}
