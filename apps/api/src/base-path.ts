export const apiBasePath = process.env.VERCEL === '1' ? '/api' : process.env.API_BASE_PATH ?? ''
