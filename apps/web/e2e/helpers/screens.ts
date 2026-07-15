import { expect, type Page } from '@playwright/test';

import type { ScreenCatalogEntry } from './screen-catalog';

export async function openScreen(page: Page, screen: ScreenCatalogEntry) {
  await page.goto(screen.path, { waitUntil: 'domcontentloaded' });
  const heading =
    typeof screen.heading === 'string'
      ? page.getByRole('heading', { name: screen.heading, exact: true })
      : page.getByRole('heading', { name: screen.heading });
  await expect(heading.first()).toBeVisible();
  await expect
    .poll(() => page.locator('[aria-busy="true"]').count(), {
      message: `${screen.label} should leave its loading state`,
    })
    .toBe(0);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

export async function expectNoHorizontalOverflow(page: Page, label: string) {
  const result = await page.evaluate(() => {
    const viewportWidth = document.documentElement.clientWidth;
    const overflow = document.documentElement.scrollWidth - viewportWidth;
    const culprits = Array.from(document.querySelectorAll<HTMLElement>('body *'))
      .flatMap((element) => {
        const style = getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden') return [];
        const rect = element.getBoundingClientRect();
        const overhang = Math.max(rect.right - viewportWidth, -rect.left, 0);
        if (rect.width === 0 || rect.height === 0 || overhang <= 1) return [];
        const selector = element.id
          ? `${element.tagName.toLocaleLowerCase()}#${element.id}`
          : `${element.tagName.toLocaleLowerCase()}${Array.from(element.classList)
              .slice(0, 2)
              .map((name) => `.${name}`)
              .join('')}`;
        return [{ selector, overhang: Number(overhang.toFixed(1)), width: Number(rect.width.toFixed(1)) }];
      })
      .sort((left, right) => right.overhang - left.overhang)
      .slice(0, 12);
    return { culprits, overflow };
  });
  expect(
    result.overflow,
    `${label} horizontal overflow in CSS pixels; overhanging elements: ${JSON.stringify(result.culprits)}`,
  ).toBeLessThanOrEqual(1);
}

export async function standaloneTargetViolations(page: Page) {
  return page.locator('a, button, input, select, textarea, summary').evaluateAll((elements) =>
    elements.flatMap((element) => {
      const node = element as HTMLElement;
      const style = getComputedStyle(node);
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        node.getAttribute('aria-hidden') === 'true' ||
        node.closest('[hidden], [aria-hidden="true"]')
      ) {
        return [];
      }
      const ownRect = node.getBoundingClientRect();
      if (ownRect.width === 0 || ownRect.height === 0) return [];
      if (element instanceof HTMLAnchorElement && style.display === 'inline') return [];
      const target =
        element instanceof HTMLInputElement && element.closest('label')
          ? (element.closest('label') as HTMLElement).getBoundingClientRect()
          : ownRect;
      if (target.width >= 24 && target.height >= 24) return [];
      const label =
        node.getAttribute('aria-label') ??
        node.textContent?.trim().replace(/\s+/g, ' ').slice(0, 80) ??
        node.tagName.toLocaleLowerCase();
      return [`${node.tagName.toLocaleLowerCase()} "${label}" ${target.width.toFixed(1)}×${target.height.toFixed(1)}`];
    }),
  );
}
