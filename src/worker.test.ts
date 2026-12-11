// Runs src/worker.ts's activate(orca) over a mock host.
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import * as main from './worker'
import { buildPrompt, parseSlackLink } from './slack'
import { claudeArgs, parseClaudeOutput, SLACK_TOOL } from './preview'

const projects = {
  projects: [
    { id: 'repo:b', name: 'beta', kind: 'git', hostId: 'local', path: '/b' },
    { id: 'repo:a', name: 'alpha', kind: 'git', hostId: 'local', path: '/a' },
    { id: 'folder:x', name: 'notes', kind: 'folder', hostId: 'local', path: '/x' }
  ],
  truncated: false
}
const caps = ['storage:own', 'workspace:read', 'workspace:create', 'agent:launch', 'notifications:show']

test('parses a Slack link and a thread reply link', () => {
  assert.deepEqual(parseSlackLink('https://acme.slack.com/archives/C0ABC123/p1765432100123456'), {
    url: 'https://acme.slack.com/archives/C0ABC123/p1765432100123456', workspace: 'acme', channel: 'C0ABC123', ts: '1765432100.123456'
  })
  assert.equal(parseSlackLink('https://acme.slack.com/archives/C0ABC123/p1765432100123456?thread_ts=1765432000.000100&cid=C0ABC123')?.threadTs, '1765432000.000100')
  assert.equal(parseSlackLink('https://example.com/archives/C1/p1765432100123456'), null)
})

test('asks for messages before and after only when context is on', () => {
  const link = parseSlackLink('https://acme.slack.com/archives/C0ABC123/p1765432100123456')!
  assert.ok(buildPrompt(link, '', true).includes('10 channel messages before and the 10 after'))
  assert.ok(!buildPrompt(link, '', false).includes('messages before'))
})

test('lists Git projects by name and remembers the last one', async () => {
  const host = mockHost({ capabilities: caps, results: { 'project.list': projects }, storage: { lastProjectId: 'repo:b' } })
  const worker = await mountWorker(main, { host })
  assert.deepEqual(await worker.request('projects.list'), {
    projects: [{ id: 'repo:a', name: 'alpha' }, { id: 'repo:b', name: 'beta' }],
    lastProjectId: 'repo:b'
  })
  await worker.deactivate()
})

test('creates the workspace with Claude Code and a prompt that names the link', async () => {
  const host = mockHost({
    capabilities: caps,
    results: { 'project.list': projects, 'workspace.create': { workspaceId: 'ws-1' }, 'notifications.show': { delivered: true } }
  })
  const worker = await mountWorker(main, { host })
  const answer = await worker.request('session.start', { url: 'https://acme.slack.com/archives/C0ABC123/p1765432100123456', projectId: 'repo:a', note: 'Fix it', context: false })
  assert.deepEqual(answer, { ok: true, workspaceId: 'ws-1', name: 'slack-c0abc123-1765432100' })
  const [params] = host.callsOf('workspace.create') as Record<string, unknown>[]
  assert.equal(params.projectId, 'repo:a')
  assert.equal(params.agent, 'claude')
  assert.equal(params.open, false)
  assert.ok(String(params.prompt).includes('https://acme.slack.com/archives/C0ABC123/p1765432100123456'))
  assert.ok(String(params.prompt).includes('My note: Fix it'))
  assert.ok(!String(params.prompt).includes('messages before'))
  assert.deepEqual(host.data().storage, { lastProjectId: 'repo:a' })
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('refuses a link that is not Slack, and creates nothing', async () => {
  const host = mockHost({ capabilities: caps, results: { 'project.list': projects } })
  const worker = await mountWorker(main, { host })
  const answer = await worker.request('session.start', { url: 'https://example.com', projectId: 'repo:a', note: '', context: false })
  assert.equal(answer.ok, false)
  assert.equal(host.callsOf('workspace.create').length, 0)
  await worker.deactivate()
})

test('runs Claude Code with only the Slack read tool', () => {
  const args = claudeArgs(parseSlackLink('https://acme.slack.com/archives/C0ABC123/p1765432100123456?thread_ts=1765432000.000100')!)
  assert.equal(args[args.indexOf('--tools') + 1], '')
  assert.equal(args[args.indexOf('--allowedTools') + 1], SLACK_TOOL)
  assert.ok(args[1].includes('message_ts 1765432000.000100'))
  assert.ok(args[1].includes('message with ts 1765432100.123456'))
})

test('reads the structured output of a Claude Code run', () => {
  const ok = JSON.stringify({ is_error: false, structured_output: { ok: true, channelName: 'dev', author: 'Ada', text: 'Hi', replyCount: 3 } })
  assert.deepEqual(parseClaudeOutput('noise\n' + ok), { ok: true, channelName: 'dev', author: 'Ada', text: 'Hi', replyCount: 3 })
  const no = JSON.stringify({ is_error: false, structured_output: { ok: false, error: 'channel_not_found' } })
  assert.deepEqual(parseClaudeOutput(no), { ok: false, error: 'channel_not_found' })
  assert.equal(parseClaudeOutput('not json').ok, false)
})
