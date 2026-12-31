import { chromium } from 'playwright';
const baseURL=process.env.SMOKE_BASE_URL||'http://127.0.0.1:3000';
const now=Math.floor(Date.now()/1000);
const b64=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
const token=[b64({alg:'HS256',typ:'JWT'}),b64({sub:'section15-smoke-user',aud:'authenticated',role:'authenticated',exp:now+3600,iat:now,iss:'https://build-check.supabase.co/auth/v1'}),'smoke-signature'].join('.');
const session={access_token:token,refresh_token:'section15-refresh',token_type:'bearer',expires_in:3600,expires_at:now+3600,user:{id:'section15-smoke-user',aud:'authenticated',role:'authenticated',email:'section15-smoke@nodemia.invalid',app_metadata:{provider:'email',providers:['email']},user_metadata:{username:'section15tester',full_name:'Section 15 Tester'},created_at:new Date().toISOString()}};
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1280,height:800}});
await context.addInitScript(({session})=>{localStorage.setItem('sb-build-check-auth-token',JSON.stringify(session));localStorage.setItem('nodemia.shell','desktop');if(!localStorage.getItem('nodemia.appearance'))localStorage.setItem('nodemia.appearance','light');},{session});
const page=await context.newPage();
await context.route("**/api/profiles/content", async route => {
  const payload = route.request().method() === "GET"
    ? { posts: [], products: [] }
    : { ok: true, posts: 0, products: 0 };
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    headers: { "cache-control": "no-store" },
    body: JSON.stringify(payload)
  });
});

