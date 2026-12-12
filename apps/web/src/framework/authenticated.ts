import { createResourceRuntime, FrameworkPlugin, type createPageReadiness } from '@southneuhof/loom'
import { FileManagerPlugin } from '@southneuhof/loom/file-manager'
import { locationRenderers } from '@southneuhof/loom/inputs/location'
import { calendarPeriodRenderers } from '@southneuhof/loom/inputs/calendar-period'
import type { App } from 'vue'
import type { Router } from 'vue-router'
import { createResourceAccessGuard } from '@/router/guards'
import { dictionary } from '@/configs/dictionary'
import { routeAccess } from './routeAccess'
import { createFrameworkAdapters } from './adapters/bundle'
import { fileManagerOptions } from './adapters/fileManager'
import { appDisplayRenderers } from './display/renderers'

export function installAuthenticatedApp(app: App, router: Router, readiness: ReturnType<typeof createPageReadiness>) {
  const runtime = createResourceRuntime({ adapters: createFrameworkAdapters(router) })
  const guard = createResourceAccessGuard(runtime, [{ routeAccess }])
  app.use(FrameworkPlugin, {
    runtime,
    readiness,
    renderers: { form: { ...calendarPeriodRenderers, ...locationRenderers }, display: appDisplayRenderers },
    uiDefaults: { locale: 'en-US' },
    display: { locale: 'en-US', currency: 'USD', dictionary },
  })
  app.use(FileManagerPlugin, fileManagerOptions)
  return guard
}
