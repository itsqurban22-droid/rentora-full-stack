import { startApi } from './start.js'

const api = await startApi()
process.once('SIGINT', api.close)
process.once('SIGTERM', api.close)
