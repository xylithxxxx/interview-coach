import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DIST_DIR = path.join(ROOT, 'dist')
const DATA_DIR = path.join(ROOT, 'data')
const DB_FILE = path.join(DATA_DIR, 'db.json')
const PORT = Number(process.env.PORT || 8787)
const HOST = process.env.HOST || '0.0.0.0'
const MAX_BODY_BYTES = 12 * 1024 * 1024

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.map': 'application/json',
  '.woff2': 'font/woff2'
}

let writeChain = Promise.resolve()

async function readDb() {
  try {
    const raw = await fs.readFile(DB_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    return {
      sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
      deletions: parsed.deletions && typeof parsed.deletions === 'object' ? parsed.deletions : {}
    }
  } catch {
    return { sessions: {}, deletions: {} }
  }
}

async function writeDb(db) {
  await fs.mkdir(DATA_DIR, { recursive: true })
  const tmp = `${DB_FILE}.${process.pid}.tmp`
  await fs.writeFile(tmp, JSON.stringify(db, null, 2), 'utf8')
  await fs.rename(tmp, DB_FILE)
}

function mutateDb(mutator) {
  writeChain = writeChain.catch(() => undefined).then(async () => {
    const db = await readDb()
    const result = await mutator(db)
    await writeDb(db)
    return result
  })
  return writeChain
}

function toPublicSync(db) {
  return {
    sessions: Object.values(db.sessions)
      .map((record) => record.session)
      .filter(Boolean),
    deletions: db.deletions
  }
}

function mergeSync(db, incoming = {}) {
  const sessions = Array.isArray(incoming.sessions) ? incoming.sessions : []
  const deletions =
    incoming.deletions && typeof incoming.deletions === 'object' ? incoming.deletions : {}

  for (const [id, deletedAt] of Object.entries(deletions)) {
    const timestamp = Number(deletedAt) || 0
    const existing = db.sessions[id]
    if (!existing || timestamp >= Number(existing.session?.updatedAt || 0)) {
      delete db.sessions[id]
      db.deletions[id] = Math.max(Number(db.deletions[id] || 0), timestamp)
    }
  }

  for (const session of sessions) {
    if (!session?.id) continue
    const updatedAt = Number(session.updatedAt) || Date.now()
    const deletedAt = Number(db.deletions[session.id] || 0)
    if (deletedAt > updatedAt) continue
    if (deletedAt && updatedAt >= deletedAt) delete db.deletions[session.id]
    const existing = db.sessions[session.id]
    if (!existing || updatedAt > Number(existing.session?.updatedAt || 0)) {
      db.sessions[session.id] = { session, updatedAt }
    }
  }
  return toPublicSync(db)
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store'
  })
  res.end(payload)
}

async function readBody(req) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > MAX_BODY_BYTES) throw new Error('请求内容过大')
    chunks.push(chunk)
  }
  if (!chunks.length) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function normalizeChatCompletionsUrl(baseUrl) {
  const trimmed = String(baseUrl || '').trim().replace(/\/+$/, '')
  if (!/^https?:\/\//i.test(trimmed)) throw new Error('baseUrl 必须以 http:// 或 https:// 开头')
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed
  return `${trimmed}/chat/completions`
}

async function proxyEvaluation(body) {
  const config = body?.config || {}
  const messages = body?.messages
  if (!Array.isArray(messages) || !messages.length) throw new Error('缺少 messages')
  const url = normalizeChatCompletionsUrl(config.baseUrl)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 50_000)

  try {
    const headers = { 'content-type': 'application/json' }
    if (config.apiKey) headers.authorization = `Bearer ${config.apiKey}`
    const response = await fetch(url, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: 0.15
      })
    })
    const raw = await response.text()
    let data
    try {
      data = JSON.parse(raw)
    } catch {
      throw new Error(`模型网关返回了非 JSON 响应（HTTP ${response.status}）`)
    }
    if (!response.ok) {
      const message =
        data?.error?.message || data?.message || `模型接口返回 HTTP ${response.status}`
      throw new Error(message)
    }
    const content = data?.choices?.[0]?.message?.content
    if (typeof content !== 'string' || !content.trim()) {
      throw new Error('模型没有返回有效内容')
    }
    return { content }
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('模型请求超时（50 秒）')
    throw error
  } finally {
    clearTimeout(timeout)
  }
}

async function serveStatic(req, res, pathname) {
  let decoded
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    decoded = pathname
  }
  const relative = decoded === '/' ? '/index.html' : decoded
  const candidate = path.resolve(DIST_DIR, `.${relative}`)
  if (candidate !== DIST_DIR && !candidate.startsWith(`${DIST_DIR}${path.sep}`)) {
    res.writeHead(403)
    res.end('Forbidden')
    return
  }
  try {
    const stat = await fs.stat(candidate)
    if (stat.isDirectory()) throw new Error('directory')
    const content = await fs.readFile(candidate)
    res.writeHead(200, {
      'content-type': MIME[path.extname(candidate).toLowerCase()] || 'application/octet-stream',
      'cache-control': relative.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache'
    })
    res.end(content)
  } catch {
    try {
      const html = await fs.readFile(path.join(DIST_DIR, 'index.html'))
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' })
      res.end(html)
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('前端尚未构建。开发时请运行 npm run dev，生产时请先运行 npm run build。')
    }
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
  const pathname = url.pathname

  try {
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, service: 'interview-coach', time: Date.now() })
    }

    if (pathname === '/api/sync' && req.method === 'GET') {
      const db = await readDb()
      return sendJson(res, 200, toPublicSync(db))
    }

    if (pathname === '/api/sync' && req.method === 'POST') {
      const body = await readBody(req)
      const merged = await mutateDb((db) => mergeSync(db, body))
      return sendJson(res, 200, merged)
    }

    if (pathname === '/api/evaluate' && req.method === 'POST') {
      const body = await readBody(req)
      const result = await proxyEvaluation(body)
      return sendJson(res, 200, result)
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: '接口不存在' })
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405)
      res.end('Method Not Allowed')
      return
    }

    return await serveStatic(req, res, pathname)
  } catch (error) {
    console.error('[api]', error)
    return sendJson(res, 400, { error: error?.message || '请求失败' })
  }
})

server.listen(PORT, HOST, () => {
  console.log(`面试教练 API 已启动: http://localhost:${PORT}`)
})
