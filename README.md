# ShipCheck

**Makes sure what you approved is still what you're shipping.**
A Jira app (Atlassian Forge) that gives an evidence-backed go/no-go for a release, and flags
changes made after sign-off. Built for Codegeist 2026.

## What it does
- **Release verdict:** GO, AT RISK, NO-GO or NO DATA for a Jira fix version, with each finding
  linked to the issues behind it.
- **Rules:** blocked by unfinished work, Highest-priority work still open, unassigned work,
  stale in-progress work, release date passed or close, and missing release notes or rollback plan.
- **Sign-off and drift:** a project admin signs off the scope. Later additions, removals,
  reopened issues, and priority or content changes are reported.
- **All open releases:** one table of every unreleased version.
- **Rovo agent:** ask "Is version 1.0 of PROJ ready?" or "Which releases are at risk?"

## Try it
1. Install: <installation link>
2. Open a software space and add the **ShipCheck** tab (from **+** or **More**).
3. Create a version with a few issues, then select it and click **Check release**.
4. For evidence, add release notes and a rollback plan under **Releases > Related work**.
5. Rovo must be enabled to use the agent.

## How it works
Fixed rules in code decide the verdict (the agent only explains it), so every result traces to
real tickets. It runs as the signed-in user, so Jira permissions apply. Sign-off snapshots are
stored in Forge storage.

## Limits
- Uses the "Blocks" link type and a priority named "Highest".
- Checks up to 500 issues per version, and up to 5 versions in the overview.
- Renaming a version loses its sign-off.

## Run locally
    npm install && npm test
    forge deploy && forge install

## Privacy
Reads Jira data the user can see. Stores only sign-off snapshots (issue keys, status, priority
and hashes). No data leaves Forge. See PRIVACY.md. Support: <GitHub issues URL or email>.