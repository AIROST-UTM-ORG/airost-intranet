#!/usr/bin/env node

/**
 * validate-and-assign-reviewers.js
 *
 * 1. Validates PR template format and issue linking:
 *    - Checks for required sections: "## What changed", "## Why", "## Testing".
 *    - Validates that "Closes #<id>" in the "## Related issue" section references an existing, open issue.
 *    - Checks file lengths against the 400-line modularity threshold.
 * 2. Determines required review approvals (1 vs 2) based on the risk matrix.
 * 3. Updates GitHub Project #6 custom field "Approvals Required" (with graceful degradation).
 * 4. Automatically assigns eligible reviewers from the maintainer team pool,
 *    strictly excluding the PR author and external commenters/bots, with fair randomized selection.
 */

const fs = require('fs');

const githubToken = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
const projectToken = process.env.PROJECT_AUTOMATION_TOKEN;
const projectId = process.env.PROJECT_ID || 'PVT_kwDOE_DQyc4BoRy3'; // AIROST Intranet (Project #6)
const approvalsFieldId = process.env.APPROVALS_FIELD_ID || 'PVTSSF_lADOE_DQyc4BoRy3zhmyojE';

const APPROVAL_OPTIONS = {
  1: { id: 'd367967d', name: '1 Approval' },
  2: { id: 'a4527488', name: '2 Approvals' }
};

const MAINTAINER_POOL = ['leehom22', 'Gan0117', 'HoeZhiWan', 'zping-926'];

const owner = process.env.REPO_OWNER || process.env.GITHUB_REPOSITORY_OWNER;
const repo = process.env.REPO_NAME || (process.env.GITHUB_REPOSITORY ? process.env.GITHUB_REPOSITORY.split('/')[1] : null);
const prNumber = Number(process.env.PR_NUMBER);



function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const { request, graphql, check, nonempty, nodes, findProjectItem } = require('./github-api');

function evaluateRisk(files = [], labels = [], title = '') {
  const sensitivePatterns = [
    /\.github\/(?:workflows|scripts)\//i,
    /docker/i,
    /nginx/i,
    /server\/(?:src\/)?config\//i,
    /server\/(?:src\/)?(?:passport\.js|app\.js|server\.js)/i,
    /server\/routes\/(?:adminRoutes|auth)/i,
    /server\/src\/features\/(?:auth|admin)\//i,
    /server\/(?:src\/)?middleware\//i,
    /server\/(?:src\/)?models\//i,
    /server\/src\/features\/.*(?:models\/|\.model\.js)/i
  ];

  if ((files || []).some(f => sensitivePatterns.some(p => p.test(f)))) {
    return 2;
  }
  if ((labels || []).some(l => ['module:auth', 'module:infra', 'module:refactor', 'phase:3-architecture'].includes(l))) {
    return 2;
  }
  if (title && /\b(?:auth|jwt|security|permission|session|docker|deploy|ingress)\b/i.test(title)) {
    return 2;
  }
  return 1;
}

