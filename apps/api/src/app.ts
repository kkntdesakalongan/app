import { manifest } from '../.sprindle/routes.js'
import { createApp } from './create-app'

export { runWithAssetRequestUrl, storedAsset } from './storage/assets'

export const routeManifest = manifest
export const app = createApp(manifest)
export type AppType = typeof app
export default app
