// The panel <-> worker contract, declared once: src/panel.tsx and src/worker.ts both read it.
export {}

declare module 'orca' {
  interface PluginRequests {
    /** The Git projects a session can start in, and the project picked last time. */
    'projects.list': { output: { projects: { id: string; name: string }[]; lastProjectId: string | null } }
    /** Creates a workspace in the project and starts Claude Code there with a prompt that names the Slack link. */
    'session.start': {
      input: { url: string; projectId: string; note: string; context: boolean }
      output: { ok: true; workspaceId: string; name: string } | { ok: false; error: string }
    }
  }
}
