import type { FastifyInstance } from 'fastify'

export async function shipMethodRoutes(fastify: FastifyInstance) {
  fastify.get('/ship-methods', async () => {
    const data = await fastify.db.selectFrom('ship_methods').selectAll().orderBy('name').execute()
    return { data }
  })

  fastify.post('/ship-methods', async (req, reply) => {
    const { name } = req.body as { name: string }
    const id = crypto.randomUUID().replace(/-/g, '').toLowerCase()
    await fastify.db.insertInto('ship_methods').values({ id, name }).execute()
    const data = await fastify.db.selectFrom('ship_methods').selectAll().where('id', '=', id).executeTakeFirst()
    return reply.code(201).send({ data })
  })
}
