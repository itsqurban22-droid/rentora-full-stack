import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { userSchema } from '../modules/users/user.js'
import { propertySchema } from '../modules/properties/property.js'

export const localDir = fileURLToPath(new URL('../../.local/', import.meta.url))

export async function connectDatabase({ uri, temporary = false } = {}) {
  let local
  let db
  async function close() {
    await db?.close()
    await local?.stop({ doCleanup: temporary, force: false })
  }
  try {
    if (!uri) {
      const { MongoMemoryServer } = await import('mongodb-memory-server-core')
      const dbPath = temporary ? undefined : join(localDir, 'data')
      if (dbPath) await mkdir(dbPath, { recursive: true })
      local = await MongoMemoryServer.create({
        binary: { downloadDir: join(localDir, 'bin') },
        instance: { ip: '127.0.0.1', dbPath, storageEngine: 'wiredTiger' },
      })
      uri = local.getUri(temporary ? 'rentora_test' : 'rental_management')
    }
    db = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 8000 }).asPromise()
    const User = db.model('User', userSchema)
    const Property = db.model('Property', propertySchema)
    await Promise.all([User.init(), Property.init()])
    return { User, close }
  } catch (error) {
    await close()
    throw error
  }
}
