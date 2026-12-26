import { describe, it, expect, vi } from 'vitest';

import useGitHistory from './index.js';

function makeGetAppSetupExports(executeGitCommand) {
  const repoStatus = { repoExistsData: { repoExists: true } };
  const repoActions = { executeGitCommand, logError: vi.fn() };
  return () => ({ repoActions, repoStatus });
}

describe('useGitHistory', () => {
  it('populates an empty history when the repo has no commits yet', async () => {
    const executeGitCommand = vi.fn(async () => ({
      exit_code: 128,
      stdout: '',
      stderr: "fatal: your current branch 'main' does not have any commits yet",
    }));
    const api = useGitHistory(makeGetAppSetupExports(executeGitCommand));

    const history = await api.repoActions.updateHistory();

    expect(history).toEqual([]);
    expect(api.repoStatus.historyData.history).toEqual([]);
    expect(api.repoStatus.historyData.lastUpdatedAt).toBeInstanceOf(Date);
    expect(executeGitCommand).toHaveBeenCalledWith(
      ['git', 'log', '--pretty=format:%H%x1f%an%x1f%s%x1f%ad%x1e', '--date=iso-strict'],
    );
  });
});
