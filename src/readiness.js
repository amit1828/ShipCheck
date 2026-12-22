const DAY = 86400000;
export const STALE_DAYS = 5;

const isDone = (i) => i.fields.status?.statusCategory?.key === 'done';
// For a "Blocks" link, inwardIssue is the issue that blocks this one.
const openBlockers = (i) =>
  (i.fields.issuelinks || [])
    .filter((l) => l.type?.name === 'Blocks' && l.inwardIssue && !isDone(l.inwardIssue))
    .map((l) => l.inwardIssue.key);

// What was approved: compared later to detect decision drift.
export const snapshot = (issues, hash) =>
  Object.fromEntries(issues.map((i) => [i.key, {
    done: isDone(i),
    priority: i.fields.priority?.name || '',
    scope: hash(JSON.stringify([i.fields.summary, i.fields.description])),
  }]));

export function diff(before, after, truncated = false) {
  const both = Object.keys(after).filter((k) => before[k]);
  return [
    ['Added after sign-off', Object.keys(after).filter((k) => !before[k])],
    ['Removed or no longer visible', truncated ? [] : Object.keys(before).filter((k) => !after[k])],
    ['Reopened', both.filter((k) => before[k].done && !after[k].done)],
    ['Priority changed', both.filter((k) => before[k].priority !== after[k].priority)],
    ['Summary or description changed', both.filter((k) => before[k].scope !== after[k].scope)],
  ].filter(([, keys]) => keys.length).map(([title, keys]) => ({ title, keys }));
}

const NOTES = /release[- ]?notes?/i;
const ROLLBACK = /roll-?back|back-?out/i;
const has = (links, re) => links.some((w) => re.test(w.category) || re.test(w.title));

export function assess(issues, { truncated = false, drift = [], evidence, release, now = Date.now() } = {}) {
  const open = issues.filter((i) => !isDone(i));
  const titles = Object.fromEntries(issues.map((i) => [i.key, String(i.fields.summary || '').slice(0, 80)]));
  const item = (key, extra = {}) => ({ key, summary: titles[key] || '', ...extra });
  const plain = (key, summary) => ({ key, summary, plain: true });
  const findings = [];
  const add = (severity, title, list, action) => {
    if (list.length) findings.push({ severity, title, items: list, action });
  };

  add('critical', 'Blocked by unfinished work',
    open.filter((i) => openBlockers(i).length).map((i) => item(i.key, { by: openBlockers(i) })),
    'Resolve the blocker or move the issue out of this release.');
  add('critical', 'Highest priority still open',
    open.filter((i) => i.fields.priority?.name === 'Highest').map((i) => item(i.key)),
    'Finish these or record an explicit deferral.');
  add('warning', 'Unassigned open work',
    open.filter((i) => !i.fields.assignee).map((i) => item(i.key)),
    'Assign an owner.');
  add('warning', `In progress with no update for ${STALE_DAYS}+ days`,
    open.filter((i) => i.fields.status?.statusCategory?.key === 'indeterminate' &&
      now - Date.parse(i.fields.updated) > STALE_DAYS * DAY).map((i) => item(i.key)),
    'Ask the owner for a status update.');
  add('warning', 'Not done yet', open.map((i) => item(i.key)), 'Confirm each one can land in time.');

  if (release?.releaseDate && open.length) {
    const days = Math.ceil((Date.parse(`${release.releaseDate}T00:00:00Z`) - now) / DAY);
    const when = days < 0 ? `${-days} day(s) ago` : `in ${days} day(s)`;
    const row = [plain('Release date', `${release.releaseDate} (${when}), ${open.length} issue(s) still open`)];
    if (days < 0) add('critical', 'Release date has passed', row, 'Move the date or the unfinished work.');
    else if (days <= 3) add('warning', 'Release date is close', row, 'Confirm the open work can land in time.');
  }

  drift.forEach((d) => add('warning', d.title, d.keys.map((k) => item(k)), 'Review the change, then sign off again.'));

  if (evidence?.error) {
    add('warning', 'Could not read release evidence', [plain('Related work', 'Release page links were not readable')],
      'Reload, or check your access to this version.');
  } else if (evidence) {
    if (!has(evidence.links, NOTES)) {
      add('warning', 'No release notes linked', [plain('Release notes', 'Nothing found under Related work')],
        'Add release notes under Related work on the Releases page.');
    }
    if (!has(evidence.links, ROLLBACK)) {
      add('warning', 'No rollback plan linked', [plain('Rollback plan', 'Nothing found under Related work')],
        'Link a rollback plan (for example a Confluence page) under Related work.');
    }
  }

  findings.sort((a, b) => (a.severity === 'critical' ? 0 : 1) - (b.severity === 'critical' ? 0 : 1));

  let verdict = 'GO';
  if (!issues.length) verdict = 'NO DATA';
  else if (findings.some((f) => f.severity === 'critical')) verdict = 'NO-GO';
  else if (findings.length || truncated) verdict = 'AT RISK';

  return {
    verdict, total: issues.length, done: issues.length - open.length, truncated, findings,
    evidence: evidence?.links || [], dueDate: release?.releaseDate || null,
  };
}