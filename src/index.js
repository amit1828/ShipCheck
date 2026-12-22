import api, { route } from '@forge/api';
import Resolver from '@forge/resolver';
import { kvs } from '@forge/kvs';
import { createHash } from 'crypto';
import { assess, snapshot, diff } from './readiness';

const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const storeKey = (key, name) => `signoff:${key}:${hash(name.toLowerCase())}`;

const MAX_PAGES = 5;
const quote = (s) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

async function getEvidence(key, name) {
  const fail = (why) => { console.error('Related work unavailable:', why); return { error: true }; };
  const vs = await api.asUser().requestJira(route`/rest/api/3/project/${key}/versions`);
  if (!vs.ok) return fail(vs.status);
  const ver = (await vs.json()).find((v) => v.name.toLowerCase() === name.toLowerCase());
  if (!ver) return fail('version not found');
  const res = await api.asUser().requestJira(route`/rest/api/3/version/${ver.id}/relatedwork`);
  if (!res.ok) return fail(res.status);
  const data = await res.json();
  return {
    release: { released: ver.released, releaseDate: ver.releaseDate },
    links: (Array.isArray(data) ? data : []).map((w) => ({
      category: String(w.category || ''), title: String(w.title || ''), url: w.url || null,
    })),
  };
}

async function run(projectKey, version) {
  const key = String(projectKey || '').trim().toUpperCase();
  const name = String(version || '').trim();
  if (!/^[A-Z][A-Z0-9_]+$/.test(key) || !name) {
    return { error: 'Enter a valid project key and fix version.' };
  }
  const issues = [];
  let nextPageToken;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jql: `project = ${quote(key)} AND fixVersion = ${quote(name)}`,
        fields: ['status', 'priority', 'assignee', 'updated', 'issuelinks', 'summary', 'description'],
        maxResults: 100,
        nextPageToken,
      }),
    });
    if (!res.ok) {
      console.error('Jira search failed', res.status);
      return { error: `Jira search failed (${res.status}). Check the version name and your access.` };
    }
    const data = await res.json();
    issues.push(...data.issues);
    nextPageToken = data.nextPageToken;
    if (!nextPageToken) break;
  }
  const truncated = Boolean(nextPageToken);
  const current = snapshot(issues, hash);
  const signed = await kvs.get(storeKey(key, name));
  const drift = signed ? diff(signed.issues, current, truncated) : [];
  const ev = await getEvidence(key, name);
  return {
    projectKey: key, version: name, signedAt: signed?.at || null, drifted: drift.length > 0,
    ...assess(issues, { truncated, drift, evidence: ev, release: ev.release }),
    current,
  };
}

// Strip the internal snapshot before returning results.
const report = async (key, version) => {
  const { current, ...result } = await run(key, version);
  return result;
};

const OVERVIEW_LIMIT = 5;
async function overview(projectKey) {
  const key = String(projectKey || '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]+$/.test(key)) return { error: 'Enter a valid project key.' };
  const vs = await api.asUser().requestJira(route`/rest/api/3/project/${key}/versions`);
  if (!vs.ok) return { error: `Could not load versions (${vs.status}).` };
  const open = (await vs.json()).filter((v) => !v.released && !v.archived)
    .sort((a, b) => String(a.releaseDate || '9999').localeCompare(String(b.releaseDate || '9999')));
  const releases = await Promise.all(open.slice(0, OVERVIEW_LIMIT).map(async (v) => {
    const r = await report(key, v.name);
    if (r.error) return { version: v.name, verdict: 'ERROR', note: r.error };
    return {
      version: v.name, verdict: r.verdict, done: r.done, total: r.total,
      dueDate: r.dueDate, topFinding: r.findings[0]?.title || '',
    };
  }));
  return { projectKey: key, releases, notChecked: Math.max(0, open.length - OVERVIEW_LIMIT) };
}

async function isAdmin(key) {
  const res = await api.asUser().requestJira(
    route`/rest/api/3/mypermissions?projectKey=${key}&permissions=ADMINISTER_PROJECTS`);
  return res.ok && (await res.json()).permissions.ADMINISTER_PROJECTS.havePermission;
}

const r = new Resolver();
// The page takes the project from Forge context, not from user input.
const projectOf = (context) => context.extension.project.key;

r.define('versions', async ({ context }) => {
  const res = await api.asUser().requestJira(route`/rest/api/3/project/${projectOf(context)}/versions`);
  if (!res.ok) return { error: `Could not load versions (${res.status}).` };
  return { versions: (await res.json()).map((v) => v.name) };
});

r.define('overview', ({ context }) => overview(projectOf(context)));
r.define('check', ({ payload, context }) => report(projectOf(context), payload.version));

r.define('signoff', async ({ payload, context }) => {
  const key = projectOf(context);
  if (!(await isAdmin(key))) return { error: 'Only project admins can sign off a release.' };
  const result = await run(key, payload.version);
  if (result.error) return result;
  if (!result.total || result.truncated) return { error: 'Cannot sign off an empty or partly checked release.' };
  await kvs.set(storeKey(key, result.version),
    { at: new Date().toISOString(), issues: result.current });
  return report(key, result.version);
});

export const resolver = r.getDefinitions();
export const checkAllReleases = (payload) => overview(payload.projectKey);
export const checkRelease = (payload) => report(payload.projectKey, payload.version);