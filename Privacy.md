# ShipCheck Privacy Policy
Last updated: December 2026

ShipCheck is a Forge app for Jira that checks whether a release is ready to ship.

**Data it reads.** When a user opens ShipCheck or asks the Rovo agent about a release, the app reads
Jira data that user is allowed to see: work item keys, summaries, descriptions, status, priority,
assignee, links, versions and a version's Related work links. It uses this only to produce the
result shown to that user.

**Data it stores.** When a project admin signs off a release, the app stores in Atlassian's Forge
storage: the project key, version name, the sign-off time, and for each work item its key, done
status, priority and a one-way hash of its summary and description. It stores no names, email
addresses or account IDs, and no summary or description text.

**Sharing.** ShipCheck does not send data to any server outside Atlassian's Forge platform, does not
sell data, shows no ads and does not use data to train AI models. Rovo chat responses are handled
by Atlassian under Atlassian's own terms.

**Retention and deletion.** Sign-off data stays in Forge storage while the app is installed and is
handled under Atlassian's Forge data policies after uninstall.

**Contact.** Questions: https://github.com/amit1828/ShipCheck/issues
