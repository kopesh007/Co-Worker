import { MongoClient } from 'mongodb'
import { isLocalDemo, loadEnv, localUri, store } from './db.js'
import { seed } from './seed.js'

loadEnv()
const uri = process.env.MONGODB_URI || localUri
const demo = isLocalDemo(uri)
const [command,reportId,...notes] = process.argv.slice(2)
const client = new MongoClient(uri,{serverSelectionTimeoutMS:4000})
try {
  await client.connect()
  const db = store(client,{demo,now:demo && process.env.DEMO_TIME ? new Date(process.env.DEMO_TIME) : undefined})
  if (command==='reset-demo') {
    if (!demo || db.db.databaseName!=='shiftnear_demo' || !await db.metadata.findOne({_id:'demo'})) {
      throw new Error('Reset is restricted to the seeded loopback shiftnear_demo database.')
    }
    await db.transaction(async session=>{
      for (const table of [db.users,db.profiles,db.sessions,db.shifts,db.bookings,db.requests,db.reviews,db.marks,db.notifications,db.reports,db.metadata]) {
        await table.deleteMany({},{session})
      }
    })
    await seed(db)
    console.log('Demo data restored. Refresh your browser to sign in again.')
  } else if (command==='reports') {
    const rows = await db.reports.find({resolvedAt:{$exists:false}}).sort({at:1}).toArray()
    console.table(rows)
  } else if (command==='resolve' && reportId && notes.length) {
    const result = await db.reports.updateOne({_id:reportId,resolvedAt:{$exists:false}},
      {$set:{resolution:notes.join(' '),resolvedAt:new Date()}})
    console.log(result.modifiedCount?'Resolution recorded.':'No matching open report.')
  } else if (command==='hide-review' && reportId) {
    const report = await db.reports.findOne({_id:reportId})
    if (!report?.reviewId) throw new Error('Specify a report with a review ID.')
    await db.reviews.updateOne({_id:report.reviewId,bookingId:report.bookingId},{$set:{hidden:true}})
    console.log('Review excluded from profiles and aggregates.')
  } else throw new Error('Use reports, reset-demo, hide-review <report ID>, or resolve <report ID> <notes>.')
} catch(e) {
  console.error((e as Error).name==='Error'?(e as Error).message:'Admin command failed. Make sure the local API and replica set are running.')
  process.exitCode=1
} finally {
  await client.close()
}
