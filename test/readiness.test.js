import assert from 'assert';
import { assess, snapshot, diff } from '../src/readiness';

const mk = (key, cat, extra = {}) => ({ key, fields: {
  status: { statusCategory: { key: cat } }, assignee: {}, updated: new Date().toISOString(), ...extra } });
const snap = (list) => snapshot(list, (s) => s);

assert.equal(assess([]).verdict, 'NO DATA');
assert.equal(assess([mk('A-1', 'done')]).verdict, 'GO');
assert.equal(assess([mk('A-1', 'done')], { truncated: true }).verdict, 'AT RISK');
const link = { type: { name: 'Blocks' }, inwardIssue: mk('A-3', 'new') };
const blockedRun = assess([mk('A-2', 'new', { summary: 'Fix it', issuelinks: [link] })]);
assert.equal(blockedRun.verdict, 'NO-GO');
assert.deepEqual(blockedRun.findings[0].items, [{ key: 'A-2', summary: 'Fix it', by: ['A-3'] }]);

const before = snap([mk('A-1', 'done')]);
const after = snap([mk('A-1', 'done', { summary: 'new scope' }), mk('A-4', 'done')]);
const drift = diff(before, after);
assert.deepEqual(drift.map((d) => d.title), ['Added after sign-off', 'Summary or description changed']);
assert.equal(assess([mk('A-1', 'done')], { drift }).verdict, 'AT RISK');
assert.deepEqual(diff(before, {}, true), []);
const done = [mk('A-1', 'done')];
const ev = (...links) => ({ links });
assert.equal(assess(done, { evidence: ev() }).verdict, 'AT RISK');
assert.equal(assess(done, { evidence: { error: true } }).verdict, 'AT RISK');
const full = ev({ category: 'Release notes', title: 'v1', url: null }, { category: 'Other', title: 'Rollback plan', url: 'https://x' });
assert.equal(assess(done, { evidence: full }).verdict, 'GO');
assert.equal(assess(done, { evidence: ev({ category: 'Release notes', title: 'v1', url: null }) }).findings[0].title, 'No rollback plan linked');
const NOW = Date.parse('2026-12-20T00:00:00Z');
const withDate = (d) => assess([mk('A-5', 'new', { assignee: null })], { release: { releaseDate: d }, now: NOW });
assert.equal(withDate('2026-12-19').verdict, 'NO-GO');
assert.equal(withDate('2026-12-19').findings[0].title, 'Release date has passed');
assert.ok(withDate('2026-12-22').findings.some((f) => f.title === 'Release date is close'));
assert.ok(!withDate('2027-02-01').findings.some((f) => f.title.startsWith('Release date')));
assert.equal(assess(done, { release: { releaseDate: '2026-12-01' }, now: NOW }).verdict, 'GO');
console.log('all tests passed');