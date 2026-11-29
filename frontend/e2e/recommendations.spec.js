import {test,expect} from '@playwright/test';
import {recommendationFixture,comparisonFixture} from '../tests/recommendation-fixture.js';

const panel=page=>page.getByRole('region',{name:'Which stock stands out?'});
async function compare(page, options={}){
  await page.route('**/api/compare?*',route=>route.fulfill({json:comparisonFixture()}));
  await page.route('**/api/recommendations?*',route=>route.fulfill({json:recommendationFixture({method:new URL(route.request().url()).searchParams.get('method'),...options})}));
  await page.goto('/#/compare?symbols=AAPL,MSFT');
  await expect(panel(page).locator('.recommendation-verdict')).toBeVisible();
}

test('Compare picks by the chosen rule and links to inspectable 5/21-session evidence',async({page})=>{
  await compare(page);
  await expect(panel(page).locator('.recommendation-verdict')).toContainText('MSFT');
  await panel(page).getByLabel('Recommend by').selectOption('variability');
  await expect(panel(page).locator('.recommendation-verdict')).toContainText('AAPL');
  await expect(panel(page).locator('.recommendation-verdict')).not.toContainText('MSFT');
  await expect(panel(page).getByRole('link',{name:'5-session examples for AAPL'})).toHaveAttribute('href','#/analysis?symbol=AAPL&horizon=5&patterns=1');
  await panel(page).getByRole('link',{name:'5-session examples for AAPL'}).click();
  await expect(page.getByRole('img',{name:/historical paths over 5 stored sessions/})).toBeVisible();
});

test('visible ties are explicit, never an arbitrary unique winner',async({page})=>{
  await compare(page,{tie:true});
  await expect(panel(page).locator('.recommendation-verdict')).toContainText('Joint top picks');
  await expect(panel(page).locator('.recommendation-verdict')).toContainText('AAPL · MSFT');
});

test('storage retries and revision mismatch hide recommendations until refreshed',async({page})=>{
  await page.route('**/api/compare?*',route=>route.fulfill({json:comparisonFixture()}));
  let mode='fail';
  await page.route('**/api/recommendations?*',route=>{
    if(mode==='fail')return route.fulfill({status:503,json:{}});
    const body=recommendationFixture();
    if(mode==='mismatch'){for(const i of body.items){i.series_revision='other';body.series_revisions[i.symbol]='other';}}
    return route.fulfill({json:body});
  });
  await page.goto('/#/compare?symbols=AAPL,MSFT');
  await expect(panel(page).getByRole('alert')).toContainText('temporarily unavailable');
  mode='mismatch';await panel(page).getByRole('button',{name:'Retry recommendations'}).click();
  await expect(panel(page).getByRole('alert')).toContainText('Stored data changed');
  await expect(panel(page).locator('.recommendation-verdict')).toHaveCount(0);
  mode='ok';await panel(page).getByRole('button',{name:'Refresh comparison and recommendations'}).click();
  await expect(panel(page).locator('.recommendation-verdict')).toContainText('MSFT');
});

test('real fixture recommendations support search, filters and a phone layout',async({page})=>{
  await page.setViewportSize({width:320,height:780});
  await page.goto('/#/recommendations');
  await expect(page.getByRole('heading',{name:'Stock recommendations',exact:true})).toBeVisible();
  await expect(page.locator('.recommendation-candidate')).toHaveCount(1);
  await expect(page.getByLabel('Use my saved sectors')).toBeDisabled();
  await page.getByLabel('Filter by ticker or company').fill('doesnotexist');
  await page.getByRole('button',{name:'Apply search'}).click();
  await expect(page.getByText('No recommendations match these choices')).toBeVisible();
  await page.getByRole('button',{name:'Clear filters'}).click();
  await expect(page.locator('.recommendation-candidate')).toHaveCount(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
