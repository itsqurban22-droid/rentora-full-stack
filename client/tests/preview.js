import { build, preview } from 'vite'
import { writeFile, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { testServer } from '../../server/tests/fixture.js'
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'

export default async function setup() {
  await build({ logLevel: 'warn' })
  const dir = await mkdtemp(join(tmpdir(), 'rentora-tests-'))
  process.env.RENTORA_TEST_INBOX = join(dir, 'reset-link.txt')
  const api = await testServer('http://127.0.0.1:5174', (_, link) => writeFile(process.env.RENTORA_TEST_INBOX, link))
  let server
  async function close() {
    await server?.close()
    await api.close()
    await rm(dir, { recursive: true })
  }
  try {
    process.env.RENTORA_TEST_ADMIN = randomBytes(24).toString('hex')
    await api.User.create({
      role: 'admin', name: 'Test Manager', email: 'manager@example.com',
      passwordHash: await bcrypt.hash(process.env.RENTORA_TEST_ADMIN, 10),
    })
    server = await preview({
      preview: { host: '127.0.0.1', port: 5174, strictPort: true, proxy: { '/api': api.url } },
    })
    return close
  } catch (error) {
    await close()
    throw error
  }
}