await context.route("https://build-check.supabase.co/rest/v1/profiles**",route=>route.fulfill({status:200,contentType:"application/json",body:"[]"}));
await context.route("https://build-check.supabase.co/rest/v1/rpc/adjust_media_refs**",route=>route.fulfill({status:200,contentType:"application/json",body:"1"}));
const failures=[];
const createUploadRequests=[];
page.on('request',request=>{
  if(request.url().includes('/api/media')||request.url().includes('/storage/v1/object/'))createUploadRequests.push(request.url());
});
page.on('pageerror',e=>failures.push(e.stack||e.message));page.on('console',m=>{if(m.type()==='error')failures.push(m.text());});
page.on('response',response=>{if(response.status()>=400)failures.push('HTTP '+response.status()+': '+response.url());});
try{
  await page.goto(baseURL+'/home',{waitUntil:'domcontentloaded'});await page.waitForSelector('.nr-home-workspace',{timeout:15000});
  await page.goto(baseURL+'/settings/appearance',{waitUntil:'domcontentloaded'});await page.waitForSelector('.nd-appearance-options',{timeout:10000});
  await page.getByRole('radio',{name:/Dark/}).click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
  await page.goto(baseURL+'/home',{waitUntil:'domcontentloaded'});await page.waitForSelector('.nr-home-page');
  let dark=await page.evaluate(()=>({theme:document.documentElement.dataset.theme,home:getComputedStyle(document.querySelector('.nr-home-page')).backgroundColor,homeText:getComputedStyle(document.querySelector('.nr-home-page')).color,nav:getComputedStyle(document.querySelector('.nd-unified-nav-wrap')).backgroundColor,font:getComputedStyle(document.querySelector('.nr-home-page')).fontFamily}));
  if(dark.theme!=='dark'||dark.home==='rgb(255, 255, 255)'||dark.nav==='rgb(255, 255, 255)')throw new Error('Dark Home/nav surface did not apply: '+JSON.stringify(dark));
  await page.goto(baseURL+'/profile',{waitUntil:'domcontentloaded'});await page.waitForSelector('.nr-profile-sheet-wide');
  const profileDark=await page.locator('.nr-profile-sheet-wide').evaluate(n=>getComputedStyle(n).backgroundColor);
  if(profileDark==='rgb(255, 255, 255)')throw new Error('Dark Profile sheet remained white.');
  await page.goto(baseURL+'/messages',{waitUntil:'domcontentloaded'});await page.waitForSelector('.nd-chat-desktop-thread');
  const messagesDark=await page.locator('.nd-chat-desktop-thread').evaluate(n=>getComputedStyle(n).backgroundColor);
  if(messagesDark==='rgb(255, 255, 255)')throw new Error('Dark Messages conversation pane remained white.');
  await page.goto(baseURL+'/ai',{waitUntil:'domcontentloaded'});await page.waitForSelector('.nd-card');
  const aiDark=await page.locator('.nd-card').first().evaluate(n=>getComputedStyle(n).backgroundColor);
  if(aiDark==='rgb(255, 255, 255)')throw new Error('Dark AI card remained white.');
  await page.goto(baseURL+'/home',{waitUntil:'domcontentloaded'});await page.waitForSelector('.nr-home-workspace');
  await page.locator('.nd-desktop-sidebar button[aria-label="Create/Post"]').click();await page.waitForSelector('#overlay-root .nd-bottom-sheet');
  const portalDark=await page.locator('#overlay-root .nd-bottom-sheet').evaluate(n=>({bg:getComputedStyle(n).backgroundColor,color:getComputedStyle(n).color}));
  if(portalDark.bg==='rgb(255, 255, 255)')throw new Error('Portal sheet did not inherit dark theme: '+JSON.stringify(portalDark));
  await page.locator('.nd-studio-header button[aria-label="Close create flow"]').click();
  await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
  await page.goto(baseURL+'/settings/appearance',{waitUntil:'domcontentloaded'});await page.waitForSelector('.nd-appearance-options');
  await page.getByRole('radio',{name:/Light/}).click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
  await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
  await page.goto(baseURL+'/home',{waitUntil:'domcontentloaded'});await page.waitForSelector('.nr-home-workspace');
  const firstPost=page.locator('.nd-post-card').first();
  if(await firstPost.getByText('See more comments',{exact:true}).count())throw new Error('The unwanted inline See more comments control is present.');
  const commentAction=firstPost.locator('button[aria-label^="Comments"]');
  const iconStroke=await commentAction.locator('svg').evaluate(node=>Number.parseFloat(getComputedStyle(node).strokeWidth));
  if(!Number.isFinite(iconStroke)||iconStroke<1.7||iconStroke>2.05)throw new Error('Post icon stroke width is outside the shared 1.75–2px range: '+iconStroke);
  await commentAction.click();await page.getByRole('dialog',{name:'Comments'}).waitFor({state:'visible',timeout:8000});
  await page.locator('#overlay-root .nd-sheet-head button[aria-label="Close"]').click();

  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==','base64');
  async function prepareCreateDetails({navigate=true}={}) {
    if(navigate)await page.goto(baseURL+'/home',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.nr-home-workspace');
    await page.locator('.nd-desktop-sidebar button[aria-label="Create/Post"]').click();
    const nativePicker=page.locator('input[type="file"]').last();
    await nativePicker.waitFor({state:'attached',timeout:5000});
    const pickerConfig=await nativePicker.evaluate(input=>({accept:input.accept,multiple:input.multiple}));
    if(pickerConfig.accept!=="image/*,video/*"||!pickerConfig.multiple)throw new Error('Native multi-file picker configuration is incorrect: '+JSON.stringify(pickerConfig));
    await nativePicker.evaluate(input=>input.dispatchEvent(new Event('cancel')));
    await page.waitForTimeout(50);
    if(!page.url().includes('#/home')||await page.locator('.nd-create-flow--edit').count())throw new Error('Cancelling the native picker must leave the origin page unchanged.');
    if(createUploadRequests.length)throw new Error('Picker cancel triggered media upload network activity.');
    await page.locator('.nd-desktop-sidebar button[aria-label="Create/Post"]').click();
    const reopenedPicker=page.locator('input[type="file"]').last();
    await reopenedPicker.setInputFiles({name:'product.png',mimeType:'image/png',buffer:png});
    await page.waitForSelector('.nd-create-flow--edit',{timeout:8000});
    await page.waitForSelector('.nd-studio-canvas');
    if(createUploadRequests.length)throw new Error('Picking media triggered media upload network activity.');
    await page.locator('.nd-studio-bottom').getByRole('button',{name:'Next'}).click();
    await page.waitForSelector('.nd-create-details-page');
    if(createUploadRequests.length)throw new Error('Opening settings triggered media upload network activity.');
  }
  async function startProduct(title,price){
    await prepareCreateDetails();
    const lockedProductKind=page.locator('.nd-create-type-chips button').filter({hasText:'Product'});
    if(!(await lockedProductKind.isDisabled()))throw new Error('Product kind must be locked for an individual account.');
    await page.getByRole('button',{name:'Switch to a business profile'}).click();
    await page.getByRole('button',{name:'Add business profile',exact:true}).click();
    await page.waitForSelector('.nd-choice-grid');
    const accountChoices=page.locator('.nd-choice-grid button');
    if(await accountChoices.count()!==2||!(await accountChoices.nth(1).innerText()).includes('Business'))
      throw new Error('Business profile onboarding must offer a real Business account choice.');
    await accountChoices.nth(1).click();
    await page.getByRole('button',{name:'Continue',exact:true}).click();
    await page.getByRole('button',{name:'Check and continue',exact:true}).click();
    await page.getByRole('button',{name:'Continue',exact:true}).click();
    await page.getByRole('button',{name:'Skip for now',exact:true}).click();
    await page.waitForSelector('.nr-home-workspace');
    await page.waitForFunction(()=>localStorage.getItem('nodemia.accountType')==='Business',{timeout:5000});
    await prepareCreateDetails({navigate:false});
    const productKind=page.locator('.nd-create-type-chips button').filter({hasText:'Product'});
    if(await productKind.isDisabled())throw new Error('Product kind must unlock after creating a Business profile through onboarding.');
    await productKind.click();
    await page.waitForSelector('.nd-product-placement-field');
    await page.locator('.nd-field').filter({hasText:/Title/}).locator('input').fill(title);
    await page.locator('.nd-field').filter({hasText:/Price/}).locator('input').fill(String(price));
    await page.locator('.nd-field').filter({hasText:/Stock/}).locator('input').fill('12');
    await page.getByRole('radio',{name:/On the image/}).click();
    await page.waitForSelector('.nd-create-preview-product-overlay');
    if(await page.locator('.nd-create-preview-product-details').count())throw new Error('Business post preview must keep non-price details out of the media overlay.');
    await page.getByRole('button',{name:'Upload',exact:true}).click();
    const card=page.locator('.nd-post-card[data-post-id^="local-"]').filter({has:page.locator('.nd-post-head-overlay .nd-post-who strong', {hasText:'Section 15 Tester'})}).first();
    try {
      await card.waitFor({state:'visible',timeout:12000});
    } catch (error) {
      const state = await page.evaluate(() => ({
        url: location.href,
        posts: [...document.querySelectorAll('.nd-post-card')].map(node => ({
          id: node.getAttribute('data-post-id'),
          author: node.querySelector('.nd-post-head-overlay .nd-post-who strong')?.textContent?.trim() || '',
          text: (node.innerText || '').slice(0, 220)
        })),
        dialogs: [...document.querySelectorAll('#overlay-root [role="dialog"]')].map(node => (node.innerText || '').slice(0, 500)),
        notices: [...document.querySelectorAll('[role="status"], .nd-toast')].map(node => (node.textContent || '').trim()).filter(Boolean),
        accountType: localStorage.getItem('nodemia.accountType'),
        profileName: localStorage.getItem('nodemia.profileName'),
        storageBuckets: Object.keys(localStorage).filter(key=>key.startsWith('nodemia.social-store.v1:')).map(key=>({key,value:localStorage.getItem(key)?.slice(0,1400)})),
        feed: document.querySelector('.nd-home-feed-column')?.innerText.slice(0,1000) || ''
      }));
      throw new Error('Shared product post did not appear: ' + JSON.stringify(state) + ' | ' + error.message + ' | browser errors: ' + JSON.stringify(failures));
    }
    const id=await card.getAttribute('data-post-id');
    if(!(await card.locator('.nd-post-media-detail').isVisible())||await card.locator('.nd-product-details-below').count())throw new Error('Business post must show only title and price on media.');
    await card.getByRole('button',{name:'Details',exact:true}).click();
    if(await card.locator('.nd-post-details.is-open').count()!==1||!(await card.locator('.nd-post-details-inner').innerText()).includes('12 in stock'))
      throw new Error('The Details drawer must expose the stock chip outside the media overlay.');
    return id;
  }
  async function editProduct(id){
    await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('.nr-home-workspace');
    const card=page.locator('.nd-post-card[data-post-id="'+id+'"]');await card.waitFor({state:'visible',timeout:10000});
    await card.getByRole('button',{name:'More post options'}).click();await page.waitForSelector('#overlay-root .nd-anchored-menu-spotlight');
    await page.locator('#overlay-root .nd-anchored-menu-spotlight').getByRole('button',{name:'Edit',exact:true}).click();
    await page.waitForSelector('.nd-product-placement-field');
    const selected=await page.getByRole('radio',{name:/On the image/}).getAttribute('aria-checked');
    if(selected!=='true')throw new Error('Edit did not restore the required on-media business presentation for '+id);
    await page.getByRole('button',{name:'Upload',exact:true}).click();
    const updated=page.locator('.nd-post-card[data-post-id="'+id+'"]');await updated.waitFor({state:'visible',timeout:12000});
    if(await page.locator('.nd-post-card[data-post-id="'+id+'"]').count()!==1)throw new Error('Editing created a duplicate post instead of updating '+id);
    if(!(await updated.locator('.nd-post-media-detail').isVisible())||await updated.locator('.nd-product-details-below').count())throw new Error('Edited business post must retain title-and-price media overlay.');
    await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('.nr-home-workspace');
    const persisted=page.locator('.nd-post-card[data-post-id="'+id+'"]');
    await persisted.waitFor({state:'visible',timeout:10000});
    if(!(await persisted.locator('.nd-post-media-detail').isVisible()))throw new Error('Business media overlay did not persist after reload.');
  }
  const overlayId=await startProduct('Section 15 Lamp Overlay',12900);
  await editProduct(overlayId);
  if(failures.length)throw new Error('Browser errors: '+failures.join(' | '));
  console.log(JSON.stringify({passed:true,dark,profileDark,portalDark,overlayId,checks:['theme applies to Home/Profile/nav/portal','theme persists after reload','business title and price stay on media','stock and remaining product details open in the drawer','edit preserves the post id and media presentation']}));
} finally {await browser.close();}
