import { ApiError } from '../api-error.js';

const transitions = Object.freeze({
  draft: new Set(['scheduled', 'published', 'cancelled']),
  scheduled: new Set(['published', 'cancelled', 'expired']),
  published: new Set(['running', 'cancelled', 'expired']),
  running: new Set(['target-hit', 'stopped', 'cancelled', 'expired', 'completed']),
  'target-hit': new Set(['target-hit', 'stopped', 'cancelled', 'completed']),
  stopped: new Set(),
  cancelled: new Set(),
  expired: new Set(),
  completed: new Set(),
});

export function requireSignalTransition(from, to) {
  if (from === to) return;
  if (!transitions[from]?.has(to))
    throw new ApiError(
      409,
      'INVALID_SIGNAL_TRANSITION',
      `Signal cannot move from ${from} to ${to}`
    );
}

export function calculatePips({ direction, entry, exitPrice, pipSize }) {
  if (![entry, exitPrice, pipSize].every(Number.isFinite) || pipSize <= 0)
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'A valid execution price is required to calculate pips'
    );
  const movement = direction === 'BUY' ? exitPrice - entry : entry - exitPrice;
  return Math.round((movement / pipSize) * 10) / 10;
}

export function signalOutcome(status, pips) {
  if (status === 'cancelled' || status === 'expired') return status;
  if (pips > 0) return 'win';
  if (pips < 0) return 'loss';
  return 'breakeven';
}

export function defaultSignalExpiry(now = new Date()) {
  const day = 86_400_000;
  const offset = 7 * 3_600_000;
  return new Date((Math.floor((now.getTime() + offset) / day) + 1) * day - offset);
}

export function evaluateSignalQuote(signal, targets, { bid, ask }) {
  const buy = signal.direction === 'BUY';
  const entryQuote = buy ? ask : bid;
  const exitQuote = buy ? bid : ask;
  const entryLevel = Number(signal.entry);
  const pending = signal.status === 'published';
  const limit = signal.entry_type === 'limit';
  const triggerReached = buy === limit ? entryQuote <= entryLevel : entryQuote >= entryLevel;
  if (pending && !triggerReached) return null;

  const entry = pending ? entryLevel : Number(signal.activation_price ?? signal.entry);
  const stopReached = buy
    ? exitQuote <= Number(signal.stop_loss)
    : exitQuote >= Number(signal.stop_loss);
  const newlyHit = stopReached
    ? []
    : targets.filter(
        ({ price, hit_at }) =>
          !hit_at && (buy ? exitQuote >= Number(price) : exitQuote <= Number(price))
      );
  const hitIds = new Set(newlyHit.map(({ id }) => id));
  const status = stopReached
    ? 'stopped'
    : targets.every(({ id, hit_at }) => hit_at || hitIds.has(id))
      ? 'completed'
      : 'running';
  const exits = targets.map((target) => {
    if (target.hit_at || hitIds.has(target.id)) return Number(target.price);
    return stopReached ? exitQuote : null;
  });
  const direction = buy ? 1 : -1;
  const movement = exits.reduce(
    (sum, exit) => sum + (exit === null ? 0 : (exit - entry) * direction),
    0
  );
  const pips = Math.round((movement / targets.length / Number(signal.pip_size)) * 10) / 10;
  return {
    entry,
    activated: pending,
    status,
    newlyHit,
    pips,
    exitPrice:
      status === 'running' ? null : exits.reduce((sum, price) => sum + price, 0) / exits.length,
  };
}
