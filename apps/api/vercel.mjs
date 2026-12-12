import { createAdaptorServer } from '@hono/node-server'
import { app } from './dist/application.mjs'
import { installEwsSocket } from './dist/ews.mjs'

const server = createAdaptorServer({ fetch: app.fetch })
installEwsSocket(server)

export default server
