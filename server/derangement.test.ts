import { describe, expect, it } from 'vitest';
import type { ExclusionPair } from '../shared/types';
import { computeDerangement, DerangementError } from './derangement';

function verifyDerangement(
  players: string[],
  assignment: Record<string, string>,
  exclusions: ExclusionPair[] = [],
) {
  const keys = Object.keys(assignment);
  expect(keys.sort()).toEqual([...players].sort());

  const receivers = Object.values(assignment);
  expect(new Set(receivers).size).toBe(players.length);
  expect(receivers.sort()).toEqual([...players].sort());

  const exclusionSet = new Set(
    exclusions.map((e) => `${e.giverId}->${e.excludedReceiverId}`),
  );

  for (const giver of players) {
    const receiver = assignment[giver];
    expect(receiver).not.toBe(giver);
    expect(exclusionSet.has(`${giver}->${receiver}`)).toBe(false);
  }
}

describe('computeDerangement', () => {
  it('throws if fewer than 3 participants', () => {
    expect(() => computeDerangement(['a', 'b'])).toThrow(DerangementError);
    expect(() => computeDerangement(['a'])).toThrow(DerangementError);
  });

  it('produces valid derangements for 3 participants across 500 trials', () => {
    const players = ['p1', 'p2', 'p3'];
    for (let i = 0; i < 500; i++) {
      const result = computeDerangement(players);
      verifyDerangement(players, result);
    }
  });

  it('produces valid derangements for 60 participants across 100 trials', () => {
    const players = Array.from({ length: 60 }, (_, i) => `player-${i + 1}`);
    for (let i = 0; i < 100; i++) {
      const result = computeDerangement(players);
      verifyDerangement(players, result);
    }
  });

  it('respects mutual and directed exclusions cleanly', () => {
    const players = ['alice', 'bob', 'carol', 'dave', 'eve', 'frank'];
    const exclusions: ExclusionPair[] = [
      { giverId: 'alice', excludedReceiverId: 'bob' },
      { giverId: 'bob', excludedReceiverId: 'alice' },
      { giverId: 'carol', excludedReceiverId: 'dave' },
      { giverId: 'eve', excludedReceiverId: 'frank' },
    ];
    for (let i = 0; i < 100; i++) {
      const result = computeDerangement(players, exclusions);
      verifyDerangement(players, result, exclusions);
    }
  });

  it('solves tightly constrained exclusion graphs via MRV backtracking', () => {
    // 4-node cycle where each person can only gift to exactly one specific neighbor
    const players = ['a', 'b', 'c', 'd'];
    const exclusions: ExclusionPair[] = [
      { giverId: 'a', excludedReceiverId: 'c' },
      { giverId: 'a', excludedReceiverId: 'd' },
      { giverId: 'b', excludedReceiverId: 'a' },
      { giverId: 'b', excludedReceiverId: 'd' },
      { giverId: 'c', excludedReceiverId: 'a' },
      { giverId: 'c', excludedReceiverId: 'b' },
      { giverId: 'd', excludedReceiverId: 'b' },
      { giverId: 'd', excludedReceiverId: 'c' },
    ];
    const result = computeDerangement(players, exclusions);
    verifyDerangement(players, result, exclusions);
    expect(result).toEqual({ a: 'b', b: 'c', c: 'd', d: 'a' });
  });

  it('throws DerangementError when exclusions make a valid pairing impossible', () => {
    const players = ['a', 'b', 'c'];
    const impossible: ExclusionPair[] = [
      { giverId: 'a', excludedReceiverId: 'b' },
      { giverId: 'a', excludedReceiverId: 'c' },
    ];
    expect(() => computeDerangement(players, impossible)).toThrow(DerangementError);
  });
});
