// Keep diagnostics independent of response bodies and transport errors, which can contain secrets.
function check(condition, context) {
  if (!condition) throw new Error(`Invalid or incomplete GitHub response: ${context}`);
}

function nonempty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function nodes(connection, context, valid) {
  if (connection?.pageInfo?.hasNextPage === true) {
    throw new Error(`Incomplete GitHub response: ${context} exceeds the query page limit.`);
  }
  check(Array.isArray(connection?.nodes) && connection.pageInfo?.hasNextPage === false &&
    connection.nodes.every(node => node && valid(node)), context);
  return connection.nodes;
}

function findProjectItem(content, projectId) {
  return nodes(content?.projectItems, 'projectItems', item =>
    nonempty(item.id) && nonempty(item.project?.id)
  ).find(item => item.project.id === projectId);
}

function authHint(token) {
  return token && token === process.env.PROJECT_AUTOMATION_TOKEN
    ? 'Refresh PROJECT_AUTOMATION_TOKEN and verify GitHub App installation and Projects read/write permissions.'
    : 'Refresh GITHUB_TOKEN or GH_TOKEN and verify repository Issues and Pull requests permissions.';
}

async function request(url, options = {}, token) {
  if (!nonempty(token)) throw new Error('Missing authentication token. ' + authHint(token));
  const signal = AbortSignal.timeout(15000);
  let response;
  let body;
  try {
    response = await fetch(url, {
      ...options,
      signal,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'User-Agent': 'airost-automation'
      }
    });
    if (response.ok) body = await response.json();
  } catch (err) {
    if (signal.aborted || ['AbortError', 'TimeoutError'].includes(err.name)) {
      throw new Error('GitHub request timed out after 15 seconds. Retry the workflow.');
    }
    throw new Error(response ? 'Invalid JSON or interrupted GitHub response.' : 'GitHub network failure. Retry the workflow.');
  }
  if (!response.ok) {
    const hint = [401, 403].includes(response.status) ? authHint(token) : 'Check access and GitHub availability.';
    const error = new Error(`GitHub HTTP ${response.status}. ${hint}`);
    error.status = response.status;
    throw error;
  }
  check(body && typeof body === 'object', 'expected JSON object or array');
  if (url.endsWith('/requested_reviewers')) {
    check(Array.isArray(body.requested_reviewers), 'requested reviewers');
  }
  return body;
}

async function graphql(query, variables, token) {
  const body = await request('https://api.github.com/graphql', {
    method: 'POST',
    body: JSON.stringify({ query, variables })
  }, token);
  if (body.errors !== undefined && (!Array.isArray(body.errors) || body.errors.length)) {
    const denied = Array.isArray(body.errors) && body.errors.some(error =>
      /forbidden|unauthorized|permission|scope|credential|resource not accessible|token/i.test(
        `${error?.type} ${error?.message}`
      ));
    throw new Error(denied
      ? 'GitHub GraphQL authentication or permission failure. ' + authHint(token)
      : 'GitHub GraphQL error. Check query fields and resource access.');
  }
  const data = body.data;
  check(data && typeof data === 'object' && !Array.isArray(data), 'GraphQL data');
  if (query.includes('addProjectV2ItemById')) {
    check(nonempty(data.addProjectV2ItemById?.item?.id), 'added Project item ID');
  }
  for (const operation of ['updateProjectV2ItemFieldValue', 'clearProjectV2ItemFieldValue']) {
    if (query.includes(operation)) {
      check(data[operation]?.projectV2Item?.id === variables.itemId, operation);
    }
  }
  return data;
}

module.exports = { request, graphql, check, nonempty, nodes, findProjectItem };
