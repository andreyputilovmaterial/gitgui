import { describe, it, expect } from 'vitest';

import {
  canBeComparedLeft,
  canBeComparedRight,
  isComparable,
  hasStagedChanges,
  countComparableEntries,
} from './compare_rules.js';

describe('compare_rules', () => {
  it('excludes worktree and index from the left side, worktree from the right side', () => {
    expect(canBeComparedLeft('worktree')).toBe(false);
    expect(canBeComparedLeft('index')).toBe(false);
    expect(canBeComparedLeft('abc123')).toBe(true);

    expect(canBeComparedRight('worktree')).toBe(false);
    expect(canBeComparedRight('index')).toBe(true);
    expect(canBeComparedRight('abc123')).toBe(true);
  });

  it('treats an entry as comparable when it can be either side', () => {
    expect(isComparable('worktree')).toBe(false);
    expect(isComparable('index')).toBe(true);
    expect(isComparable('abc123')).toBe(true);
  });

  it('detects staged changes from the status cache', () => {
    expect(hasStagedChanges(undefined)).toBe(false);
    expect(hasStagedChanges({})).toBe(false);
    expect(hasStagedChanges({ status: [] })).toBe(false);
    expect(hasStagedChanges({ status: [{ index: '.', worktree: 'M' }] })).toBe(false);
    expect(hasStagedChanges({ status: [{ index: 'M', worktree: '.' }] })).toBe(true);
  });

  it('counts comparable entries for the full history list', () => {
    const commits = [{ hash: 'a' }, { hash: 'b' }];

    // No commits and nothing staged: only "worktree" shows, which is not comparable.
    expect(countComparableEntries([], {})).toBe(0);

    // No commits but something staged: "worktree" + "index"; only "index" is comparable.
    expect(countComparableEntries([], { status: [{ index: 'M', worktree: '.' }] })).toBe(1);

    // Two real commits are comparable even without anything staged.
    expect(countComparableEntries(commits, {})).toBe(2);

    // One commit plus a staged index entry -> two comparable entries.
    expect(countComparableEntries([{ hash: 'a' }], { status: [{ index: 'M', worktree: '.' }] })).toBe(2);
  });
});
