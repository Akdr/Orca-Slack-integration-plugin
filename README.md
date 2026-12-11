# Start from Slack

An [Orca](https://onorca.dev) plugin that starts a Claude Code session from a Slack message link, the way Orca starts one from a Jira or GitHub issue.

![Start from Slack](assets/cover.png)

## Use

1. Open the **Start from Slack** panel in the right sidebar.
2. Paste a Slack message link (in Slack: "Copy link" on the message).
3. Optional: press **Load message preview** to see the author, channel and text.
4. Search for a Git project and pick it.
5. Optional: turn on **Read messages before and after** (10 each side), and add a note for the agent.
6. Press **Start session**.

Orca makes a new workspace named `slack-<channel>-<seconds>` and starts Claude Code in it, in the background. The prompt gives the agent the link, tells it to read the thread with its Slack MCP tools, report its plan and wait for you.

## Requirements

- Orca 1.4.274 or later.
- Claude Code with the **claude.ai Slack connector** signed in. The agent and the preview use its tool `mcp__claude_ai_Slack__slack_read_thread`. Without the connector you can still start sessions, but the preview fails and the agent cannot read the message.

## Access the plugin asks for

- Run its own worker (Node) on the Orca host.
- Read projects and workspaces, create workspaces, start agents, show notifications, keep its own storage.

The plugin stores no Slack token and makes no network calls itself.

## The preview

The preview runs only when you press the button. The worker runs `claude -p` headless with built-in tools off and only the Slack read tool allowed, and asks for structured JSON. It takes about 10 seconds. Claude Code loads your full user setup for the run, so the cost depends on your setup and on the prompt cache.

## Limits

Orca's `taskSources` manifest field is reserved, so Slack cannot appear in Orca's own "start from issue" menu. The sidebar panel is the way in.

## Develop

```sh
orca plugin validate .
orca plugin test .
orca plugin check .
npx -p typescript tsc -p . --noEmit
orca plugin dev watch .
```

## License

MIT
