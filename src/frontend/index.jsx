import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button, DynamicTable, Heading, Inline, Label, Link, SectionMessage, Select, Stack, Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const LOOK = { GO: 'success', 'AT RISK': 'warning', 'NO-GO': 'error', 'NO DATA': 'information' };

const App = () => {
  const [version, setVersion] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [overview, setOverview] = useState(null);

  const [versions, setVersions] = useState([]);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    invoke('versions')
      .then((r) => (r.error ? setLoadError(r.error) : setVersions(r.versions)))
      .catch(() => setLoadError('Could not load versions. Reload the page.'));
  }, []);

  const call = async (name) => {
    setBusy(true);
    try {
      setResult(await invoke(name, { version }));
    } catch (e) {
      setResult({ error: 'The request did not run. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  const loadOverview = async () => {
    setBusy(true);
    try {
      setOverview(await invoke('overview'));
    } catch (e) {
      setOverview({ error: 'The request did not run. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  const links = (items) => (
    <Stack space="space.050">
      {items.map((it) => (it.plain ? (
        <Text key={it.key}>{`${it.key}: ${it.summary}`}</Text>
      ) : (
        <Inline key={it.key} space="space.100" shouldWrap>
          <Link href={`/browse/${it.key}`} openNewTab>{it.key}</Link>
          <Text>{it.summary}</Text>
          {it.by?.length > 0 && <Text>blocked by</Text>}
          {(it.by || []).map((k) => <Link key={k} href={`/browse/${k}`} openNewTab>{k}</Link>)}
        </Inline>
      )))}
    </Stack>
  );

  return (
    <Stack space="space.200">
      <Heading size="medium">Is this release ready to ship?</Heading>
      {loadError && <SectionMessage appearance="error"><Text>{loadError}</Text></SectionMessage>}
      <Label labelFor="version">Fix version</Label>
      <Select inputId="version" isDisabled={busy}
        options={versions.map((v) => ({ label: v, value: v }))}
        onChange={(o) => { setVersion(o.value); setResult(null); }} />
      <Inline space="space.100">
        <Button appearance="primary" onClick={() => call('check')} isLoading={busy} isDisabled={!version}>
          Check release
        </Button>
        <Button onClick={() => call('signoff')}
          isDisabled={busy || !result?.total || result.truncated}>
          Sign off current scope
        </Button>
        <Button onClick={loadOverview} isDisabled={busy}>All open releases</Button>
      </Inline>
      {overview?.error && <SectionMessage appearance="error"><Text>{overview.error}</Text></SectionMessage>}
      {overview?.releases && (
        <Stack space="space.100">
          <DynamicTable
            head={{ cells: ['Version', 'Verdict', 'Done', 'Due', 'Top finding'].map((c) => ({ key: c, content: c })) }}
            rows={overview.releases.map((x) => ({
              key: x.version,
              cells: [x.version, x.verdict, x.total ? `${x.done}/${x.total}` : '-', x.dueDate || '-', x.topFinding || x.note || '-']
                .map((c, n) => ({ key: String(n), content: c })),
            }))}
          />
          {overview.notChecked > 0 && <Text>{`${overview.notChecked} more open release(s) not shown.`}</Text>}
          {overview.releases.length === 0 && <Text>No unreleased versions in this space.</Text>}
        </Stack>
      )}
      {result?.error && <SectionMessage appearance="error"><Text>{result.error}</Text></SectionMessage>}
      {result?.verdict && (
        <SectionMessage appearance={LOOK[result.verdict]} title={result.verdict}>
          <Text>
            {result.total
              ? `${result.done} of ${result.total} issues done.`
              : 'No issues found for this version.'}
            {result.truncated ? ' Only the first batch of issues was checked.' : ''}
          </Text>
        </SectionMessage>
      )}
      {result?.verdict && (
        <Text>
          {!result.signedAt
            ? 'Not signed off yet.'
            : `Signed off ${result.signedAt.slice(0, 10)}. ${result.drifted ? 'Scope has changed since.' : 'No tracked changes since.'}`}
        </Text>
      )}
      {result?.dueDate && <Text>{`Release date: ${result.dueDate}`}</Text>}
      {result?.evidence?.length > 0 && (
        <Stack space="space.050">
          <Text>Linked evidence</Text>
          {result.evidence.map((w, n) => (
            <Inline key={n} space="space.100" shouldWrap>
              {w.url ? <Link href={w.url} openNewTab>{w.title || w.url}</Link> : <Text>{w.title}</Text>}
              <Text>({w.category})</Text>
            </Inline>
          ))}
        </Stack>
      )}
      {result?.findings?.length > 0 && (
        <DynamicTable
          head={{ cells: ['Finding', 'Issues', 'Next step'].map((c) => ({ key: c, content: c })) }}
          rows={result.findings.map((f) => ({
            key: f.title,
            cells: [f.title, links(f.items), f.action].map((c, n) => ({ key: String(n), content: c })),
          }))}
        />
      )}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);