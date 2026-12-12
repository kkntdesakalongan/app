import { update } from '@southneuhof/sprindle'
import { requirePermission } from '../../../../../identity'

export const PATCH = update({ ...requirePermission('update-report-categories') })
