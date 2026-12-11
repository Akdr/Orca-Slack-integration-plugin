import { defineCheck } from 'orca/testing'

const projects = {
  projects: [{ id: 'repo:a', name: 'anna-portal', kind: 'git', hostId: 'local', path: '/a' }],
  truncated: false
}

export default defineCheck({
  empty: { results: { 'project.list': projects } },
  remembered: { results: { 'project.list': projects }, storage: { lastProjectId: 'repo:a' } }
})
