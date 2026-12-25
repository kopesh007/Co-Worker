import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Express } from 'express'
import { MongoClient } from 'mongodb'
import { prepare, store } from '../server/db.js'
import { reconcileSettled } from '../server/bookings.js'
import { server } from '../server/http.js'

const cached = globalThis as typeof globalThis & {
  __coworkerApp?: Promise<Express>
  __coworkerClient?: MongoClient
}

async function init(): Promise<Express> {
  const uri = process.env.MONGODB_URI
  if (!uri) throw new Error('MONGODB_URI is required on Vercel.')
  const client = cached.__coworkerClient ?? new MongoClient(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10000
  })
  cached.__coworkerClient = client
  await client.connect()
  await prepare(client.db())
  const database = store(client, { demo: false })
  await reconcileSettled(database)
  return server(database, { realtime: false }).app
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    cached.__coworkerApp ??= init()
    const app = await cached.__coworkerApp
    app(req as Parameters<Express>[0], res as Parameters<Express>[1])
  } catch (err) {
    cached.__coworkerApp = undefined
    const e = err as Error & { code?: number | string }
    console.error('Serverless init failed:', e?.name || 'UnknownError', typeof e?.code === 'number' ? e.code : '')
    if (!res.headersSent) {
      res.statusCode = 503
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ code: 'RETRY' }))
    }
  }
}
