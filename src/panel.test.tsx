import { assert, mockHost, mount, test } from 'orca/testing'
import * as panel from './panel'

const CONTEXT = 'Read messages before and after for more context'
const LINK = 'https://acme.slack.com/archives/C0ABC123/p1765432100123456'
const projects = [
  { id: 'repo:a', name: 'anna-portal' },
  { id: 'repo:b', name: 'anna-reader' },
  { id: 'repo:c', name: 'finman' }
]

function host(sent: unknown[], lastProjectId: string | null = null) {
  return mockHost({
    requests: {
      'projects.list': () => ({ projects, lastProjectId }),
      'session.start': (input) => {
        sent.push(input)
        return { ok: true, workspaceId: 'ws-1', name: 'slack-c0abc123-1765432100' }
      }
    }
  })
}

test('matches every word of the query in any order', () => {
  assert.deepEqual(panel.matchProjects(projects, 'reader ANNA').map((p) => p.id), ['repo:b'])
  assert.deepEqual(panel.matchProjects(projects, '').length, 3)
})

test('searches projects, shows a preview and sends context off by default', async () => {
  const sent: unknown[] = []
  const view = await mount(panel, { host: host(sent) })
  assert.equal(view.find({ text: 'Start session' })?.props.disabled, true)

  await view.type({ label: 'Slack message link' }, LINK)
  const drawn = JSON.stringify(view.tree())
  assert.ok(drawn.includes('Preview'))
  assert.ok(drawn.includes('slack-c0abc123-1765432100'))
  assert.ok(drawn.includes('C0ABC123'))
  assert.equal(view.valueOf({ label: CONTEXT }), 'no')

  await view.type({ label: 'Project' }, 'fin')
  assert.equal(view.find({ text: 'anna-portal' }), null)
  await view.press({ text: 'finman' })
  assert.equal(view.find({ text: 'Start session' })?.props.disabled, false)

  await view.press({ text: 'Start session' })
  assert.deepEqual(sent, [{ url: LINK, projectId: 'repo:c', note: '', context: false }])
  assert.ok(view.find({ text: /Started slack-c0abc123-1765432100/ }))
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('sends context on when Yes is picked, with the remembered project', async () => {
  const sent: unknown[] = []
  const view = await mount(panel, { host: host(sent, 'repo:a') })
  await view.type({ label: 'Slack message link' }, LINK)
  await view.select({ label: CONTEXT }, 'yes')
  await view.press({ text: 'Start session' })
  assert.deepEqual(sent, [{ url: LINK, projectId: 'repo:a', note: '', context: true }])
  await view.unmount()
})
