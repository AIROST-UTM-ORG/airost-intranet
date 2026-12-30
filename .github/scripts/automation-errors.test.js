const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');

const quality = 'validate-and-assign-reviewers';
const status = 'sync-project-status';
const taxonomy = 'sync-project-taxonomy';
const connection = (...nodes) => ({ nodes, pageInfo: { hasNextPage: false } });
const pull = overrides => ({ data: { repository: { pullRequest: {
  id: 'pr', title: 'fix(ci): handle failures', state: 'OPEN', isDraft: true,
  author: { login: 'author' },
  body: '## What changed\nFix\n## Why\nCI\n## Testing\nTests\n## Related issue\nCloses #69',
  files: connection(), labels: connection(), reviewRequests: connection(), reviews: connection(),
  latestReviews: connection(), projectItems: connection(), closingIssuesReferences: connection(),
  ...overrides
} } } });

// Run the actual CLI so process exits and Actions annotations are observable.
// Record requests outside the script's error handlers, including unexpected writes.
function simulateGitHub() {
  const replies = JSON.parse(process.argv[2]);
  global.fetch = async (url, options) => {
    const query = JSON.parse(options.body || '{}').query;
    const credential = { 'Bearer project': 'project', 'Bearer repo': 'repo' }[options.headers.Authorization];
    console.log('CALL', credential, query ? query.trim().split(/[\s(]/)[0] : new URL(url).pathname);
    const reply = replies.shift();
    if (reply === 'timeout') {
      if (!(options.signal instanceof AbortSignal)) throw new Error('Missing deadline');
      throw new DOMException('private detail', 'TimeoutError');
    }
    if (typeof reply === 'number') return new Response('private detail', { status: reply });
    return new Response(JSON.stringify(reply));
  };
  process.argv[1] = require.resolve('./' + process.argv[1]);
  require('node:module').runMain();
}

function run(script, replies, calls, exitCode, annotation, env = {}) {
  const result = spawnSync(process.execPath, ['-e', `(${simulateGitHub})()`, script, JSON.stringify(replies)], {
    cwd: __dirname, encoding: 'utf8', timeout: 5000,
    env: { REPO_OWNER: 'org', REPO_NAME: 'repo', PR_NUMBER: '7', GITHUB_TOKEN: 'repo',
      PROJECT_AUTOMATION_TOKEN: 'project', ...env }
  });
  assert.ifError(result.error);
  const output = result.stdout + result.stderr;
  assert.equal(result.status, exitCode, output);
  assert.match(output, annotation);
  if (exitCode === 0) assert.doesNotMatch(output, /::error::/);
  assert.doesNotMatch(output, /private detail/);
  assert.deepEqual([...output.matchAll(/^CALL (.+)$/gm)].map(match => match[1]), calls, output);
}

const issue = 'repo /repos/org/repo/issues/69';
test('missing repository credentials block validation before any request', () => {
  run(quality, [], [], 1, /::error::.*GITHUB_TOKEN/, { GITHUB_TOKEN: '' });
});

test('expired credentials cannot be mistaken for a nonexistent issue', () => {
  run(quality, [pull(), 401], ['repo query', issue], 1, /::error::.*401.*GITHUB_TOKEN/);
});

test('validation reports a request timeout and stops', () => {
  run(quality, ['timeout'], ['repo query'], 1, /::error::.*timed out/i);
});

test('invalid template blocks all writes', () => {
  run(quality, [pull({ body: '' })], ['repo query'], 1, /::error::.*description is empty/);
});

test('truncated file list cannot lower approval requirements', () => {
  run(quality, [pull({ files: { nodes: [], pageInfo: { hasNextPage: true } } })],
    ['repo query'], 1, /::error::.*files/i);
});

test('Project denial after successful issue verification leaves validation green', () => {
  run(quality, [pull(), { number: 69, state: 'open' }, 403],
    ['repo query', issue, 'project query'], 0, /::warning::.*403.*PROJECT_AUTOMATION_TOKEN/);
});

test('missing Project credentials skip status sync', () => {
  run(status, [], [], 0, /::warning::.*PROJECT_AUTOMATION_TOKEN/, { GITHUB_TOKEN: '', PROJECT_AUTOMATION_TOKEN: '' });
});

test('GraphQL permission errors override usable-looking status data', () => {
  run(status, [{ ...pull(), errors: [{ type: 'FORBIDDEN', message: 'private detail' }] }],
    ['project query'], 0, /::warning::.*permission.*PROJECT_AUTOMATION_TOKEN/i);
});

test('incomplete closing issue membership prevents even the first status write', () => {
  const closingIssuesReferences = connection({ id: 'issue', number: 69, state: 'OPEN', projectItems: { nodes: [] } });
  run(status, [pull({ closingIssuesReferences })], ['project query'], 0, /::warning::.*projectItems/i);
});

test('missing item ID stops status update after add', () => {
  run(status, [pull(), { data: { addProjectV2ItemById: { item: null } } }],
    ['project query', 'project mutation'], 0, /::warning::.*item ID/i);
});

test('taxonomy retries with repository credentials and rejects unconfirmed labels', () => {
  run(taxonomy, [403, pull(), []], ['project query', 'repo query', 'repo /repos/org/repo/issues/7/labels'],
    1, /::error::.*applied labels/i);
});

test('validation accepts null PR author and requested reviewer', () => {
  const pr = pull({ author: null, reviewRequests: connection({ requestedReviewer: null }) });
  run(quality, [pr, { number: 69, state: 'open' }, 403],
    ['repo query', issue, 'project query'], 0, /::warning::.*403/);
});

test('validation rejects missing author or requestedReviewer fields', () => {
  run(quality, [pull({ author: undefined })], ['repo query'], 1, /::error::.*PR details/i);
  run(quality, [pull({ reviewRequests: connection({}) })], ['repo query'], 1, /::error::.*review requests/i);
});

test('taxonomy accepts GitHub canonical casing for the inferred bug label', () => {
  run(taxonomy, [pull({ title: 'fix: handle failures' }), [{ name: 'Bug' }]],
    ['repo query', 'repo /repos/org/repo/issues/7/labels'], 0, /Labels applied to #7/,
    { PROJECT_AUTOMATION_TOKEN: '' });
});
