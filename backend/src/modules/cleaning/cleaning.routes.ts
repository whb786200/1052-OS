import express, { Router } from 'express'
import multer from 'multer'
import path from 'node:path'
import { config } from '../../config.js'
import { HttpError } from '../../http-error.js'
import { getUploadLimit, runCleaningJob } from './cleaning.service.js'
import type { CleaningProfile } from './cleaning.types.js'

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: getUploadLimit() },
})

const PROFILES = new Set<CleaningProfile>(['general', 'crm', 'finance', 'survey', 'document'])
const filesRoot = path.join(config.dataDir, 'cleaning-tool', 'jobs')

export const cleaningRouter: Router = Router()

cleaningRouter.use('/files', express.static(filesRoot, { fallthrough: false }))

cleaningRouter.post('/jobs', upload.single('file'), async (req, res, next) => {
  try {
    const profile = parseProfile(req.body?.profile)
    const applyDedup = req.body?.applyDedup === 'true' || req.body?.applyDedup === true
    const result = await runCleaningJob(req.file, profile, { applyDedup })
    res.status(201).json(result)
  } catch (error) {
    next(error)
  }
})

function parseProfile(value: unknown): CleaningProfile {
  if (typeof value !== 'string' || !PROFILES.has(value as CleaningProfile)) {
    throw new HttpError(400, '清洗场景无效')
  }
  return value as CleaningProfile
}
