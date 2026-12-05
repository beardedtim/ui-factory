import { createServer } from 'node:net'
import { describe, expect, it } from 'vitest'
import { freePorts } from './e2e/freePorts'

const listenOn = (port: number) =>
  new Promise<void>((resolve, reject) => {
    const server = createServer().once('error', reject)
    server.listen(port, () => server.close(() => resolve()))
  })

// fast-e2e ticket 04: each end-to-end run picks its own free ports, so runs in other worktrees never collide with it.
describe("the end-to-end suite's ports", () => {
  it('are as many as asked for, each a different one', async () => {
    const ports = await freePorts(4)

    expect(new Set(ports).size).toBe(4)
  })

  it('are free: a server can listen on each', async () => {
    const ports = await freePorts(3)

    await expect(Promise.all(ports.map(listenOn))).resolves.toHaveLength(3)
  })
})