async function validatePrTemplate(body, options = {}) {
  const errors = [];
  const warnings = [];
  const validIssues = [];

  const targetOwner = options.owner || owner || process.env.REPO_OWNER || process.env.GITHUB_REPOSITORY_OWNER;
  const targetRepo = options.repo || repo || (process.env.GITHUB_REPOSITORY ? process.env.GITHUB_REPOSITORY.split('/')[1] : null);
  const targetToken = options.token || githubToken;

  if (!body || body.trim().length === 0) {
    errors.push('Pull request description is empty. Please fill in the required PR template.');
    return { errors, warnings, validIssues };
  }

  if (!/##\s*What changed/i.test(body)) errors.push('Missing required section: `## What changed`');
  if (!/##\s*Why/i.test(body)) errors.push('Missing required section: `## Why`');
  if (!/##\s*Testing/i.test(body)) errors.push('Missing required section: `## Testing`');

  const relatedSectionMatch = body.match(/(?:^|\r?\n)#{2,3}\s*Related issues?(?:\(s\))?\s*:?([\s\S]*?)(?=(?:\r?\n#{1,6}\s+|$))/i);
  if (!relatedSectionMatch) {
    errors.push('Missing required section: `## Related issue`');
    return { errors, warnings, validIssues };
  }

  const relatedSection = relatedSectionMatch[1];
  const issueMatches = [...relatedSection.matchAll(/(?:close|closes|closed|fix|fixes|fixed|resolve|resolves|resolved)\s+(?:https?:\/\/[^\s]+\/issues\/|#)(\d+)/gi)];

  if (issueMatches.length === 0) {
    errors.push('Missing related issue reference in `## Related issue` section (e.g. `Closes #<issue_number>`). Every PR must link to an existing issue.');
    return { errors, warnings, validIssues };
  }

  const issueNumbers = [...new Set(issueMatches.map(m => parseInt(m[1], 10)))];
  for (const issueNum of issueNumbers) {
    try {
      const issue = await request(`https://api.github.com/repos/${targetOwner}/${targetRepo}/issues/${issueNum}`, {}, targetToken);
      check(issue.number === issueNum && ['open', 'closed'].includes(issue.state), 'linked issue');
      if (issue.pull_request) {
        errors.push(`Issue #${issueNum} is actually a pull request, not an issue.`);
      } else if (issue.state !== 'open') {
        errors.push(`Issue #${issueNum} is already closed (${issue.state}). PRs must reference an open issue.`);
      } else {
        validIssues.push(issueNum);
        console.log(`✓ Verified linked issue #${issueNum} (${issue.state})`);
      }
    } catch (err) {
      errors.push(err.status === 404
        ? `Referenced issue #${issueNum} was not found in ${targetOwner}/${targetRepo}.`
        : `Could not verify issue #${issueNum}: ${err.message}`);
    }
  }

  return { errors, warnings, validIssues };
}

async function updateProjectApprovals(prId, approvalOption) {
  if (!projectToken) {
    console.warn('::warning::PROJECT_AUTOMATION_TOKEN is not configured. Check GitHub App credentials and Projects permissions. Skipping Project #6 Approvals Required field update.');
    return;
  }

  try {
    const projectQuery = `
      query($prId: ID!) {
        node(id: $prId) {
          ... on PullRequest {
            projectItems(first: 10) {
              pageInfo { hasNextPage }
              nodes {
                id
                project { id }
                approvalsField: fieldValueByName(name: "Approvals Required") {
                  ... on ProjectV2ItemFieldSingleSelectValue { optionId name }
                }
              }
            }
          }
        }
      }
    `;

    const projectData = await graphql(projectQuery, { prId }, projectToken);
    const projectItem = findProjectItem(projectData.node, projectId);
    let itemId = projectItem?.id;

    if (!itemId) {
      console.log(`PR #${prNumber} is not in Project #6. Adding it...`);
      const addMutation = `
        mutation($projectId: ID!, $contentId: ID!) {
          addProjectV2ItemById(input: { projectId: $projectId, contentId: $contentId }) {
            item { id }
          }
        }
      `;
      const addResult = await graphql(addMutation, { projectId, contentId: prId }, projectToken);
      itemId = addResult?.addProjectV2ItemById?.item?.id;
    }

    if (itemId) {
      const currentOptionId = projectItem?.approvalsField?.optionId;
      if (currentOptionId === approvalOption.id) {
        console.log(`✓ Project #6 "Approvals Required" already set to "${approvalOption.name}". Skipping.`);
      } else {
        console.log(`Updating Project #6 "Approvals Required" to "${approvalOption.name}"...`);
        const updateMutation = `
          mutation($projectId: ID!, $itemId: ID!, $fieldId: ID!, $optionId: String!) {
            updateProjectV2ItemFieldValue(input: {
              projectId: $projectId
              itemId: $itemId
              fieldId: $fieldId
              value: { singleSelectOptionId: $optionId }
            }) {
              projectV2Item { id }
            }
          }
        `;
        await graphql(updateMutation, {
          projectId,
          itemId,
          fieldId: approvalsFieldId,
          optionId: approvalOption.id
        }, projectToken);
        console.log(`✓ Successfully updated "Approvals Required" to "${approvalOption.name}".`);
      }
    }
  } catch (err) {
    console.warn(`::warning::Could not update Project #6 Approvals Required field: ${err.message}`);
  }
}

async function assignReviewers(pr, requiredApprovals, labels = [], options = {}) {
  if (!Array.isArray(labels) && typeof labels === 'object' && labels !== null) {
    options = labels;
    labels = [];
  }

  const targetOwner = options.owner || owner || process.env.REPO_OWNER || process.env.GITHUB_REPOSITORY_OWNER;
  const targetRepo = options.repo || repo || (process.env.GITHUB_REPOSITORY ? process.env.GITHUB_REPOSITORY.split('/')[1] : null);
  const targetPrNumber = options.prNumber !== undefined ? options.prNumber : prNumber;
  const targetToken = options.token || githubToken;
  const reqFn = options.requestFn || request;

  let action = options.action || process.env.GITHUB_EVENT_ACTION;
  if (!action && process.env.GITHUB_EVENT_PATH) {
    try {
      if (fs.existsSync(process.env.GITHUB_EVENT_PATH)) {
        const eventPayload = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
        action = eventPayload.action;
      }
    } catch (err) {
      // ignore
    }
  }

  const authorLogin = pr.author?.login || '';

  const eligibleReviewers = MAINTAINER_POOL.filter(
    m => m.toLowerCase() !== authorLogin.toLowerCase()
  );
  const eligibleSet = new Set(eligibleReviewers.map(m => m.toLowerCase()));
  const canonicalMap = new Map(MAINTAINER_POOL.map(m => [m.toLowerCase(), m]));

  // 1. Pending requested reviewers
  const pendingReviewers = new Set(
    (pr.reviewRequests?.nodes || [])
      .map(r => r.requestedReviewer?.login?.toLowerCase())
      .filter(login => login && eligibleSet.has(login))
  );

  // 2. Track latest opinionated review state per maintainer (excluding COMMENTED)
  const sortedReviews = [...(pr.reviews?.nodes || [])].sort(
    (a, b) => new Date(a.submittedAt) - new Date(b.submittedAt)
  );

  const latestReviewState = new Map();
  for (const review of sortedReviews) {
    const login = review.author?.login?.toLowerCase();
    if (login && eligibleSet.has(login)) {
      if (['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(review.state)) {
        latestReviewState.set(login, review.state);
      }
    }
  }

  // 3. Only count maintainers whose latest opinionated review is APPROVED
  const approvedReviewers = new Set(
    Array.from(latestReviewState.entries())
      .filter(([_, state]) => state === 'APPROVED')
      .map(([login]) => login)
  );

  // 4. Maintainers whose latest opinionated review is CHANGES_REQUESTED
  const changesRequestedReviewers = new Set(
    Array.from(latestReviewState.entries())
      .filter(([_, state]) => state === 'CHANGES_REQUESTED')
      .map(([login]) => login)
  );

  // Active coverage includes pending review requests, approved maintainers, and changes requested maintainers
  const activeCoverage = new Set([
    ...pendingReviewers,
    ...approvedReviewers,
    ...changesRequestedReviewers
  ]);
  const neededCount = Math.max(0, requiredApprovals - activeCoverage.size);

  console.log(`Eligible maintainer pool (excluding author @${authorLogin}): ${eligibleReviewers.join(', ')}`);
  console.log(`Approved reviewers: ${Array.from(approvedReviewers).join(', ') || 'none'}`);
  console.log(`Changes requested reviewers: ${Array.from(changesRequestedReviewers).join(', ') || 'none'}`);
  console.log(`Pending requested reviewers: ${Array.from(pendingReviewers).join(', ') || 'none'}`);
  console.log(`Active review coverage: ${Array.from(activeCoverage).join(', ') || 'none'}. Needed: ${neededCount}`);

  let reRequested = [];
  if (action === 'synchronize' && !pr.isDraft) {
    const toReRequest = Array.from(changesRequestedReviewers)
      .filter(login => !pendingReviewers.has(login))
      .map(login => canonicalMap.get(login) || login);

    if (toReRequest.length > 0) {
      console.log(`Re-requesting reviews from maintainers with CHANGES_REQUESTED on synchronize: ${toReRequest.join(', ')}...`);
      try {
        await reqFn(`https://api.github.com/repos/${targetOwner}/${targetRepo}/pulls/${targetPrNumber}/requested_reviewers`, {
          method: 'POST',
          body: JSON.stringify({ reviewers: toReRequest })
        }, targetToken);
        console.log(`✓ Successfully re-requested reviews from: ${toReRequest.join(', ')}.`);
        reRequested = toReRequest;
      } catch (err) {
        console.warn(`::warning::Could not re-request reviewers: ${err.message}`);
      }
    }
  }

  const unassignedCandidates = eligibleReviewers.filter(
    cand => !activeCoverage.has(cand.toLowerCase())
  );
  let assigned = [];
  if (neededCount > 0 && !pr.isDraft) {
    const shuffledCandidates = shuffle(unassignedCandidates);

    const isBackendOrInfra = requiredApprovals === 2 || (labels || []).some(l => ['module:infra', 'module:auth', 'module:refactor', 'phase:3-architecture'].includes(l));
    const domainSpecialists = isBackendOrInfra
      ? ['gan0117', 'leehom22', 'hoezhiwan']
      : ['zping-926', 'leehom22'];

    const sortedCandidates = [...shuffledCandidates].sort((a, b) => {
      const aRank = domainSpecialists.includes(a.toLowerCase()) ? 0 : 1;
      const bRank = domainSpecialists.includes(b.toLowerCase()) ? 0 : 1;
      return aRank - bRank;
    });

    const toAssign = sortedCandidates.slice(0, neededCount);
    if (toAssign.length > 0) {
      console.log(`Requesting reviews from: ${toAssign.join(', ')}...`);
      try {
        await reqFn(`https://api.github.com/repos/${targetOwner}/${targetRepo}/pulls/${targetPrNumber}/requested_reviewers`, {
          method: 'POST',
          body: JSON.stringify({ reviewers: toAssign })
        }, targetToken);
        console.log(`✓ Successfully assigned reviewers: ${toAssign.join(', ')}.`);
        assigned = toAssign;
      } catch (err) {
        console.warn(`::warning::Could not assign reviewers: ${err.message}`);
      }
    }
  }

  return {
    activeCoverage: Array.from(activeCoverage),
    approvedReviewers: Array.from(approvedReviewers),
    changesRequestedReviewers: Array.from(changesRequestedReviewers),
    pendingReviewers: Array.from(pendingReviewers),
    neededCount,
    assigned,
    reRequested,
    unassignedCandidates
  };
}

async function run() {
  console.log(`Starting PR quality validation and reviewer assignment for PR #${prNumber} in ${owner}/${repo}...`);

  const query = `
    query($owner: String!, $repo: String!, $prNumber: Int!) {
      repository(owner: $owner, name: $repo) {
        pullRequest(number: $prNumber) {
          id
          title
          body
          isDraft
          author { login }
          labels(first: 30) {
            pageInfo { hasNextPage }
            nodes { name }
          }
          files(first: 100) {
            pageInfo { hasNextPage }
            nodes {
              path
              additions
              deletions
            }
          }
          reviewRequests(first: 20) {
            pageInfo { hasNextPage }
            nodes {
              requestedReviewer {
                ... on User { login }
              }
            }
          }
          reviews(first: 50) {
            pageInfo { hasNextPage }
            nodes {
              author { login }
              state
              submittedAt
            }
          }
        }
      }
    }
  `;

  let data;
  try {
    data = await graphql(query, { owner, repo, prNumber }, githubToken);
  } catch (err) {
    console.error(`::error::Failed to query PR details: ${err.message}`);
    process.exit(1);
  }

  const pr = data?.repository?.pullRequest;
  if (!pr) {
    console.error(`::error::PR #${prNumber} not found.`);
    process.exit(1);
  }

  check(nonempty(pr.id) && nonempty(pr.title) && typeof pr.body === 'string' &&
    typeof pr.isDraft === 'boolean' && (pr.author === null || nonempty(pr.author?.login)), 'PR details');
  const bodyText = pr.body;
  const filePaths = nodes(pr.files, 'PR files', file =>
    nonempty(file.path) && Number.isSafeInteger(file.additions) && file.additions >= 0).map(file => file.path);
  const labels = nodes(pr.labels, 'PR labels', label => nonempty(label.name)).map(label => label.name);
  nodes(pr.reviewRequests, 'review requests', request =>
    request.requestedReviewer === null || (typeof request.requestedReviewer === 'object' &&
      !Array.isArray(request.requestedReviewer)));
  nodes(pr.reviews, 'reviews', review => nonempty(review.state) && 'submittedAt' in review);

  // 1. Validate PR description template & issue references
  const templateValidation = await validatePrTemplate(bodyText);
  const allErrors = [...templateValidation.errors];

  // 2. Modularity check (400-line guideline)
  const lineWarnings = [];
  for (const f of pr.files?.nodes || []) {
    if (f.additions > 400 && !/\.json$|\.lock$|package-lock\.json|\.md$|test|spec|fixtures/i.test(f.path)) {
      lineWarnings.push(`File \`${f.path}\` has ${f.additions} added lines (> 400 line guideline). Consider splitting into smaller modules.`);
    }
  }

  for (const warn of lineWarnings) {
    console.warn(`::warning::${warn.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')}`);
  }

  if (allErrors.length > 0) {
    for (const error of allErrors) console.error(`::error::PR Quality Gate Failed: ${error}`);
    process.exit(1);
  }
  console.log('✓ PR description and issue link validation passed.');

  // 3. Determine Required Approvals
  const requiredApprovals = evaluateRisk(filePaths, labels, pr.title);
  const approvalOption = APPROVAL_OPTIONS[requiredApprovals];
  console.log(`Evaluated approval requirement: ${approvalOption.name} (Threshold: ${requiredApprovals})`);

  // 4. Update Project #6 Field: Approvals Required
  await updateProjectApprovals(pr.id, approvalOption);

  // 5. Automatic Reviewer Assignment
  let eventAction = process.env.GITHUB_EVENT_ACTION;
  if (!eventAction && process.env.GITHUB_EVENT_PATH) {
    try {
      if (fs.existsSync(process.env.GITHUB_EVENT_PATH)) {
        const eventPayload = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
        eventAction = eventPayload.action;
      }
    } catch (e) {
      // ignore
    }
  }
  await assignReviewers(pr, requiredApprovals, labels, { action: eventAction });

  console.log('PR quality verification and reviewer assignment complete.');
}

if (require.main === module) {
  if (!githubToken) {
    console.error('::error::GITHUB_TOKEN is missing. GITHUB_TOKEN is required for PR validation and reviewer assignment.');
    process.exit(1);
  }

  if (!owner || !repo || !Number.isSafeInteger(prNumber) || prNumber <= 0) {
    console.error(`::error::Missing required params: owner=${owner}, repo=${repo}, prNumber=${prNumber}`);
    process.exit(1);
  }

  run().catch(err => {
    console.error(`::error::Unexpected failure during validation/assignment: ${err.message}`);
    process.exit(1);
  });
}

module.exports = {
  evaluateRisk,
  validatePrTemplate,
  assignReviewers,
  APPROVAL_OPTIONS,
  MAINTAINER_POOL
};
