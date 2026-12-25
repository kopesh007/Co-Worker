import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

export async function launchReplica(persistent = false) {
  const { MongoMemoryReplSet } = await import('mongodb-memory-server-core')
  const dbPath = resolve('.data/db')
  if (persistent) mkdirSync(dbPath, {recursive:true})
  const replica = await MongoMemoryReplSet.create({
    binary: {version: process.env.MONGOMS_VERSION || '7.0.24'},
    replSet: { name:'rs0', count:1, storageEngine:'wiredTiger', ip:'127.0.0.1', args:['--oplogSize','128'] },
    instanceOpts: [persistent ? { dbPath, port:27117 } : {}]
  })
  // The helper may allocate another port if 27117 is busy. Never connect to
  // an unknown listener at the original address, especially for demo seeding.
  if (persistent && replica.servers[0].instanceInfo?.port !== 27117) {
    await replica.stop({doCleanup:false,force:false})
    throw new Error('Local database port 27117 is busy. Stop the existing app or configure MONGODB_URI.')
  }
  return replica
}
