import type { Context } from 'hono'

export function categoryReferenceError({ c, error }: { c: Context; error: unknown }) {
  for (let current = error; current instanceof Error; current = current.cause) {
    if (!('constraint' in current) || current.constraint !== 'disaster_reports_category_id_report_categories_id_fkey') continue
    if (!('code' in current) || (current.code !== '23503' && current.code !== '23001')) continue
    if (c.req.method === 'DELETE') {
      return c.json({ error: 'conflict', message: 'Kategori Laporan masih digunakan oleh laporan.' }, 409)
    }
    const message = 'Pilih Kategori Laporan yang tersedia.'
    return c.json({ error: 'validation_error', message, issues: [{ path: ['categoryId'], message }] }, 400)
  }
}
