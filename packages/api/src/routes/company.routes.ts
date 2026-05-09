import type { FastifyInstance } from 'fastify'

export async function companyRoutes(fastify: FastifyInstance) {
  fastify.get('/companies', async () => {
    const data = await fastify.db.selectFrom('companies').selectAll().orderBy('legal_name').execute()
    return { data }
  })

  fastify.get('/companies/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const data = await fastify.db.selectFrom('companies').selectAll().where('id', '=', id).executeTakeFirst()
    if (!data) return reply.code(404).send({ error: 'Company not found' })
    return { data }
  })
}
