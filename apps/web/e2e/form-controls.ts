import { expect, type Locator, type Page } from '@playwright/test'

const READY_TIMEOUT = 10_000

export interface ControlWait {
  timeout?: number
}

function targetSection(page: Page, target: string): Locator {
  return page.locator('section', { has: page.getByRole('heading', { name: target }) })
}

function fieldScope(page: Page, target: string, field: string): Locator {
  return targetSection(page, target).locator('.is-form-field', {
    has: page.locator(`label[for="field-${field}"]`),
  })
}

export async function waitForFormField(page: Page, target: string, field: string, wait: ControlWait = {}): Promise<Locator> {
  const timeout = wait.timeout ?? READY_TIMEOUT
  const section = targetSection(page, target)
  await section.getByRole('heading', { name: target }).waitFor({ state: 'visible', timeout })
  const scope = fieldScope(page, target, field)
  await scope.waitFor({ state: 'visible', timeout })
  return scope
}

export async function selectLookupOption(page: Page, target: string, field: string, option: string, wait: ControlWait = {}): Promise<void> {
  const timeout = wait.timeout ?? READY_TIMEOUT
  const scope = await waitForFormField(page, target, field, wait)
  await scope.locator('[data-slot="lookup-trigger"]').click({ timeout })
  const dialog = page.locator('[role="dialog"]:visible')
  await expect(dialog).toHaveCount(1, { timeout })
  try {
    await dialog.getByRole('row', { name: option }).click({ timeout })
    await dialog.getByRole('button', { name: 'Simpan' }).click({ timeout })
    await dialog.waitFor({ state: 'hidden', timeout })
  } catch (error) {
    await page.keyboard.press('Escape').catch(() => undefined)
    await dialog.waitFor({ state: 'hidden', timeout }).catch(() => undefined)
    throw error
  }
}

export async function fillDateField(page: Page, target: string, field: string, value: string, wait: ControlWait = {}): Promise<void> {
  const timeout = wait.timeout ?? READY_TIMEOUT
  const scope = await waitForFormField(page, target, field, wait)
  const input = scope.locator('.dp__input')
  await input.click({ timeout })
  const menu = page.locator('.dp__menu:visible')
  await expect(menu).toHaveCount(1, { timeout })
  const day = String(Number(value.split('-')[2]))
  await menu
    .first()
    .locator('.dp__cell_inner:not(.dp__cell_offset):not(.dp__cell_disabled)')
    .filter({ hasText: new RegExp(`^${day}$`) })
    .click({ timeout })
  await expect.poll(async () => input.inputValue(), { timeout }).toBeTruthy()
}
