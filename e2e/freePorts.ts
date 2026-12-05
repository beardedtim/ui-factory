import { createServer, type AddressInfo, type Server } from 'node:net'

const listening = () =>
  new Promise<Server>((resolve, reject) => {
    const server = createServer().once('error', reject)
    server.listen(0, () => resolve(server))
  })

// `count` ports that no one listens on, each a different one, as the system hands them out. They are all held at once
// before any is let go, so none comes twice.
export async function freePorts(count: number) {
  const servers = await Promise.all(Array.from({ length: count }, listening))
  const ports = servers.map((server) => (server.address() as AddressInfo).port)
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))))
  return ports
}
