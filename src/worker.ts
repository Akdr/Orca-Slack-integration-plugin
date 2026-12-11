// Creates an Orca workspace from a Slack message link and starts Claude Code in it.
// The agent reads the message through its own Slack MCP connector, so this plugin holds no Slack token.
import type { OrcaWorkerApi } from 'orca/worker'
import { loadPreview } from './preview'
import { buildPrompt, parseSlackLink, workspaceName } from './slack'

const LAST_PROJECT = 'lastProjectId'

interface Project { id: string; name: string; kind: 'git' | 'folder'; hostId: string | null; hidden?: boolean }

async function gitProjects(orca: OrcaWorkerApi): Promise<Project[]> {
  const answer = (await orca.host.call('project.list', {})) as { projects: Project[] }
  return answer.projects
    .filter((p) => p.kind === 'git' && !p.hidden)
    .sort((a, b) => a.name.localeCompare(b.name))
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export default function activate(orca: OrcaWorkerApi): void {
  orca.panels.handle('projects.list', async () => {
    const projects = await gitProjects(orca)
    const last = await orca.storage.get(LAST_PROJECT)
    return {
      projects: projects.map((p) => ({ id: p.id, name: p.name })),
      lastProjectId: typeof last === 'string' && projects.some((p) => p.id === last) ? last : null
    }
  })

  orca.panels.handle('preview.load', async ({ url }) => {
    const link = parseSlackLink(url)
    if (!link) return { ok: false as const, error: 'This is not a Slack message link.' }
    const result = await loadPreview(link)
    if (!result.ok) orca.log(`preview failed: ${result.error}`)
    return result
  })

  orca.panels.handle('session.start', async ({ url, projectId, note, context }) => {
    const link = parseSlackLink(url)
    if (!link) return { ok: false as const, error: 'This is not a Slack message link. Use "Copy link" on the message in Slack.' }
    const project = (await gitProjects(orca)).find((p) => p.id === projectId)
    if (!project) return { ok: false as const, error: 'Pick a Git project.' }

    const name = workspaceName(link)
    try {
      const created = (await orca.host.call('workspace.create', {
        projectId: project.id,
        ...(project.hostId ? { hostId: project.hostId } : {}),
        name,
        agent: 'claude',
        prompt: buildPrompt(link, note, context),
        open: false
      })) as { workspaceId: string }
      await orca.storage.set(LAST_PROJECT, project.id)
      await orca.host.call('notifications.show', { title: 'Session started', body: `${name} in ${project.name}` })
      return { ok: true as const, workspaceId: created.workspaceId, name }
    } catch (err) {
      orca.log(`workspace.create failed: ${message(err)}`)
      return { ok: false as const, error: message(err) }
    }
  })
}
