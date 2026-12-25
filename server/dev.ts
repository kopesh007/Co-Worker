import { createServer } from 'node:net'
import { brand } from '../shared/brand.js'
import { loadEnv } from './db.js'

loadEnv()
const host = '127.0.0.1'
const webPort = 5173
const url = 'http://' + host + ':' + webPort
const identity = encodeURIComponent(brand.name)

// Check the actual loopback binding, without stopping anyone else's server.
function available(port: number) {
  return new Promise<boolean>((resolve, reject) => {
    const probe = createServer()
    probe.once('error', error => {
      if ((error as NodeJS.ErrnoException).code === 'EADDRINUSE') resolve(false)
      else reject(error)
    })
    probe.listen(port, host, () => probe.close(() => resolve(true)))
  })
}

async function checkExisting() {
  const site = await fetch(url, {
    method: 'HEAD', signal: AbortSignal.timeout(3000), redirect: 'error'
  }).catch(() => null)
  if (site?.headers.get('X-Local-Shift-App') !== identity) {
    throw new Error('Port ' + webPort + ' is busy. Close the app using it and retry.')
  }
  const health = await fetch(url + '/api/health', {
    signal: AbortSignal.timeout(15000), redirect: 'error'
  }).then(r => r.ok && r.json()).catch(() => null)
  if (!health?.ok) {
    throw new Error(brand.name + ' is open at ' + url + ' but its API is not ready. Check the first terminal for startup progress.')
  }
  console.log(brand.name + ' is already running at ' + url + '/')
}

async function start() {
  if (!await available(webPort)) return checkExisting()
  const apiPort = Number(process.env.API_PORT || 4174)
  if (!await available(apiPort)) throw new Error('API port ' + apiPort + ' is busy. Stop the previous API or set API_PORT in .env.')
  if (!process.env.MONGODB_URI && !await available(27117)) {
    throw new Error('Local MongoDB port 27117 is busy. Wait for the previous server to stop or configure MONGODB_URI in .env. Leave mongod.lock in place.')
  }
  // Claim the web port before launching MongoDB, even for simultaneous starts.
  // An open browser can reconnect while the replica elects its primary.
  const { createServer: createViteServer } = await import('vite')
  let release!: () => void
  const ready = new Promise<void>(resolve => { release = resolve })
  const web = await createViteServer({
    server: { port: webPort, strictPort: true, headers: { 'X-Local-Shift-App': identity } },
    plugins: [{
      name: 'wait-for-local-api',
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (req.url?.startsWith('/api/')) void ready.then(() => next())
          else next()
        })
      }
    }]
  })
  try {
    await web.listen()
  } catch (error) {
    await web.close()
    if (!await available(webPort)) return checkExisting()
    throw error
  }
  try {
    await import('./index.js')
    if (process.exitCode) return await web.close()
    process.once('SIGINT', () => { void web.close() })
    web.printUrls()
  } catch (error) {
    await web.close()
    throw error
  } finally {
    release()
  }
}

start().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
