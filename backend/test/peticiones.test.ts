import { Hono } from 'hono'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { logger } from '../src/logger.js'
import { registrarPeticiones } from '../src/peticiones.js'

// Como en la aplicación: el registro va el primero y las rutas, en otro Hono con su propio middleware
const rutas = new Hono()
  .use('/plantillas/:id/*', async (c, next) => {
    if (c.req.query('clave')) return c.json({}, 403)
    await next()
  })
  .get('/plantillas/:id/multas', (c) => c.json({}))
const app = new Hono().use(registrarPeticiones()).route('/api', rutas)

afterEach(() => vi.restoreAllMocks())

describe('registro de peticiones', () => {
  it('lleva la ruta del endpoint, no la del middleware', async () => {
    const info = vi.spyOn(logger, 'info').mockImplementation(() => {})
    await app.request('/api/plantillas/p1/multas')
    expect(info).toHaveBeenCalledWith(
      expect.objectContaining({
        metodo: 'GET',
        ruta: '/api/plantillas/:id/multas',
        url: '/api/plantillas/p1/multas',
        estado: 200,
      }),
      'Petición',
    )
  })

  it('un acceso denegado es un aviso, con su ruta y sin los parámetros de la dirección', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    await app.request('/api/plantillas/p1/multas?clave=secreta')
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ ruta: '/api/plantillas/:id/multas', estado: 403 }),
      'Petición',
    )
    expect(JSON.stringify(warn.mock.calls)).not.toContain('secreta')
  })
})
