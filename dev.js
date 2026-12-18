import { createServer } from 'vite'
import { startApi } from './server/src/start.js'

const api = await startApi()
let client
try {
  client = await createServer({
    root: 'client',
    server: { proxy: { '/api': 'http://127.0.0.1:' + api.port } },
  })
  await client.listen()
  client.printUrls()
} catch (error) {
  await client?.close()
  await api.close()
  throw error
}

async function stop() {
  await client.close()
  await api.close()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
