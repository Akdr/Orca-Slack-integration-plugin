// The sidebar panel: paste a Slack link, pick a project, start a Claude Code session.
import {
  atom,
  Button,
  Heading,
  Input,
  plugin,
  read,
  Select,
  set,
  Stack,
  Text,
  Textarea,
  type PanelContext
} from 'orca'

type Project = { id: string; name: string }
type Status = { tone: 'success' | 'danger' | 'neutral'; text: string } | null

const projects = atom<Project[] | null>(null)
const projectId = atom('projectId', '')
const url = atom('url', '')
const note = atom('note', '')
const busy = atom(false)
const status = atom<Status>(null)

const SLACK_LINK = /^https:\/\/[a-z0-9-]+\.(?:enterprise\.)?slack\.com\/archives\/[A-Z0-9]+\/p\d{16}/

async function loadProjects(): Promise<void> {
  const answer = await plugin.request('projects.list')
  set(projects, answer.projects)
  if (!read(projectId) && answer.lastProjectId) set(projectId, answer.lastProjectId)
}

async function start(): Promise<void> {
  set(busy, true)
  set(status, { tone: 'neutral', text: 'Creating the workspace...' })
  try {
    const answer = await plugin.request('session.start', { url: read(url), projectId: read(projectId), note: read(note) })
    if (answer.ok) {
      set(status, { tone: 'success', text: `Started ${answer.name}. Claude Code reads the message there.` })
      set(url, '')
      set(note, '')
    } else {
      set(status, { tone: 'danger', text: answer.error })
    }
  } catch (err) {
    set(status, { tone: 'danger', text: err instanceof Error ? err.message : String(err) })
  } finally {
    set(busy, false)
  }
}

export function setup(_ctx: PanelContext): void {
  void loadProjects()
}

export default function Panel() {
  const list = read(projects)
  const link = read(url).trim()
  const linkOk = SLACK_LINK.test(link)
  const current = read(status)
  return (
    <Stack gap="md">
      <Heading>Start from Slack</Heading>
      <Input
        label="Slack message link"
        placeholder="https://team.slack.com/archives/C0123/p1765432100123456"
        value={read(url)}
        invalid={link !== '' && !linkOk}
        onChange={(v) => set(url, v)}
      />
      <Select
        label="Project"
        placeholder={list === null ? 'Loading...' : 'Pick a project'}
        value={read(projectId)}
        options={(list ?? []).map((p) => ({ value: p.id, label: p.name }))}
        onChange={(v) => set(projectId, v)}
      />
      <Textarea label="Note for the agent (optional)" rows={3} value={read(note)} onChange={(v) => set(note, v)} />
      <Button icon="rocket" disabled={read(busy) || !linkOk || !read(projectId)} onPress={start}>
        Start session
      </Button>
      {current ? <Text tone={current.tone} size="sm">{current.text}</Text> : null}
      <Text muted size="xs">The workspace opens in the background. The agent reads the thread through its Slack MCP.</Text>
    </Stack>
  )
}
