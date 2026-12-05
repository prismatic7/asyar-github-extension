import { ExtensionContext } from 'asyar-sdk/worker';
import {
  CommandArgs,
  ExecResult,
  execSh,
  firstLine,
  serveCommands,
  str,
} from './kit';
import manifest from '../manifest.json';

const EXT_ID = 'com.prismatic7.github';
const BIN = '/opt/homebrew/bin/gh';
// The first character may not start with `-`: `gh repo view` takes the repo as a
// bare positional, where a leading dash would be parsed as a flag.
const REPO = /^[\w.][\w.-]*\/[\w.-]+$/;
const PR_NUMBER = /^\d{1,6}$/;

const context = new ExtensionContext();

function repoArg(args: CommandArgs, fallback = false): string {
  let value = str(args, 'repo');
  if (!value && fallback) {
    const pref = context.preferences.values.repo;
    value = typeof pref === 'string' ? pref.trim() : '';
  }
  if (!value) throw new Error('no repo given — pass owner/name or set the repo preference');
  if (!REPO.test(value)) throw new Error(`bad repo "${value}" — expected owner/name`);
  return value;
}

function gh(args: string[], timeoutMs = 20_000): Promise<ExecResult> {
  return execSh(context, BIN, args, { timeoutMs });
}

function json<T>(result: ExecResult, label: string): T {
  if (result.code !== 0) throw new Error(firstLine(result.stderr, `${label} exited ${result.code}`));
  try {
    return JSON.parse(result.stdout) as T;
  } catch {
    throw new Error(`${label} returned unparseable JSON`);
  }
}

/** Collapse to one line and cut hard, leaving room for the prefix. */
function clip(text: string, max: number): string {
  const value = text.replace(/\s+/g, ' ').trim();
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

interface Pr {
  number: number;
  title: string;
  updatedAt: string;
  repository: { nameWithOwner: string };
}

interface Issue {
  number: number;
  title: string;
  repository: { nameWithOwner: string };
}

interface Run {
  status: string;
  conclusion: string;
  workflowName: string;
  headBranch: string;
}

interface Repo {
  nameWithOwner: string;
  description: string | null;
  pushedAt: string;
  stargazerCount: number;
}

serveCommands(context, EXT_ID, manifest, {
  'prs': async () => {
    const prs = json<Pr[]>(await gh(['search', 'prs', '--author', '@me', '--state', 'open', '--limit', '10', '--json', 'repository,number,title,updatedAt']), 'gh search prs');
    if (prs.length === 0) return 'no open PRs';
    const newest = [...prs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    const head = `${newest.repository.nameWithOwner}#${newest.number} ${newest.title}`;
    return `${prs.length} open PRs · ${clip(head, 150)}`;
  },

  'pr': async (args: CommandArgs) => {
    const repo = repoArg(args, true);
    const number = str(args, 'number');
    if (!PR_NUMBER.test(number)) throw new Error(`bad PR number "${number}" — expected 1-6 digits`);
    const result = await gh(['pr', 'view', number, '--repo', repo, '--web'], 30_000);
    if (result.code !== 0) throw new Error(firstLine(result.stderr, `gh pr view exited ${result.code}`));
    return clip(`Opening ${repo}#${number}`, 199);
  },

  'issues': async () => {
    const issues = json<Issue[]>(await gh(['search', 'issues', '--assignee', '@me', '--state', 'open', '--limit', '10', '--json', 'repository,number,title']), 'gh search issues');
    if (issues.length === 0) return 'no assigned issues';
    const first = issues[0];
    return `${issues.length} assigned issues · ${clip(`${first.repository.nameWithOwner}#${first.number} ${first.title}`, 140)}`;
  },

  'ci': async (args: CommandArgs) => {
    const repo = repoArg(args);
    const runs = json<Run[]>(await gh(['run', 'list', '--repo', repo, '--limit', '5', '--json', 'status,conclusion,workflowName,headBranch'], 60_000), 'gh run list');
    if (runs.length === 0) return `${repo} · no runs`;
    const failing = runs.filter((run) => run.conclusion !== '' && run.conclusion !== 'success' && run.conclusion !== 'skipped').length;
    const first = runs[0];
    const state = first.conclusion || first.status;
    return clip(`${first.workflowName} ${state} (${first.headBranch}) · ${failing}/${runs.length} failing`, 199);
  },

  'repo': async (args: CommandArgs) => {
    const repo = repoArg(args);
    // `--` first, because flags after it are read as positionals.
    const info = json<Repo>(await gh(['repo', 'view', '--json', 'nameWithOwner,description,pushedAt,stargazerCount', '--', repo]), 'gh repo view');
    const desc = clip(info.description ?? 'no description', 90);
    const pushed = info.pushedAt.slice(0, 10);
    return clip(`${info.nameWithOwner} · ${desc} · pushed ${pushed}`, 199);
  },
});
