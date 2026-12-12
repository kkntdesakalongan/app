import { deleteRoute, errorEnvelopeSchema } from '@southneuhof/sprindle'
import { requirePermission } from '../../../../../identity'

export const DELETE = deleteRoute({
  ...requirePermission('delete-report-categories'),
  errors: { 409: errorEnvelopeSchema },
})
