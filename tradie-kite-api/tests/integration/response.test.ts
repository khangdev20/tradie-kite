import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { buildApp } from '../../src/app'

describe('Standardized API Response Structure', () => {
  let app: any

  beforeAll(async () => {
    app = await buildApp()
  })

  afterAll(async () => {
    await app.close()
  })

  it('groups Swagger operations by module across API aliases', async () => {
    const response = await app.inject({ method: 'GET', url: '/docs/json' })
    expect(response.statusCode).toBe(200)
    const { paths } = response.json()
    for (const path of ['/jobs/', '/api/v1/jobs/']) {
      expect(paths[path].get.tags).toEqual(['Jobs'])
    }
    expect(paths['/api/auth/{*}'].post.tags).toEqual(['Auth'])
    expect(paths['/health'].get.tags).toEqual(['Health'])
    for (const methods of Object.values(paths)) {
      for (const operation of Object.values(methods as Record<string, { tags: string[] }>)) {
        expect(operation.tags).toEqual([expect.stringMatching(/^[A-Z]/)])
      }
    }
  })

  it('should wrap JSON 2xx responses in a success envelope', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/health'
    })

    expect(response.statusCode).toBe(200)
    const json = JSON.parse(response.body)
    expect(json).toEqual({
      success: true,
      data: {
        status: 'ok',
        version: expect.any(String),
        uptime: expect.any(Number)
      }
    })
  })

  it('should wrap error responses in an error envelope', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/non-existent-route'
    })

    expect(response.statusCode).toBe(404)
    const json = JSON.parse(response.body)
    expect(json).toEqual({
      success: false,
      error: {
        statusCode: 404,
        code: 'NOT_FOUND',
        message: expect.any(String)
      }
    })
  })
})
