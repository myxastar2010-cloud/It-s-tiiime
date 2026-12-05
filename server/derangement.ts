import crypto from 'node:crypto';
import type { ExclusionPair } from '../shared/types';

export class DerangementError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DerangementError';
  }
}

function cryptoShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Computes a cryptographically random Secret Santa derangement with optional
 * directed exclusion constraints (`giverId` cannot draw `excludedReceiverId`).
 *
 * Guarantees:
 *  - Every player gives to exactly one distinct player and receives from one.
 *  - No player ever draws themselves (`giver !== receiver`).
 *  - No exclusion constraint is violated.
 */
export function computeDerangement(
  playerIds: string[],
  exclusions: ExclusionPair[] = [],
): Record<string, string> {
  if (playerIds.length < 3) {
    throw new DerangementError('Для жеребьёвки нужно минимум 3 участника.');
  }

  const uniqueIds = Array.from(new Set(playerIds));
  if (uniqueIds.length !== playerIds.length) {
    throw new DerangementError('Обнаружены повторяющиеся идентификаторы участников.');
  }

  const n = uniqueIds.length;
  const blockedByGiver = new Map<string, Set<string>>();
  for (const id of uniqueIds) {
    blockedByGiver.set(id, new Set([id]));
  }

  for (const pair of exclusions) {
    const blocked = blockedByGiver.get(pair.giverId);
    if (blocked && blockedByGiver.has(pair.excludedReceiverId)) {
      blocked.add(pair.excludedReceiverId);
    }
  }

  const allowedReceivers = new Map<string, string[]>();
  const possibleGiverCount = new Map<string, number>();
  for (const id of uniqueIds) {
    possibleGiverCount.set(id, 0);
  }

  for (const giver of uniqueIds) {
    const blocked = blockedByGiver.get(giver)!;
    const allowed = uniqueIds.filter((candidate) => !blocked.has(candidate));
    if (allowed.length === 0) {
      throw new DerangementError(
        'Текущие исключения не оставляют допустимых получателей для одного из участников.',
      );
    }
    allowedReceivers.set(giver, allowed);
    for (const receiver of allowed) {
      possibleGiverCount.set(receiver, (possibleGiverCount.get(receiver) ?? 0) + 1);
    }
  }

  for (const id of uniqueIds) {
    if ((possibleGiverCount.get(id) ?? 0) === 0) {
      throw new DerangementError(
        'Текущие исключения не позволяют одному из участников получить подарок.',
      );
    }
  }

  // Phase 1: Fast cryptographically random Fisher-Yates rejection sampling.
  // Yields uniform derangements in O(n) for unconstrained or lightly constrained graphs.
  const maxShuffleAttempts = 400;
  for (let attempt = 0; attempt < maxShuffleAttempts; attempt++) {
    const receivers = cryptoShuffle(uniqueIds);
    let valid = true;
    for (let i = 0; i < n; i++) {
      const giver = uniqueIds[i];
      const receiver = receivers[i];
      if (blockedByGiver.get(giver)!.has(receiver)) {
        valid = false;
        break;
      }
    }
    if (valid) {
      const result: Record<string, string> = {};
      for (let i = 0; i < n; i++) {
        result[uniqueIds[i]] = receivers[i];
      }
      return result;
    }
  }

  // Phase 2: Randomized MRV (Minimum Remaining Values) backtracking search
  // for densely constrained exclusion graphs.
  const unassigned = new Set(uniqueIds);
  const usedReceivers = new Set<string>();
  const assignment: Record<string, string> = {};
  let visitedNodes = 0;
  const maxVisitedNodes = 25000;

  function pickNextGiver(): string | null {
    let bestGiver: string | null = null;
    let bestCount = Infinity;
    for (const giver of unassigned) {
      const candidates = allowedReceivers.get(giver)!;
      let count = 0;
      for (const c of candidates) {
        if (!usedReceivers.has(c)) count++;
      }
      if (count === 0) return giver; // immediate dead-end pruning
      if (count < bestCount) {
        bestCount = count;
        bestGiver = giver;
        if (count === 1) break;
      }
    }
    return bestGiver;
  }

  function backtrack(): boolean {
    if (unassigned.size === 0) return true;
    if (++visitedNodes > maxVisitedNodes) return false;

    const giver = pickNextGiver();
    if (!giver) return false;

    const candidates = cryptoShuffle(
      allowedReceivers.get(giver)!.filter((c) => !usedReceivers.has(c)),
    );
    if (candidates.length === 0) return false;

    unassigned.delete(giver);
    for (const candidate of candidates) {
      usedReceivers.add(candidate);
      assignment[giver] = candidate;
      if (backtrack()) return true;
      delete assignment[giver];
      usedReceivers.delete(candidate);
    }
    unassigned.add(giver);
    return false;
  }

  if (backtrack()) {
    return assignment;
  }

  throw new DerangementError(
    'Невозможно составить пары с выбранными исключениями. Уменьшите число ограничений.',
  );
}
