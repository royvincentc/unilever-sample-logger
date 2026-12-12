import { test, expect, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/bulk-reports-harness', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><html><body><div id="root"></div><script type="module" src="/@vite/client"></script><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>t=>t;window.__vite_plugin_react_preamble_installed__=true;import("/tests/e2e/bulk-reports.harness.tsx");</script></body></html>',
  }));
  await page.addInitScript(() => {
    localStorage.setItem('sample_logger_settings', JSON.stringify({ spreadsheetId: 'fixture-workbook' }));
  });
  await page.route('**/api/supabase-data?*', route => route.fulfill({ json: [
    { 'CONTROL #': '26-654', TYPE: 'CUC', SAMPLE: 'Surf Liquid', 'BATCH #': 'B1', UNIT: '64mL', 'ANALYZED BY': 'JUEN', RFAF: 'Ana Reyes' },
    { 'CONTROL #': '26-655', TYPE: 'CUC', SAMPLE: 'Surf Fabric', 'BATCH #': 'B2', UNIT: '900mL', 'ANALYZED BY': 'JUEN/CODINERA', RFAF: 'Ben Cruz' },
    { 'CONTROL #': '26-700', TYPE: 'ROH', SAMPLE: 'Glycerin', 'BATCH #': 'B3', UNIT: '1kg', 'ANALYZED BY': 'NUEVA', RFAF: '' },
  ] }));
  await page.route('**/api/sheet-data?*', route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('schemaOnly') === 'true') return route.fulfill({ json: { headers: [] } });
    return route.fulfill({ json: { values: [['NAME', 'MIC #'], ['Karen M. Juen', 'MIC-001']] } });
  });
});

async function pick(page: Page, row: number, search: string, control: string) {
  const box = page.getByRole('textbox', { name: 'Control #', exact: true }).nth(row);
  await box.fill(search);
  await page.getByRole('button', { name: 'Show Control # options' }).filter({ hasText: control }).click();
}

async function downloads(page: Page, count: number, action: () => Promise<void>) {
  const names: string[] = [];
  page.on('download', d => names.push(d.suggestedFilename()));
  await action();
  await expect.poll(() => names.length).toBe(count);
  return names.sort();
}

for (const width of [1440, 390]) {
  test(`bulk report page adds, deletes, selects and generates rows at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/bulk-reports-harness');
    await page.getByRole('link', { name: 'Multiple Report Generation' }).click();
    await expect(page.getByRole('heading', { name: 'Multiple Report Generation' })).toBeVisible();

    // Page number and requester only appear once a control number is chosen.
    await expect(page.getByLabel('Page Number (Logbook)')).toHaveCount(0);
    await pick(page, 0, '65', '26-654');
    await expect(page.getByLabel('Requested By (from RFAF)').first()).toHaveValue('Ana Reyes');
    await expect(page.getByText('Surf Liquid · B1 · 64mL · JUEN')).toBeVisible();
    await page.getByLabel('Page Number (Logbook)').first().fill('10');

    await page.getByRole('button', { name: 'Add row' }).click();
    await pick(page, 1, '655', '26-655');
    await page.getByLabel('Page Number (Logbook)').nth(1).fill('11');
    await page.getByRole('button', { name: 'Add row' }).click();
    await pick(page, 2, '700', '26-700');
    await page.getByRole('button', { name: 'Delete row 3' }).click();
    await expect(page.getByRole('textbox', { name: 'Control #', exact: true })).toHaveCount(2);

    // Only the ticked row is generated.
    await page.getByLabel('Select report 2').check();
    const generate = page.getByRole('button', { name: 'Generate Report For Selected Control Numbers' });
    expect(await downloads(page, 1, () => generate.click())).toEqual(['26-655 - B2 \uA789 Surf Fabric 900mL - JUEN-CODINERA.docx']);
    await expect(generate).toBeEnabled();

    // Nothing ticked: every added row is generated.
    await page.getByLabel('Select report 2').uncheck();
    expect(await downloads(page, 2, () => generate.click())).toContain('26-654 - B1 \uA789 Surf Liquid 64mL - JUEN.docx');

    const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scroll).toBeLessThanOrEqual(width);
  });
}
