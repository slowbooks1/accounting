import type { FastifyInstance } from 'fastify'

export async function paymentMethodRoutes(fastify: FastifyInstance) {
  fastify.get('/payment-methods', async (_req, reply) => {
    const methods = await fastify.db
      .selectFrom('payment_methods')
      .selectAll()
      .orderBy('name', 'asc')
      .execute()
    return reply.send({ data: methods })
  })
}
