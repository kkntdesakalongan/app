import { apiClient } from './client'
import { permission } from './permissions'

export const api = { ...apiClient, permission }

export { apiUrl, ApiError, collectionQueryFields, type ApiBody } from './client'
