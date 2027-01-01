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
await context.route("https://build-check.supabase.co/functions/v1/nodemia-ai**",async route=>{
  const requestBody=route.request().postDataJSON()||{};
  const payload=requestBody.action==="history"
    ? (requestBody.conversationId?{conversation:null,conversations:[]}:{conversations:[]})
    : requestBody.action==="classify_post"
      ? {hasPriceContext:false,suggestion:null}
      : {ok:true,reply:"",messages:[]};
  await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(payload)});
});
const failures=[];
const createUploadRequests=[];
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==','base64');
page.on('request',request=>{
  if(request.url().includes('/api/media')||request.url().includes('/storage/v1/object/'))createUploadRequests.push(request.url());
});
const createSubmitLogs=[];page.on('pageerror',e=>failures.push(e.stack||e.message));page.on('console',m=>{if(m.type()==='error')failures.push(m.text());if(m.text().includes('[Create Submit]'))createSubmitLogs.push(m.text());});
page.on('response',response=>{if(response.status()>=400)failures.push('HTTP '+response.status()+': '+response.url());});
page.on('requestfailed',request=>{
  const error=request.failure()?.errorText||'unknown';
  if(error==="net::ERR_ABORTED")return;
  failures.push('REQUEST '+error+': '+request.url());
});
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
  await page.locator('.nd-desktop-sidebar button[aria-label="Create/Post"]').click();
  const darkThemePicker=page.locator('input[type="file"]').last();
  await darkThemePicker.setInputFiles({name:'theme-preview.png',mimeType:'image/png',buffer:png});
  await page.waitForSelector('.nd-create-flow--edit');
  const editorDark=await page.locator('.nd-create-flow--edit').evaluate(n=>({bg:getComputedStyle(n).backgroundColor,color:getComputedStyle(n).color}));
  if(editorDark.bg==='rgb(255, 255, 255)')throw new Error('Create editor did not inherit dark theme: '+JSON.stringify(editorDark));
  await page.locator('.nd-studio-header button[aria-label="Close create flow"]').click();
  const darkDiscard=page.getByRole('alertdialog',{name:'Discard post?'});
  await darkDiscard.waitFor({state:'visible',timeout:5000});
  await darkDiscard.getByRole('button',{name:'Discard',exact:true}).click();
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

  async function prepareCreateDetails({navigate=true,deepChecks=false}={}) {
    if(navigate)await page.goto(baseURL+'/home',{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.nr-home-workspace');
    const createSelector='.nd-desktop-sidebar button[aria-label="Create/Post"]';
    const originUrl=page.url();
    await page.locator(createSelector).click();
    let picker=page.locator('input[type="file"]').last();
    await picker.waitFor({state:'attached',timeout:5000});
    const pickerConfig=await picker.evaluate(input=>({accept:input.accept,multiple:input.multiple}));
    if(pickerConfig.accept!=="image/*,video/*"||!pickerConfig.multiple)
      throw new Error('Native multi-file picker configuration is incorrect: '+JSON.stringify(pickerConfig));
    await picker.evaluate(input=>input.dispatchEvent(new Event('cancel')));
    await page.waitForTimeout(50);
    const cancelAudit=await page.evaluate(()=>({
      url:location.href,
      editor:!!document.querySelector('.nd-create-flow--edit'),
      details:!!document.querySelector('.nd-create-details-page')
    }));
    if(page.url()!==originUrl||cancelAudit.editor||cancelAudit.details)
      throw new Error('Cancelling the native picker must leave the origin page unchanged: '+JSON.stringify({originUrl,...cancelAudit}));
    if(createUploadRequests.length)throw new Error('Picker cancel triggered media upload network activity.');
    await page.locator(createSelector).click();
    picker=page.locator('input[type="file"]').last();
    await picker.setInputFiles({name:'product.png',mimeType:'image/png',buffer:png});
    await page.waitForSelector('.nd-create-flow--edit',{timeout:8000});
    await page.waitForSelector('.nd-studio-canvas');
    if(createUploadRequests.length)throw new Error('Picking media triggered media upload network activity.');

    if(deepChecks){
      await page.locator('.nd-studio-header button[aria-label="Close create flow"]').click();
      const editorDiscard=page.getByRole('alertdialog',{name:'Discard post?'});
      await editorDiscard.waitFor({state:'visible',timeout:5000});
      await editorDiscard.getByRole('button',{name:'Keep editing',exact:true}).click();
      await page.locator('.nd-studio-bottom').getByRole('button',{name:'Next'}).click();
      await page.waitForSelector('.nd-create-details-page');
      await page.locator('.nd-create-fields textarea').first().fill('Back and forth draft preservation test');
      await page.locator('.nd-create-details-close').click();
      const settingsDiscard=page.getByRole('alertdialog',{name:'Discard post?'});
      await settingsDiscard.waitFor({state:'visible',timeout:5000});
      await settingsDiscard.getByRole('button',{name:'Keep editing',exact:true}).click();
      await page.locator('.nd-create-details-header-row .nd-screen-header button').first().click();
      await page.waitForSelector('.nd-create-flow--edit');
      if(await page.locator('.nd-studio-thumb-item').count()!==1)throw new Error('Going back from settings lost the selected media.');
      await page.locator('.nd-studio-bottom').getByRole('button',{name:'Next'}).click();
      await page.waitForSelector('.nd-create-details-page');
      const preserved=await page.locator('.nd-create-fields textarea').first().inputValue();
      if(preserved!=='Back and forth draft preservation test')throw new Error('Caption was lost while moving between Edit and Settings: '+preserved);
      await page.locator('.nd-create-details-close').click();
      const finalDiscard=page.getByRole('alertdialog',{name:'Discard post?'});
      await finalDiscard.waitFor({state:'visible',timeout:5000});
      await finalDiscard.getByRole('button',{name:'Discard',exact:true}).click();
      await page.waitForSelector('.nr-home-workspace');
      await page.waitForSelector('.nd-create-details-page',{state:'detached',timeout:8000});
      await page.waitForSelector('.nd-create-flow--edit',{state:'detached',timeout:8000});
      if(createUploadRequests.length)throw new Error('Discarding a draft triggered media upload network activity.');

      await page.locator(createSelector).click();
      picker=page.locator('input[type="file"]').last();
      await picker.setInputFiles({name:'product.png',mimeType:'image/png',buffer:png});
      await page.waitForSelector('.nd-create-flow--edit',{timeout:8000});
      const assets=await page.locator('#nd-create-add-media-input').evaluate(async(input,pngBase64)=>{
        const width=1500,height=1500;
        const canvas=document.createElement('canvas');
        canvas.width=width;canvas.height=height;
        const ctx=canvas.getContext('2d');
        const data=ctx.createImageData(width,height);
        let seed=0x13579bdf;
        for(let offset=0;offset<data.data.length;offset+=4){
          seed=(Math.imul(seed,1664525)+1013904223)>>>0;
          data.data[offset]=seed&255;
          data.data[offset+1]=(seed>>>8)&255;
          data.data[offset+2]=(seed>>>16)&255;
          data.data[offset+3]=255;
        }
        ctx.putImageData(data,0,0);
        const largePhoto=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Large test photo could not be generated.')),'image/png'));
        if(largePhoto.size<5*1024*1024||largePhoto.size>25*1024*1024)
          throw new Error('Generated test photo must be between 5 MB and 25 MB: '+largePhoto.size);
        const pngBytes=Uint8Array.from(atob(pngBase64),ch=>ch.charCodeAt(0));
        const extraPhoto=new Blob([pngBytes],{type:'image/png'});
        if(typeof MediaRecorder==='undefined'||typeof HTMLCanvasElement.prototype.captureStream!=='function')
          throw new Error('This Chromium runner does not support the generated video fixture.');
        const videoCanvas=document.createElement('canvas');
        videoCanvas.width=320;videoCanvas.height=240;
        const videoContext=videoCanvas.getContext('2d');
        const stream=videoCanvas.captureStream(12);
        const recorder=new MediaRecorder(stream,{mimeType:'video/webm'});
        const chunks=[];
        const stopped=new Promise((resolve,reject)=>{
          recorder.ondataavailable=event=>{if(event.data?.size)chunks.push(event.data);};
          recorder.onerror=()=>reject(new Error('Video fixture recording failed.'));
          recorder.onstop=resolve;
        });
        recorder.start();
        for(let frame=0;frame<18;frame++){
          videoContext.fillStyle='rgb('+((frame*17)%255)+','+((frame*29)%255)+','+((frame*43)%255)+')';
          videoContext.fillRect(0,0,videoCanvas.width,videoCanvas.height);
          await new Promise(resolve=>setTimeout(resolve,85));
        }
        recorder.stop();
        await stopped;
        stream.getTracks().forEach(track=>track.stop());
        const videoBlob=new Blob(chunks,{type:'video/webm'});
        if(!videoBlob.size)throw new Error('Generated video fixture is empty.');
        const transfer=new DataTransfer();
        transfer.items.add(new File([largePhoto],'large-photo-over-5mb.png',{type:'image/png'}));
        transfer.items.add(new File([extraPhoto],'second-photo.png',{type:'image/png'}));
        transfer.items.add(new File([videoBlob],'short-video.webm',{type:'video/webm'}));
        input.files=transfer.files;
        input.dispatchEvent(new Event('change',{bubbles:true}));
        return {largePhotoBytes:largePhoto.size,extraPhotoBytes:extraPhoto.size,videoBytes:videoBlob.size};
      },png.toString('base64'));
      await page.waitForFunction(()=>document.querySelectorAll('.nd-studio-thumb-item').length===4,{timeout:12000});
      if(createUploadRequests.length)throw new Error('Adding several photos and a video triggered storage network activity.');
      await page.locator('.nd-studio-remove-item').first().click();
      await page.waitForFunction(()=>document.querySelectorAll('.nd-studio-thumb-item').length===3,{timeout:5000});
      await page.locator('.nd-studio-bottom').getByRole('button',{name:'Next'}).click();
      await page.waitForSelector('.nd-create-details-page');
      await page.waitForFunction(()=>document.querySelectorAll('.nd-create-selected-preview-item').length===3,{timeout:8000});
      if(!(await page.locator('.nd-create-video-note').count()))throw new Error('Video size and transcoding limitation note is missing from settings.');
      await page.locator('.nd-create-fields textarea').first().fill('Deep create smoke test caption');
      await page.locator('.nd-create-details-header-row .nd-screen-header button').first().click();
      await page.waitForSelector('.nd-create-flow--edit');
      if(await page.locator('.nd-studio-thumb-item').count()!==3)throw new Error('Going back from settings lost some selected media items.');
      await page.locator('.nd-studio-bottom').getByRole('button',{name:'Next'}).click();
      await page.waitForSelector('.nd-create-details-page');
      if(await page.locator('.nd-create-fields textarea').first().inputValue()!=='Deep create smoke test caption')
        throw new Error('Caption was not restored after returning to media settings.');
      if(createUploadRequests.length)throw new Error('Media settings triggered media upload network activity.');

      await page.evaluate(()=>{
        window.__ndOriginalObjectStorePut=IDBObjectStore.prototype.put;
        window.__ndFailNextMediaObjectWrite=true;
        IDBObjectStore.prototype.put=function(...args){
          if(window.__ndFailNextMediaObjectWrite&&this.name==='objects'){
            window.__ndFailNextMediaObjectWrite=false;
            throw new DOMException('Injected IndexedDB object write failure for retry smoke.','QuotaExceededError');
          }
          return window.__ndOriginalObjectStorePut.apply(this,args);
        };
      });
      await page.getByRole('button',{name:'Upload',exact:true}).click();
      await page.waitForFunction(()=>document.querySelector('.nd-create-upload-row')?.innerText.includes('Failed'),{timeout:20000});
      const failedRow=page.locator('.nd-create-upload-row').first();
      const failureText=await failedRow.innerText();
      if(!failureText.includes('Request ID:')||!failureText.includes('Retry'))
        throw new Error('Failed upload must show a request ID and Retry: '+failureText);
      await failedRow.getByRole('button',{name:'Retry',exact:true}).click();
      await page.waitForFunction(()=>document.querySelector('.nd-create-upload-row')?.innerText.includes('Done'),{timeout:20000});
      const compressionAudit=await failedRow.evaluate(node=>({
        stage:node.getAttribute('data-stage'),
        beforeBytes:Number(node.getAttribute('data-before-bytes')),
        afterBytes:Number(node.getAttribute('data-after-bytes')),
        text:node.innerText
      }));
      if(!compressionAudit.beforeBytes||!compressionAudit.afterBytes||compressionAudit.afterBytes>=compressionAudit.beforeBytes)
        throw new Error('The >5 MB photo was not compressed to a smaller file: '+JSON.stringify({compressionAudit,assets}));
      console.log('CREATE_COMPRESSION_RESULT '+JSON.stringify({
        beforeBytes:compressionAudit.beforeBytes,
        afterBytes:compressionAudit.afterBytes,
        beforeMB:Number((compressionAudit.beforeBytes/1048576).toFixed(2)),
        afterMB:Number((compressionAudit.afterBytes/1048576).toFixed(2)),
        otherPhotoBytes:assets.extraPhotoBytes,
        videoBytes:assets.videoBytes
      }));
      await page.getByRole('button',{name:'Upload',exact:true}).click();
      await page.waitForTimeout(12000);
      if(!await page.locator('.nr-home-workspace').count())throw new Error('Upload did not navigate Home. Checkpoints: '+JSON.stringify(createSubmitLogs)+' Current page: '+(await page.locator('.nd-create-details-page').innerText()).slice(0,1200));
      const createdPost=page.locator('.nd-post-card').filter({hasText:'Deep create smoke test caption'}).first();
      await createdPost.waitFor({state:'visible',timeout:12000});
      if(!(await createdPost.locator('.nd-post-media-carousel').count()))
        throw new Error('The uploaded multi-media post did not show its media carousel.');
      if(createUploadRequests.length)throw new Error('The local-storage Create smoke unexpectedly issued remote media upload requests.');
    }else{
      await page.locator('.nd-studio-bottom').getByRole('button',{name:'Next'}).click();
      await page.waitForSelector('.nd-create-details-page');
      if(createUploadRequests.length)throw new Error('Opening settings triggered media upload network activity.');
    }
  }

  async function startProduct(title,price){
    await prepareCreateDetails({deepChecks:true});
    await prepareCreateDetails({navigate:false});
    try {
      await page.locator('.nd-studio-bottom').getByRole('button',{name:'Next'}).click({timeout:8000});
    } catch (error) {
      const state = await page.evaluate(() => ({
        url: location.href,
        editor: !!document.querySelector('.nd-create-flow--edit'),
        details: !!document.querySelector('.nd-create-details-page'),
        bottom: document.querySelector('.nd-studio-bottom')?.innerText || null,
        buttons: [...document.querySelectorAll('.nd-studio-bottom button')].map(button => ({text:button.innerText,disabled:button.disabled,aria:button.getAttribute('aria-label')})),
        pageText: (document.body.innerText || '').slice(-1800)
      }));
      throw new Error('Could not advance the second Create editor to settings: ' + JSON.stringify(state) + ' | ' + error.message);
    }
    await page.waitForSelector('.nd-create-details-page');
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
    if(await productKind.getAttribute('aria-pressed')!=='true')throw new Error('Selecting Product did not activate the product post type.');
    await page.waitForSelector('.nd-product-placement-field');
    await page.locator('.nd-field').filter({hasText:/Title/}).locator('input').fill(title);
    await page.locator('.nd-field').filter({hasText:/Price/}).locator('input').fill(String(price));
    await page.locator('.nd-field').filter({hasText:/Stock/}).locator('input').fill('12');
    await page.getByRole('radio',{name:/On the image/}).click();
    await page.locator('.nd-create-preview > summary').click();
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
  console.log(JSON.stringify({passed:true,dark,profileDark,editorDark,overlayId,checks:['theme applies to Home/Profile/nav/Create editor','theme persists after reload','business title and price stay on media','stock and remaining product details open in the drawer','edit preserves the post id and media presentation']}));
} finally {await browser.close();}
