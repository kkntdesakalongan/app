import { test, expect } from './fixtures'
import { requiredE2eValue } from './state'

test.use({ fastAuth: true })

test('pages through permissions and saves a role assignment', async ({ authenticatedPage: page }) => {
  const apiUrl = requiredE2eValue('E2E_API_URL')
  const created = await page.request.post(`${apiUrl}/roles/create`, { data: { roleCode: `paging-${Date.now()}`, name: 'Permission paging' } })
  expect(created.ok()).toBe(true)
  const { id } = (await created.json()).data
  try {
    await page.goto(`/settings/roles/${id}/detail`)
    const permissions = page.locator('section.is-list-view', { hasText: 'Permissions' })
    const pagination = permissions.getByRole('navigation', { name: 'Pagination' })
    await expect(pagination).toContainText(/1 \/ \d+/)
    await pagination.getByRole('button', { name: 'Next page' }).click()
    await expect(pagination).toContainText(/2 \/ \d+/)
    await expect(pagination).toContainText(/Showing data 11–20 out of \d+/)
    await pagination.getByRole('button', { name: 'Previous page' }).click()
    await expect(pagination).toContainText(/1 \/ \d+/)
    const target = permissions.getByRole('switch').first()
    await expect(target).not.toBeChecked()
    const saved = page.waitForResponse((response) => response.url().includes(`/roles/${id}/permissions/`) && response.request().method() === 'PUT')
    await target.click()
    await expect(target).toBeChecked()
    expect((await saved).ok()).toBe(true)
    await page.reload()
    await expect(target).toBeChecked()
  } finally {
    expect((await page.request.delete(`${apiUrl}/roles/delete/${id}`)).ok()).toBe(true)
  }
})

test('A-3 failed permission update', async ({ authenticatedPage: page }) => {
  await page.goto('/settings/roles')
  await expect(page.getByRole('table')).toBeVisible()

  const administrator = page.getByRole('row', { name: /administrator/ }).first()
  await administrator
    .getByRole('link', { name: /view|detail|lihat/i })
    .first()
    .click()
    .catch(async () => {
      await administrator.click()
    })
  await expect(page).toHaveURL(/\/settings\/roles\/.+\/detail/)

  const permissions = page.locator('section.is-list-view', { hasText: 'Permissions' }).last()
  await expect(permissions.getByRole('table')).toBeVisible()

  await page.route('**/roles/*/permissions/*', async (route) => {
    if (route.request().method() === 'PUT' || route.request().method() === 'DELETE') {
      await route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ message: 'Denied' }) })
      return
    }
    await route.continue()
  })

  const target = permissions.getByRole('switch').first()
  const before = await target.getAttribute('aria-checked')
  await expect(target).toBeEnabled()
  await target.click()
  await expect(page.getByText('Denied')).toBeVisible({ timeout: 10_000 })
  await expect(target).toHaveAttribute('aria-checked', before ?? 'false')
})
