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
const failures=[];page.on('pageerror',e=>failures.push(e.stack||e.message));page.on('console',m=>{if(m.type()==='error')failures.push(m.text());});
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
  await page.locator('#overlay-root .nd-sheet-head button[aria-label="Close"]').click();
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

  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGOs2HKHARtgwio6aCUAmOMCGKlx9zIAAAAASUVORK5CYII=','base64');
  async function startProduct(title,price,placement){
    await page.goto(baseURL+'/home',{waitUntil:'domcontentloaded'});await page.waitForSelector('.nr-home-workspace');
    await page.locator('.nd-desktop-sidebar button[aria-label="Create/Post"]').click();await page.waitForSelector('#overlay-root .nd-bottom-sheet');
    await page.waitForSelector('#overlay-root .nd-create-dialog');
    await page.locator('#nd-create-desktop-file').setInputFiles({name:'product.png',mimeType:'image/png',buffer:png});
    await page.waitForSelector('.nd-create-selected-item');
    await page.waitForFunction(() => {
      const item = document.querySelector('.nd-create-selected-item');
      return item && item.getAttribute('data-media-status') !== 'uploading';
    }, { timeout: 30000 });
    const uploadStatus = await page.locator('.nd-create-selected-item').first().getAttribute('data-media-status');
    if (uploadStatus !== 'ready') {
      const mediaError = await page.locator('.nd-field-error').allTextContents();
      throw new Error('Test media did not finish uploading (' + uploadStatus + '): ' + mediaError.join(' | '));
    }
    await page.locator('.nd-create-dialog-footer button').click();
    await page.waitForSelector('.nd-create-details-page');
    await page.locator('.nd-create-type-chips button').filter({hasText:'Product'}).click();
    await page.waitForSelector('.nd-product-placement-field');
    await page.locator('.nd-field').filter({hasText:/Title/}).locator('input').fill(title);
    await page.locator('.nd-field').filter({hasText:/Price/}).locator('input').fill(String(price));
    await page.locator('.nd-field').filter({hasText:/Stock/}).locator('input').fill('12');
    await page.getByRole('radio',{name:placement==='media-overlay'?/On media/:/Details below media/}).click();
    if(placement==='media-overlay'){
      await page.waitForSelector('.nd-create-preview-product-overlay');
      if(await page.locator('.nd-create-preview-product-details').count())throw new Error('Duplicate product details shown for On media preview.');
    }else{
      await page.waitForSelector('.nd-create-preview-product-details');
      if(await page.locator('.nd-create-preview-product-overlay').count())throw new Error('Overlay shown for Details below preview.');
    }
    await page.getByRole('button',{name:'Share',exact:true}).click();
    const card=page.locator('.nd-post-card[data-post-id^="local-"]').filter({has:page.locator('.nd-post-caption strong', {hasText:'Section 15 Tester'})}).first();
    await card.waitFor({state:'visible',timeout:12000});
    const id=await card.getAttribute('data-post-id');
    if(placement==='media-overlay'){
      if(!(await card.locator('.nd-post-media-detail').isVisible())||await card.locator('.nd-product-details-below').count())throw new Error('Published On media post rendered the wrong placement.');
    }else{
      if(!(await card.locator('.nd-product-details-below').isVisible())||await card.locator('.nd-post-media-detail').count())throw new Error('Published Details below post rendered the wrong placement.');
    }
    return id;
  }
  async function editProduct(id,placement){
    await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('.nr-home-workspace');
    const card=page.locator('.nd-post-card[data-post-id="'+id+'"]');await card.waitFor({state:'visible',timeout:10000});
    await card.getByRole('button',{name:'More post options'}).click();await page.waitForSelector('#overlay-root .nd-anchored-menu-spotlight');
    await page.locator('#overlay-root .nd-anchored-menu-spotlight').getByRole('button',{name:'Edit',exact:true}).click();
    await page.waitForSelector('.nd-product-placement-field');
    const selected=await page.getByRole('radio',{name:placement==='media-overlay'?/On media/:/Details below media/}).getAttribute('aria-checked');
    if(selected!=='true')throw new Error('Edit did not restore '+placement+' for '+id);
    const target=placement==='media-overlay'?'details-below':'media-overlay';
    await page.getByRole('radio',{name:target==='media-overlay'?/On media/:/Details below media/}).click();
    await page.getByRole('button',{name:'Share',exact:true}).click();
    const updated=page.locator('.nd-post-card[data-post-id="'+id+'"]');await updated.waitFor({state:'visible',timeout:12000});
    if(await page.locator('.nd-post-card[data-post-id="'+id+'"]').count()!==1)throw new Error('Editing created a duplicate post instead of updating '+id);
    if(target==='media-overlay'){
      if(!(await updated.locator('.nd-post-media-detail').isVisible())||await updated.locator('.nd-product-details-below').count())throw new Error('Edited product did not switch to media overlay.');
    }else{
      if(!(await updated.locator('.nd-product-details-below').isVisible())||await updated.locator('.nd-post-media-detail').count())throw new Error('Edited product did not switch to details below.');
    }
    await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('.nr-home-workspace');
    const persisted=page.locator('.nd-post-card[data-post-id="'+id+'"]');await persisted.waitFor({state:'visible',timeout:10000});
    if(target==='media-overlay'&&!(await persisted.locator('.nd-post-media-detail').isVisible()))throw new Error('Media overlay choice did not persist after reload.');
    if(target==='details-below'&&!(await persisted.locator('.nd-product-details-below').isVisible()))throw new Error('Details below choice did not persist after reload.');
  }
  const overlayId=await startProduct('Section 15 Lamp Overlay',12900,'media-overlay');
  await editProduct(overlayId,'media-overlay');
  const belowId=await startProduct('Section 15 Lamp Details',15900,'details-below');
  await editProduct(belowId,'details-below');
  if(failures.length)throw new Error('Browser errors: '+failures.join(' | '));
  console.log(JSON.stringify({passed:true,dark,profileDark,portalDark,overlayId,belowId,checks:['theme applies to Home/Profile/nav/portal','theme persists after reload','both product placements preview and publish','edit restores saved choice','edit updates same post id','placement persists after reload']}));
} finally {await browser.close();}
