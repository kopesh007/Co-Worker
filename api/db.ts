import { existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { randomBytes, createHash } from 'node:crypto'
import { MongoClient, type ClientSession, type Db } from 'mongodb'
import type { Booking, Notice, Point, Profile, Review, Role, Shift, User } from '../shared/model'

export const id = () => randomBytes(12).toString('hex')
export const digest = (value: string) => createHash('sha256').update(value).digest('hex')
export const geo = (coordinates: Point) => ({ type: 'Point' as const, coordinates })
export const duplicate = (e: unknown) => (e as {code?:number})?.code === 11000
export class Problem extends Error {
  constructor(public code: string, public status = 409, public extra: Record<string, unknown> = {}) {
    super(code)
  }
}
export function required<T>(data: T | null | undefined, code = 'NOT_FOUND', status = 404): T {
  if (data === undefined || data === null) throw new Problem(code, status)
  return data
}

type Account = Omit<User, 'id'|'profile'> & { _id: string; hash: string }
type ProfileRow = { _id: string; data: Profile; revision: number }
type SessionRow = { _id: string; csrf: string; expires: Date; userId?: string }
type Change = { actor: string; action: string; at: Date; version: number; locationChanged?: boolean }
export type Post = Omit<Shift,'id'|'point'|'startAt'|'endAt'|'address'|'instructions'> & {
  _id: string; ownerId: string; point: ReturnType<typeof geo>; address: string; instructions: string
  startAt: Date; endAt: Date; publishKey: string; fingerprint: string; changes: Change[]
}
export type Reservation = Pick<Booking,'shift'|'payment'|'status'|'reason'|'history'> & {
  _id: string; ownerId: string; workerId: string; shiftId: string
  active: boolean; startAt: Date; endAt: Date
  worksite: { address: string; instructions: string; point: ReturnType<typeof geo> }
  meeting?: string
}
type RequestRow = { _id: string; key: string; workerId: string; fingerprint: string; bookingId: string }
type Feedback = Omit<Review,'id'> & { _id: string; ownerId: string; workerId: string; bookingId: string; at: Date; hidden?: boolean }
type Alert = Omit<Notice,'id'> & { _id: string; userId: string; eventId: string }
type Mark = { _id: string; workerId: string; shiftId:string; saved?:boolean; skipped?:boolean; at: Date }
type Report = { _id:string; bookingId: string; reviewId?: string; actorId: string; reason: string; at: Date; resolution?:string; resolvedAt?:Date }

export function tables(db: Db) {
  return {
    users: db.collection<Account>('users'),
    profiles: db.collection<ProfileRow>('profiles'),
    sessions: db.collection<SessionRow>('sessions'),
    shifts: db.collection<Post>('shifts'),
    bookings: db.collection<Reservation>('bookings'),
    requests: db.collection<RequestRow>('requests'),
    reviews: db.collection<Feedback>('reviews'),
    notifications: db.collection<Alert>('notifications'),
    marks: db.collection<Mark>('marks'),
    reports: db.collection<Report>('reports'),
    metadata: db.collection<{_id: string; at: Date}>('metadata')
  }
}

export async function prepare(db: Db) {
  const hello = await db.admin().command({ hello: 1 })
  if (!hello.setName || !hello.isWritablePrimary || !hello.logicalSessionTimeoutMinutes) {
    throw new Error('Transactions require a writable MongoDB replica set. Start docker compose up -d --wait and set MONGODB_URI as in .env.example.')
  }
  const t = tables(db)
  await Promise.all([
    t.users.createIndex({ phone: 1 }, { unique: true }),
    t.sessions.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
    t.profiles.createIndex({ 'data.area': 1 }),
    t.shifts.createIndex({ point: '2dsphere' }),
    t.shifts.createIndex({ ownerId: 1, startAt: 1 }),
    t.shifts.createIndex({ ownerId: 1, publishKey: 1 }, { unique: true }),
    t.bookings.createIndex({ workerId: 1, active: 1, startAt: 1, endAt: 1 }),
    t.bookings.createIndex({ ownerId: 1, startAt: -1 }),
    t.bookings.createIndex({ shiftId: 1 }, { unique: true, partialFilterExpression: {active:true} }),
    t.requests.createIndex({ workerId: 1, key: 1 }, { unique: true }),
    t.notifications.createIndex({ userId: 1, eventId: 1 }, { unique: true }),
    t.notifications.createIndex({ userId: 1, at: -1 }),
    t.marks.createIndex({ workerId: 1, shiftId: 1 }, { unique: true }),
    t.reviews.createIndex({ bookingId: 1 }, { unique: true }),
    t.reviews.createIndex({ workerId: 1, at: -1 }),
    t.reports.createIndex({ bookingId: 1, resolvedAt: 1 }),
    t.metadata.createIndex({at: 1})
  ])
}

export function store(client: MongoClient, options: {demo:boolean; now?:Date; testFailure?: (key:string)=>void}) {
  const db = client.db()
  return {
    ...tables(db), db, demo: options.demo,
    now: () => options.now ? new Date(options.now) : new Date(),
    setClock: (date?: Date) => { if (options.demo) options.now = date },
    testFailure: options.testFailure,
    transaction: <T>(fn:(session:ClientSession)=>Promise<T>) =>
      client.withSession(session => session.withTransaction(() => fn(session), {
        readPreference:'primary', readConcern:{level:'snapshot'}, writeConcern:{w:'majority'}
      }))
  }
}
export type Store = ReturnType<typeof store>
export type Actor = {id: string; role:Role; name:string; phone:string}

export function loadEnv() {
  if (existsSync('.env')) process.loadEnvFile('.env')
}

export const localUri = 'mongodb://127.0.0.1:27117/shiftnear_demo?replicaSet=rs0&directConnection=true'
export const isLocalDemo = (uri: string) =>
  process.env.NODE_ENV !== 'production' && process.env.DEMO_MODE !== 'false' &&
  /^mongodb:\/\/(?:127\.0\.0\.1|localhost):\d+\/shiftnear_demo(?:\?|$)/.test(uri)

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
