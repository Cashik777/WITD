import express from 'express'
import request from 'supertest'
import { expect, it } from 'vitest'
import { securityHeaders } from './securityHeaders.js'

it('protects every page without blocking the styles, scripts and photos the shop uses', async () => {
  const app = express()
  app.use(securityHeaders)
  app.get('/', (_req, res) => void res.send('ok'))
  const { headers } = await request(app).get('/')
  expect(headers['content-security-policy']).toBe("object-src 'none';base-uri 'self';frame-ancestors 'self'")
  expect(headers['permissions-policy']).toContain('camera=()')
  expect(headers['x-content-type-options']).toBe('nosniff')
})
