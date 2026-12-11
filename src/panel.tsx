// The sidebar panel: paste a Slack link, pick a project, start a Claude Code session.
import {
  atom,
  Button,
  Callout,
  Card,
  Heading,
  Input,
  KeyValue,
  List,
  ListItem,
  plugin,
  read,
  Row,
  set,
  Spinner,
  Stack,
  Switch,
  Text,
  Textarea,
  type PanelContext
} from 'orca'
import { CONTEXT_MESSAGES, describeLink, parseSlackLink } from './slack'
import type { SlackPreview } from './protocol'

type Project = { id: string; name: string }
type Status = { tone: 'success' | 'danger' | 'neutral'; text: string } | null
type Preview =
  | { url: string; state: 'loading' }
  | { url: string; state: 'loaded'; data: SlackPreview }
  | { url: string; state: 'failed'; error: string }
  | null

/** The most matches the project picker shows at one time. */
const MAX_MATCHES = 8

const projects = atom<Project[] | null>(null)
const projectId = atom('projectId', '')
const query = atom('projectQuery', '')
const url = atom('url', '')
const note = atom('note', '')
const context = atom('contextOn', false)
const preview = atom<Preview>(null)
const busy = atom(false)
const status = atom<Status>(null)

function selectedProject(): Project | undefined {
  return (read(projects) ?? []).find((p) => p.id === read(projectId))
}

/** Matches every word of the query in the project name, in any order, case-insensitive. */
export function matchProjects(list: readonly Project[], text: string): Project[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  return list.filter((p) => words.every((w) => p.name.toLowerCase().includes(w)))
}

function pick(project: Project): void {
  set(projectId, project.id)
  set(query, project.name)
}

async function loadProjects(): Promise<void> {
  const answer = await plugin.request('projects.list')
  set(projects, answer.projects)
  const remembered = answer.projects.find((p) => p.id === (read(projectId) || answer.lastProjectId))
  if (remembered) pick(remembered)
}

async function loadPreview(): Promise<void> {
  const target = read(url).trim()
  set(preview, { url: target, state: 'loading' })
  try {
    const answer = await plugin.request('preview.load', { url: target })
    if (read(url).trim() !== target) return
    set(preview, answer.ok ? { url: target, state: 'loaded', data: answer } : { url: target, state: 'failed', error: answer.error })
  } catch (err) {
    set(preview, { url: target, state: 'failed', error: err instanceof Error ? err.message : String(err) })
  }
}

async function start(): Promise<void> {
  set(busy, true)
  set(status, { tone: 'neutral', text: 'Creating the workspace...' })
  try {
    const answer = await plugin.request('session.start', {
      url: read(url),
      projectId: read(projectId),
      note: read(note),
      context: read(context)
    })
    if (answer.ok) {
      set(status, { tone: 'success', text: `Started ${answer.name}. Claude Code reads the message there.` })
      set(url, '')
      set(note, '')
      set(context, false)
      set(preview, null)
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

function MessagePreview({ target }: { target: string }) {
  const current = read(preview)
  const mine = current && current.url === target ? current : null
  if (!mine) {
    return (
      <Stack gap="xs">
        <Button variant="outline" size="sm" icon="search" onPress={loadPreview}>
          Load message preview
        </Button>
        <Text muted size="xs">
          Runs Claude Code in the background with only the Slack read tool. About 10 s and $0.15, up to $1.20 the first time in an hour.
        </Text>
      </Stack>
    )
  }
  if (mine.state === 'loading') return <Spinner label="Reading the message from Slack" />
  if (mine.state === 'failed') {
    return (
      <Callout tone="danger" title="No preview">
        <Text size="sm">{mine.error}</Text>
      </Callout>
    )
  }
  const d = mine.data
  return (
    <Stack gap="xs">
      <Text size="sm" weight="semibold">{`${d.author} in #${d.channelName}`}</Text>
      <Text size="sm">{d.text}</Text>
      {d.replyCount > 0 ? <Text muted size="xs">{`${d.replyCount} replies in the thread`}</Text> : null}
    </Stack>
  )
}

function ProjectPicker() {
  const list = read(projects)
  const text = read(query)
  const chosen = selectedProject()
  const searching = !chosen || chosen.name !== text
  const matches = list ? matchProjects(list, text) : []
  return (
    <Stack gap="xs">
      <Input
        label="Project"
        type="search"
        placeholder={list === null ? 'Loading projects...' : 'Type to search projects'}
        value={text}
        onChange={(v) => {
          set(query, v)
          if (chosen && chosen.name !== v) set(projectId, '')
        }}
        onSubmit={() => {
          if (searching && matches.length > 0) pick(matches[0])
        }}
      />
      {list !== null && searching ? (
        matches.length === 0 ? (
          <Text muted size="xs">No project matches.</Text>
        ) : (
          <List label="Matching projects">
            {matches.slice(0, MAX_MATCHES).map((p) => (
              <ListItem title={p.name} icon="folder" onPress={() => pick(p)} />
            ))}
          </List>
        )
      ) : null}
      {list !== null && searching && matches.length > MAX_MATCHES ? (
        <Text muted size="xs">{`${matches.length - MAX_MATCHES} more. Type more to narrow the list.`}</Text>
      ) : null}
    </Stack>
  )
}

export default function Panel() {
  const raw = read(url).trim()
  const link = parseSlackLink(raw)
  const current = read(status)
  return (
    <Stack gap="md">
      <Heading>Start from Slack</Heading>
      <Card title="Message">
        <Stack gap="sm">
          <Input
            label="Slack message link"
            labelHidden
            placeholder="Paste a Slack message link"
            value={read(url)}
            invalid={raw !== '' && !link}
            onChange={(v) => set(url, v)}
          />
          {raw !== '' && !link ? <Text tone="danger" size="xs">Use "Copy link" on the message in Slack.</Text> : null}
          {link ? <KeyValue items={describeLink(link)} /> : null}
          {link ? <MessagePreview target={raw} /> : null}
        </Stack>
      </Card>
      <Card title="Session">
        <Stack gap="md">
          <ProjectPicker />
          <Stack gap="xs">
            <Row justify="between" align="center">
              <Text weight="medium">Read messages before and after</Text>
              <Switch label="Read messages before and after" checked={read(context)} onChange={(v) => set(context, v)} />
            </Row>
            <Text muted size="xs">{`Adds the ${CONTEXT_MESSAGES} channel messages before and after the linked one, for context.`}</Text>
          </Stack>
          <Textarea label="Note for the agent" placeholder="Optional" rows={3} value={read(note)} onChange={(v) => set(note, v)} />
        </Stack>
      </Card>
      <Button variant="solid" tone="accent" icon="rocket" disabled={read(busy) || !link || !selectedProject()} onPress={start}>
        Start session
      </Button>
      {current ? <Text tone={current.tone} size="sm">{current.text}</Text> : null}
    </Stack>
  )
}
