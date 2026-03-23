import cors from '@fastify/cors'
import Fastify from 'fastify'
import { createDB } from '@slowbooks/db'

export function buildServer() {
  const fastify = Fastify({ logger: true })
  const db = createDB()

  fastify.register(cors, { origin: true })

  // Health check
  fastify.get('/health', async () => ({ status: 'ok' }))

  // Routes registered here as they are built
  // fastify.register(invoiceRoutes, { prefix: '/api/v1', db })

  return fastify
}

if (process.env.NODE_ENV !== 'test') {
  const port = Number(process.env.PORT ?? 3001)
  const server = buildServer()
  server.listen({ port, host: '127.0.0.1' }, (err) => {
    if (err) {
      server.log.error(err)
      process.exit(1)
    }
  })
}
