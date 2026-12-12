import { deleteRoute } from '@southneuhof/sprindle'
import { requirePermission } from '../../../../../identity'

export const DELETE = deleteRoute({ ...requirePermission('delete-disaster-reports') })
