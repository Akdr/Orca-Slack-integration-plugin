import { assert, mockHost, mount, test } from 'orca/testing'
import * as panel from './panel'

test('enables Start for a Slack link and reports the new workspace', async () => {
  const sent: unknown[] = []
  const host = mockHost({
    requests: {
      'projects.list': () => ({ projects: [{ id: 'repo:a', name: 'alpha' }], lastProjectId: 'repo:a' }),
      'session.start': (input) => {
        sent.push(input)
        return { ok: true, workspaceId: 'ws-1', name: 'slack-c0abc123-1765432100' }
      }
    }
  })
  const view = await mount(panel, { host })
  assert.equal(view.find({ text: 'Start session' })?.props.disabled, true)

  await view.type({ label: 'Slack message link' }, 'https://acme.slack.com/archives/C0ABC123/p1765432100123456')
  assert.equal(view.find({ text: 'Start session' })?.props.disabled, false)

  await view.press({ text: 'Start session' })
  assert.deepEqual(sent, [{ url: 'https://acme.slack.com/archives/C0ABC123/p1765432100123456', projectId: 'repo:a', note: '' }])
  assert.ok(view.find({ text: /Started slack-c0abc123-1765432100/ }))
  assert.deepEqual(view.errors, [])
  await view.unmount()
})
