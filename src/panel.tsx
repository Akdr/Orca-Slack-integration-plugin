// The sidebar panel: paste a Slack link, pick a project, start a Claude Code session.
import {
  atom,
  Button,
  Card,
  Heading,
  Input,
  KeyValue,
  List,
  ListItem,
  plugin,
  RadioGroup,
  read,
  set,
  Stack,
  Text,
  Textarea,
  type PanelContext
} from 'orca'
import { CONTEXT_MESSAGES, describeLink, parseSlackLink } from './slack'

type Project = { id: string; name: string }
type Status = { tone: 'success' | 'danger' | 'neutral'; text: string } | null

/** The most matches the project picker shows at one time. */
const MAX_MATCHES = 8

const projects = atom<Project[] | null>(null)
const projectId = atom('projectId', '')
const query = atom('projectQuery', '')
const url = atom('url', '')
const note = atom('note', '')
const context = atom('context', 'no')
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

async function start(): Promise<void> {
  set(busy, true)
  set(status, { tone: 'neutral', text: 'Creating the workspace...' })
  try {
    const answer = await plugin.request('session.start', {
      url: read(url),
      projectId: read(projectId),
      note: read(note),
      context: read(context) === 'yes'
    })
    if (answer.ok) {
      set(status, { tone: 'success', text: `Started ${answer.name}. Claude Code reads the message there.` })
      set(url, '')
      set(note, '')
      set(context, 'no')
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
      <Input
        label="Slack message link"
        placeholder="https://team.slack.com/archives/C0123/p1765432100123456"
        value={read(url)}
        invalid={raw !== '' && !link}
        onChange={(v) => set(url, v)}
      />
      {link ? (
        <Card title="Preview">
          <KeyValue items={describeLink(link)} />
        </Card>
      ) : null}
      <ProjectPicker />
      <RadioGroup
        label="Read messages before and after for more context"
        orientation="horizontal"
        value={read(context)}
        options={[
          { value: 'no', label: 'No' },
          { value: 'yes', label: 'Yes', description: `${CONTEXT_MESSAGES} before and ${CONTEXT_MESSAGES} after` }
        ]}
        onChange={(v) => set(context, v)}
      />
      <Textarea label="Note for the agent (optional)" rows={3} value={read(note)} onChange={(v) => set(note, v)} />
      <Button icon="rocket" disabled={read(busy) || !link || !selectedProject()} onPress={start}>
        Start session
      </Button>
      {current ? <Text tone={current.tone} size="sm">{current.text}</Text> : null}
      <Text muted size="xs">The workspace opens in the background. The agent reads the thread through its Slack MCP.</Text>
    </Stack>
  )
}
