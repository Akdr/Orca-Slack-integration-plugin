# Start from Slack

An Orca plugin that starts a Claude Code session from a Slack message link, the way Orca starts one from a Jira or GitHub issue.

1. Open the **Start from Slack** panel in the right sidebar.
2. Paste a Slack message link (Slack: "Copy link" on the message).
3. Pick a Git project, add a note if you want, and press **Start session**.

The worker calls `workspace.create` with `agent: "claude"`. Orca makes a new worktree named `slack-<channel>-<seconds>` and starts Claude Code in it in the background. The prompt gives the agent the link and tells it to read the thread with its Slack MCP tools, report its plan, and wait. The plugin holds no Slack token and makes no network calls.

Orca's `taskSources` manifest field is reserved, so Slack cannot appear in Orca's own "start from issue" menu. This panel is the way in.

## Files

- `src/slack.ts`: parses the link, builds the workspace name and the prompt.
- `src/worker.ts`: lists Git projects, creates the workspace, remembers the last project.
- `src/panel.tsx`: the form.
- `src/protocol.ts`: the panel and worker contract.

## Develop

```sh
orca plugin validate .
orca plugin test .
orca plugin check .
npx -p typescript tsc -p . --noEmit
orca plugin dev watch .    # loads the folder into Orca; needs your approval the first time
```
