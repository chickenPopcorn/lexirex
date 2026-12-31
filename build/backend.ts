/** A small stand-in for the database, for the offline preview and the browser tests. It keeps the same contract
    as talesaurus_sync, talesaurus_finish and talesaurus_practice. The SQL itself is tested in tests/. */
import type { Round } from '../src/practice';
import type { Fields, SyncReply, SyncRequest } from '../src/progress';

export interface Account {
  fields: Fields;
  receipts: string[];
  rounds: Record<string, Round & { day: string }>;
}
export const empty = (): Account => ({ fields: {}, receipts: [], rounds: {} });

export function sync(account: Account, { operation, changes = {} }: SyncRequest): SyncReply {
  const conflicts: Record<string, unknown> = {};
  if (operation && !account.receipts.includes(operation)) {
    for (const [key, { value, base }] of Object.entries(changes)) {
      const now = account.fields[key];
      if ((now?.id ?? null) === base) account.fields[key] = { value, id: operation };
      else if (key !== 'cursor' && now?.value !== value) conflicts[key] = value;
    }
    if (!Object.keys(conflicts).length) account.receipts.unshift(operation);
  }
  return { fields: structuredClone(account.fields), conflicts };
}

export function finish(account: Account, round: Round, today: string) {
  if (!round.results.length || !round.results.at(-1)?.correct)
    throw Error('Invalid practice results');
  account.rounds[round.session_id] ??= { ...round, day: round.day ?? today };
}

export function practice(account: Account): Record<string, [string, boolean, boolean][]> {
  const days = new Map<string, Map<string, [boolean, boolean]>>();
  for (const { game, day, results } of Object.values(account.rounds)) {
    if (game === 'spell') continue;
    for (const { sense, correct } of results) {
      if (!sense) continue;
      const word = days.get(sense) ?? new Map<string, [boolean, boolean]>();
      const [right, finished] = word.get(day) ?? [true, false];
      word.set(day, [right && correct, finished || game === 'match']);
      days.set(sense, word);
    }
  }
  return Object.fromEntries(
    [...days].map(([id, word]) => [
      id,
      [...word]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([day, [right, finished]]) => [day, right, finished]),
    ]),
  );
}
