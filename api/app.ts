/**
 * This is a API server
 */

import express, {
  type Request,
  type Response,
  type NextFunction,
} from 'express'
import cors from 'cors'
import path from 'path'
import dotenv from 'dotenv'
import { fileURLToPath } from 'url'
import authRoutes from './routes/auth.js'
import bookRoutes from './routes/books.js'
import termRoutes from './routes/terms.js'
import microcourseRoutes from './routes/microcourse.js'
import poetRoutes from './routes/poet.js'
import qaRoutes from './routes/qa.js'
import eventsRoutes from './routes/events.js'
import uploadsRoutes from './routes/uploads.js'
import devlogsRoutes from './routes/_devlogs.js'
import { requestLogger } from './middleware/request-logger.js'
import { logError, logInfo } from './lib/logger.js'

// for esm mode
const __filename = fileURLToPath(import.meta.url)
const _dirname = path.dirname(__filename)

// load env
dotenv.config({ path: path.resolve(process.cwd(), '.env') })
dotenv.config({ path: path.resolve(process.cwd(), '.env.local'), override: true })

const app: express.Application = express()

app.use(cors())
app.use(requestLogger)
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))

process.on('unhandledRejection', (reason: unknown) => {
  logError('unhandledRejection', reason)
})
process.on('uncaughtException', (err: Error) => {
  logError('uncaughtException', err)
})
logInfo('server_boot', { node: process.version })

/**
 * API Routes
 */
app.use('/api/auth', authRoutes)
app.use('/api/books', bookRoutes)
app.use('/api/terms', termRoutes)
app.use('/api/microcourse', microcourseRoutes)
app.use('/api/poet', poetRoutes)
app.use('/api/qa', qaRoutes)
app.use('/api/events', eventsRoutes)
app.use('/api/uploads', uploadsRoutes)
if (process.env.NODE_ENV !== 'production') {
  app.use('/api/_dev', devlogsRoutes)
}

/**
 * health
 */
app.use(
  '/api/health',
  (_req: Request, res: Response, _next: NextFunction): void => {
    res.status(200).json({
      success: true,
      message: 'ok',
    })
  },
)

/**
 * error handler middleware
 */
app.use((error: Error, req: Request, res: Response, _next: NextFunction) => {
  logError('express_error', error, { reqId: ((req as unknown) as Record<string, unknown>).reqId, path: req.originalUrl || req.url })
  res.status(500).json({
    success: false,
    error: 'Server internal error',
  })
})

/**
 * 404 handler
 */
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'API not found',
  })
})

export default app
