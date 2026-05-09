import type { FastifyInstance } from 'fastify'
import { createAuditExportService } from '../services/audit-export.service.js'

export async function auditExportRoutes(fastify: FastifyInstance) {
  const service = createAuditExportService(fastify.db)

  fastify.get('/audit-exports', async (req) => {
    const data = await service.listJobs(req.companyId)
    return { data }
  })

  fastify.post('/audit-exports', async (req, reply) => {
    const { from, to } = req.body as { from: string; to: string }
    const data = await service.generatePackage(req.companyId, from, to)
    return reply.code(201).send({ data: { job_id: data.jobId, manifest: data.manifest } })
  })

  fastify.post('/audit-exports/download', async (req, reply) => {
    const { from, to } = req.body as { from: string; to: string }
    const { csvFiles, manifest } = await service.generatePackage(req.companyId, from, to)
    const manifestJson = JSON.stringify(manifest, null, 2)
    const allFiles = { ...csvFiles, 'manifest.json': manifestJson }
    reply.header('Content-Type', 'application/json')
    return { data: { files: Object.keys(allFiles), manifest } }
  })
}
