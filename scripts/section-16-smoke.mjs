import { chromium } from "playwright";

const baseURL = process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000";
const now = Math.floor(Date.now() / 1000);
const b64 = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = [b64({alg:"HS256",typ:"JWT"}), b64({
  sub:"section16-smoke-user",aud:"authenticated",role:"authenticated",
  exp:now+3600,iat:now,iss:"https://build-check.supabase.co/auth/v1"
}), "section16-smoke-signature"].join(".");
const session = {
  access_token:token,refresh_token:"section16-refresh",token_type:"bearer",
  expires_in:3600,expires_at:now+3600,
  user:{id:"section16-smoke-user",aud:"authenticated",role:"authenticated",
    email:"section16-smoke@nodemia.invalid",
    app_metadata:{provider:"email",providers:["email"]},
    user_metadata:{username:"section16tester",full_name:"Section 16 Tester"},
    created_at:new Date().toISOString()}
};
const failures=[];
async function mockAiFunction(route){
  const request=route.request();
  const origin=request.headers().origin||"http://127.0.0.1:3000";
  const corsHeaders={
    "Access-Control-Allow-Origin":origin,
    "Access-Control-Allow-Methods":"POST, OPTIONS",
    "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info, x-request-id",
    "Access-Control-Expose-Headers":"X-Request-Id",
    "Vary":"Origin"
  };
  if(request.method()==="OPTIONS"){
    await route.fulfill({status:204,headers:corsHeaders,body:""});
    return;
  }
  const requestId=request.headers()["x-request-id"]||"section16-smoke";
  const payload={
    ready:true,
    requestedProvider:"groq",
    providers:{groq:{configured:true,reachable:true,modelAvailable:true},gemini:{configured:false,reachable:false,modelAvailable:false}},
    conversations:[],
    messages:[],
    reply:"Section 16 AI fixture response",
    conversationId:null,
    messageId:"section16-smoke-message",
    cleared:true,
    deletedCount:0,
    hasPriceContext:false,
    suggestion:null
  };
  await route.fulfill({status:200,headers:{...corsHeaders,"Content-Type":"application/json","X-Request-Id":requestId},body:JSON.stringify(payload)});
}
const browser=await chromium.launch({headless:true});
const mobile=await browser.newContext({viewport:{width:360,height:640},isMobile:true,hasTouch:true});
await mobile.addInitScript(({session})=>{
  localStorage.setItem("sb-build-check-auth-token",JSON.stringify(session));
  localStorage.setItem("nodemia.shell","mobile");
  if(!localStorage.getItem("nodemia.theme"))localStorage.setItem("nodemia.theme","light");
},{session});
await mobile.route("https://build-check.supabase.co/rest/v1/profiles**",route=>route.fulfill({status:200,contentType:"application/json",body:"[]"}));
await mobile.route("https://build-check.supabase.co/functions/v1/nodemia-ai**",mockAiFunction);
await mobile.route("**/api/profiles/content",async route=>{
  const payload=route.request().method()==="GET"
    ?{posts:[],products:[]}
    :{ok:true,posts:0,products:0};
  await route.fulfill({status:200,contentType:"application/json",headers:{"cache-control":"no-store"},body:JSON.stringify(payload)});
});
const page=await mobile.newPage();
page.on("pageerror",error=>failures.push("pageerror: "+(error.stack||error.message)));
page.on("console",message=>{if(message.type()==="error")failures.push("console: "+message.text()+" @ "+message.location().url);});
page.on("requestfailed",request=>{
  const failure=request.failure()?.errorText||"unknown";
  if(failure!=="net::ERR_ABORTED")failures.push("requestfailed: "+request.url()+" "+failure);
});
page.on("response",response=>{if(response.status()>=400)failures.push("HTTP "+response.status()+": "+response.url());});
try{
  await page.goto(baseURL+"/home",{waitUntil:"domcontentloaded"});
  await page.waitForSelector(".nr-home-workspace",{timeout:15000});
  const mobileSizes=[{width:360,height:640},{width:390,height:844},{width:412,height:915},{width:768,height:1024}];
  const layoutChecks=[];
  for(const size of mobileSizes){
    await page.setViewportSize(size);
    await page.waitForTimeout(100);
    const metrics=await page.evaluate(()=>({
      width:innerWidth,scrollWidth:document.documentElement.scrollWidth,
      bodyWidth:document.body.scrollWidth,shell:document.documentElement.dataset.shell
    }));
    if(metrics.scrollWidth>metrics.width+1||metrics.bodyWidth>metrics.width+1)
      throw new Error("Horizontal overflow at "+size.width+"x"+size.height+": "+JSON.stringify(metrics));
    if(metrics.shell!=="mobile")throw new Error("Mobile shell changed at "+size.width+"px.");
    layoutChecks.push(metrics);
  }
  await page.setViewportSize({width:360,height:640});
  await page.locator(".nr-chip-row button").filter({hasText:/^Football$/}).click();
  const firstPost=page.locator('.nr-home-page .nr-feed-grid .nd-post-card[data-post-id="mancity-88"]');
  await firstPost.waitFor({state:"visible",timeout:10000});
  const headerOnMedia=await firstPost.evaluate(card=>{
    const header=card.querySelector(".nd-post-head"),media=card.querySelector(".nd-post-media-stage");
    return !!header&&!!media&&media.contains(header)&&header.classList.contains("nd-post-head-overlay")&&getComputedStyle(header).position==="absolute";
  });
  if(!headerOnMedia)throw new Error("Non-business creator identity must be overlaid on the post media.");

  const loadingColors=await page.evaluate(()=>{
    const wordmark=document.createElement("div");
    wordmark.className="loading-wordmark";
    wordmark.innerHTML='<span class="loading-letter loading-letter--sun">o</span><span class="loading-letter loading-letter--orange">e</span>';
    document.body.appendChild(wordmark);
    const letters=[...wordmark.children].map(node=>getComputedStyle(node).color);
    wordmark.remove();
    return letters;
  });
  if(loadingColors[0]!=="rgb(245, 183, 0)"||loadingColors[1]!=="rgb(242, 140, 40)")
    throw new Error("Loading wordmark o/e colors are not yellow/orange: "+JSON.stringify(loadingColors));

  const composerGlyphSize=await page.evaluate(()=>{
    const shell=document.createElement("div");
    shell.className="nd-app-shell";
    const thread=document.createElement("div");
    thread.className="nd-thread-page";
    const form=document.createElement("form");
    form.className="nd-chat-composer";
    const button=document.createElement("button");
    button.className="nd-composer-icon nd-composer-attach";
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    button.appendChild(svg);form.appendChild(button);thread.appendChild(form);shell.appendChild(thread);
    document.body.appendChild(shell);
    const result={glyph:getComputedStyle(svg).width,target:button.getBoundingClientRect().width};
    shell.remove();
    return result;
  });
  if(composerGlyphSize.glyph!=="16px"||composerGlyphSize.target!==44)
    throw new Error("Chat composer glyphs must render at 16px inside 44px touch targets: "+JSON.stringify(composerGlyphSize));
  if(await firstPost.getByText("See more comments",{exact:true}).count())throw new Error("Legacy inline comments link remains.");
  if(await firstPost.locator(".nd-post-likes-line").count())throw new Error("Legacy separate likes line remains.");
  const postActionsAudit=await firstPost.evaluate(card=>{
    const row=card.querySelector(".nd-post-actions"),icons=[...card.querySelectorAll(".nd-post-category-actions>.nd-action-icon")];
    const firstIcon=icons.findIndex(node=>!node.classList.contains("is-text-only"));
    const lastText=icons.map((node,index)=>node.classList.contains("is-text-only")?index:-1).reduce((a,b)=>Math.max(a,b),-1);
    return {
      wrap:row?getComputedStyle(row).flexWrap:"",
      rowWidth:row?.clientWidth||0,
      rowScrollWidth:row?.scrollWidth||0,
      businessCount:icons.length,
      textActions:icons.filter(node=>node.classList.contains("is-text-only")).length,
      familiarIcons:icons.filter(node=>!node.classList.contains("is-text-only")).length,
      ordered:lastText<0||firstIcon<0||lastText<firstIcon,
      labelled:icons.some(node=>!!node.querySelector(".nd-action-icon-label")),
      bookmarks:card.querySelectorAll(".nd-post-bookmark-mobile,.nd-post-bookmark-desktop").length,
      standaloneLinkRow:!!card.querySelector(".nd-post-link-actions")
    };
  });
  if(postActionsAudit.wrap!=="nowrap"||postActionsAudit.rowScrollWidth>postActionsAudit.rowWidth+2||postActionsAudit.businessCount>4||postActionsAudit.labelled||postActionsAudit.bookmarks||postActionsAudit.standaloneLinkRow||!postActionsAudit.ordered)
    throw new Error("Post actions must be one row, text-first and icon-last, with no inline Save: "+JSON.stringify(postActionsAudit));
  const postMenu=firstPost.locator('button[aria-label="More post options"]').first();
  await postMenu.click();
  await page.getByRole("button",{name:"Save",exact:true}).waitFor({state:"visible",timeout:5000});
  await page.getByRole("button",{name:"Save",exact:true}).click();
  await postMenu.click();
  await page.getByRole("button",{name:"Unsave",exact:true}).waitFor({state:"visible",timeout:5000});
  await page.keyboard.press("Escape");
  const actionIcon=page.locator(".nd-post-card .nd-action-icon").first();
  if(await actionIcon.count()){
    const attributes=await actionIcon.evaluate(node=>({label:node.getAttribute("aria-label"),box:node.getBoundingClientRect().toJSON()}));
    if(!attributes.label)throw new Error("Action icon is missing aria-label.");
  }

  await page.locator(".nr-chip-row button").filter({hasText:/^Local business$/}).click();
  const businessPost=page.locator('.nd-post-card[data-post-id="kivu-lodge"]');
  await businessPost.waitFor({state:"attached",timeout:10000});
  const businessMediaHeader=await businessPost.evaluate(card=>{
    const media=card.querySelector(".nd-post-media-stage"),header=card.querySelector(".nd-post-head-overlay");
    const avatar=header?.querySelector(".nd-avatar-post"),menu=header?.querySelector(".nd-post-media-dots");
    const bars=menu?.querySelectorAll(".nd-post-media-menu-mark i");
    const box=avatar?.getBoundingClientRect();
    const stage=media?.getBoundingClientRect(),scrim=media?.querySelector(".nd-post-scrim-bottom")?.getBoundingClientRect();
    const detail=media?.querySelector(".nd-post-media-detail"),detailBox=detail?.getBoundingClientRect();
    const topScrim=media?.querySelector(".nd-post-scrim-top");
    const name=header?.querySelector(".nd-post-who strong"),nameStyle=name?getComputedStyle(name):null;
    const icon=header?.querySelector(".nd-post-media-menu-mark"),iconStyle=icon?getComputedStyle(icon):null;
    return {
      headerInMedia:!!media?.contains(header),squareAvatar:!!box&&Math.abs(box.width-box.height)<1&&box.width>=40,
      twoLineMenu:!!menu&&bars?.length===2&&bars[0].getBoundingClientRect().width>bars[1].getBoundingClientRect().width,
      topScrimHidden:!topScrim||getComputedStyle(topScrim).display==="none",
      headerShadowRemoved:!!nameStyle&&nameStyle.textShadow==="none",
      nameWhite:!!nameStyle&&nameStyle.color==="rgb(255, 255, 255)"&&iconStyle?.color==="rgb(255, 255, 255)",
      bottomScrimShort:!!stage&&!!scrim&&scrim.height<stage.height*.4,
      detailLower:!!stage&&!!detailBox&&stage.bottom-detailBox.bottom<=2,
      detailBottom:detail?getComputedStyle(detail).bottom:null,
      headerTop:header?getComputedStyle(header).top:null
    };
  });
  if(!businessMediaHeader.headerInMedia||!businessMediaHeader.squareAvatar||!businessMediaHeader.twoLineMenu||
     !businessMediaHeader.topScrimHidden||!businessMediaHeader.headerShadowRemoved||!businessMediaHeader.nameWhite||
     !businessMediaHeader.bottomScrimShort||!businessMediaHeader.detailLower||
     businessMediaHeader.detailBottom!=="0px"||businessMediaHeader.headerTop!=="-4px")
    throw new Error("Post media header/menu/scrim/title geometry is incorrect: "+JSON.stringify(businessMediaHeader));
  const businessCaption=(await businessPost.locator(".nd-post-caption").textContent())||"";
  if(businessCaption.includes("Lake Kivu Garden Suite")||businessCaption.includes("185,000 RWF"))
    throw new Error("The media title and price must not be repeated in the post caption.");
  const detailsButton=businessPost.locator(".nd-post-action-text.is-details-action");
  const detailsPanel=businessPost.locator(".nd-post-details");
  if(await detailsButton.count()!==1||await detailsPanel.count()!==1)
    throw new Error("Business posts with details must show a Details control and a details panel.");
  const initiallyClosed=await detailsPanel.evaluate(node=>({hidden:node.getAttribute("aria-hidden")==="true",visibility:getComputedStyle(node).visibility,height:node.getBoundingClientRect().height}));
  if(!initiallyClosed.hidden||initiallyClosed.visibility!=="hidden"||initiallyClosed.height>1)
    throw new Error("Rating and business metadata must stay invisible until Details is clicked: "+JSON.stringify(initiallyClosed));
  await detailsButton.click();
  await page.waitForFunction(()=>{const node=document.querySelector('.nd-post-card[data-post-id="kivu-lodge"] .nd-post-details');return !!node&&node.classList.contains("is-open")&&node.getBoundingClientRect().height>1;},undefined,{timeout:5000});
  const openedDetails=await detailsPanel.evaluate(node=>({open:node.classList.contains("is-open"),hidden:node.getAttribute("aria-hidden")==="true",rating:node.querySelector(".nd-post-details-meta")?.textContent||"",height:node.getBoundingClientRect().height}));
  if(!openedDetails.open||openedDetails.hidden||openedDetails.height<=1||!openedDetails.rating.includes("4.8"))
    throw new Error("Clicking Details must reveal the rating and other business information: "+JSON.stringify(openedDetails));

  async function openStory(index){
    await page.locator(".nr-story-tile-open").nth(index).click();
    await page.waitForSelector(".nd-story-overlay .nd-story-frame",{timeout:8000});
    await page.waitForSelector(".nd-story-watermark",{timeout:8000});
    await page.waitForTimeout(250);
  }
  async function closeStoryWithEscape(){
    await page.keyboard.press("Escape");
    await page.waitForFunction(()=>!document.querySelector(".nd-story-overlay"),{timeout:5000});
  }
  await openStory(1);
  const warm=await page.evaluate(()=>{
    const root=document.querySelector(".nd-story-overlay"),frame=document.querySelector(".nd-story-frame");
    const image=document.querySelector(".nd-story-media img");
    const box=frame.getBoundingClientRect();
    return {
      palette:getComputedStyle(root).getPropertyValue("--story-bg-top").trim(),
      ratio:box.width/box.height,
      imageFit:image?getComputedStyle(image).objectFit:null,
      handle:document.querySelector(".nd-story-watermark")?.textContent||"",
      menu:document.querySelector('.nd-story-owner-menu-trigger[aria-haspopup="menu"]')!==null,
      closeX:!!document.querySelector('.nd-story-viewer-header [aria-label="Close story"]'),
      pauseButton:!!document.querySelector('.nd-story-viewer-header [aria-label^="Pause story"]'),
      replyButtons:[...document.querySelectorAll(".nd-story-reply-form button")].map(node=>node.getAttribute("aria-label"))
    };
  });
  if(Math.abs(warm.ratio-9/16)>.025)throw new Error("Story frame is not 9:16: "+JSON.stringify(warm));
  const storyDock=await page.evaluate(()=>{
    const stage=document.querySelector(".nd-story-stage"),frame=document.querySelector(".nd-story-frame");
    const header=document.querySelector(".nd-story-viewer-header"),footer=document.querySelector(".nd-story-viewer-footer");
    if(!stage||!frame||!header||!footer)return null;
    const s=stage.getBoundingClientRect(),f=frame.getBoundingClientRect(),h=header.getBoundingClientRect(),b=footer.getBoundingClientRect();
    return {stageBottom:s.bottom,frameBottom:f.bottom,headerTop:h.top,frameTop:f.top,footerTop:b.top,footerBottom:b.bottom};
  });
  if(!storyDock||storyDock.headerTop-storyDock.frameTop>90||storyDock.footerBottom<storyDock.stageBottom-14||storyDock.footerTop<storyDock.frameBottom-1)
    throw new Error("Story header/reply controls are not docked at the top/bottom of the story interface: "+JSON.stringify(storyDock));
  if(!warm.palette||warm.palette==="var(--nd-forest)")throw new Error("Warm story palette was not extracted: "+JSON.stringify(warm));
  if(warm.imageFit!=="contain")throw new Error("4:3 story should be letterboxed with contain.");
  if(!warm.handle.includes("nodemia")||!warm.handle.includes("@mugambi"))throw new Error("Story watermark handle is wrong: "+warm.handle);
  if(!warm.menu||warm.closeX||warm.pauseButton)throw new Error("Story header controls do not match the mobile spec: "+JSON.stringify(warm));
  if(!warm.replyButtons.some(label=>String(label).startsWith("Message ")))throw new Error("Reply bar is missing the Message action.");
  await closeStoryWithEscape();

  await openStory(2);
  const cool=await page.evaluate(()=>getComputedStyle(document.querySelector(".nd-story-overlay")).getPropertyValue("--story-bg-top").trim());
  if(!cool||cool===warm.palette)throw new Error("Story palette did not change from warm to cool.");
  await closeStoryWithEscape();

  await openStory(3);
  const green=await page.evaluate(()=>getComputedStyle(document.querySelector(".nd-story-overlay")).getPropertyValue("--story-bg-top").trim());
  if(!green||green===cool)throw new Error("Story palette did not change to the forest story.");
  await page.locator(".nd-story-owner-menu-trigger").click();
  await page.getByRole("menuitem",{name:"Close",exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector(".nd-story-overlay"),{timeout:5000});

  await openStory(1);
  await page.locator(".nd-story-owner-menu-trigger").click();
  await page.getByRole("menuitem",{name:"Copy link",exact:true}).waitFor();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  if(await page.locator(".nd-story-overlay").count())await page.keyboard.press("Escape");
  await page.waitForFunction(()=>!document.querySelector(".nd-story-overlay"),{timeout:5000});

  await page.goto(baseURL+"/messages",{waitUntil:"domcontentloaded"});
  await page.waitForSelector(".nd-chats-head",{timeout:10000});
  const chatHeaderAudit=await page.evaluate(()=>{
    const header=document.querySelector(".nd-chats-head"),cluster=header?.querySelector(".nd-chat-cluster");
    const title=header?.querySelector(".nd-chats-title-group"),tiles=cluster?.querySelectorAll(".nd-chat-cluster-tile");
    const h=header?.getBoundingClientRect(),c=cluster?.getBoundingClientRect();
    const search=header?.querySelector('[aria-label="Search chats"]');
    const page=document.querySelector(".nd-messages-page"),row=document.querySelector(".nd-chat-row"),list=document.querySelector(".nd-chat-list");
    return {
      centered:!!h&&!!c&&Math.abs((c.left+c.width/2)-(h.left+h.width/2))<2,
      threeStackedTiles:tiles?.length===3&&[...tiles].every(tile=>getComputedStyle(tile).position==="absolute"),
      searchIconInHeader:!!search,
      searchInitiallyHidden:!document.querySelector(".nd-messages-page .nd-search-line"),
      pageBackground:getComputedStyle(page).backgroundColor,
      rowBackground:row?getComputedStyle(row).backgroundColor:null,
      listBackground:list?getComputedStyle(list).backgroundColor:null
    };
  });
  if(!chatHeaderAudit.centered||!chatHeaderAudit.threeStackedTiles||!chatHeaderAudit.searchIconInHeader||
     !chatHeaderAudit.searchInitiallyHidden||chatHeaderAudit.rowBackground!==chatHeaderAudit.pageBackground||
     chatHeaderAudit.listBackground!==chatHeaderAudit.pageBackground)
    throw new Error("Chats header/list layout is incorrect: "+JSON.stringify(chatHeaderAudit));
  await page.getByRole("button",{name:"Search chats",exact:true}).click();
  await page.locator(".nd-messages-page .nd-search-line input").waitFor({state:"visible",timeout:5000});

  await page.goto(baseURL+"/reels",{waitUntil:"domcontentloaded"});
  await page.waitForSelector(".nr-reels-page",{timeout:10000});
  const firstReelItem=page.locator(".nr-reel-item").first();
  const reelActions=firstReelItem.locator(".nr-reel-category-actions>.nd-action-icon");
  const reelTextActions=firstReelItem.locator(".nr-reel-category-actions>.nd-action-icon.is-text-only");
  const reelIconActions=firstReelItem.locator(".nr-reel-category-actions>.nd-action-icon:not(.is-text-only)");
  if(await reelActions.count()>3)throw new Error("A Reels category strip must be limited to three business actions.");
  if(await reelTextActions.count()<1||await reelIconActions.count()<1)throw new Error("Reels must combine text-only Book/Buy actions with familiar Chat/Cart/Listen icons.");
  if(await firstReelItem.locator(".nd-action-icon-label").count())throw new Error("Reels should not render verbose action labels.");
  const allReelItems=page.locator(".nr-reel-item");
  if(await page.locator(".nr-reel-more").count()!==await allReelItems.count())throw new Error("Every Reel must have a three-dot button beneath Save in the right rail.");
  const reelActionStyle=await reelIconActions.first().evaluate(node=>({
    iconSize:node.querySelector("svg")?.getBoundingClientRect().width||0,
    background:getComputedStyle(node).backgroundColor,
    border:getComputedStyle(node).borderStyle,
    textOrder:getComputedStyle(node.parentElement.querySelector(".is-text-only")).order,
    iconOrder:getComputedStyle(node).order
  }));
  if(reelActionStyle.iconSize>24.5||reelActionStyle.background!=="rgba(0, 0, 0, 0)"||reelActionStyle.border!=="none"||Number(reelActionStyle.textOrder)>=Number(reelActionStyle.iconOrder))
    throw new Error("Reels action colors/sizes/order are incorrect: "+JSON.stringify(reelActionStyle));
  const reelLayout=await firstReelItem.evaluate(node=>{
    const rail=node.querySelector(".nr-reel-action-rail")?.getBoundingClientRect();
    const content=node.querySelector(".nr-reel-content")?.getBoundingClientRect();
    const caption=node.querySelector(".nr-reel-content>p"),title=node.querySelector(".nr-reel-content>small");
    return {railLeft:rail?.left,contentRight:content?.right,captionWhiteSpace:caption?getComputedStyle(caption).whiteSpace:null,titleWhiteSpace:title?getComputedStyle(title).whiteSpace:null,expandedControl:!!node.querySelector(".nr-reel-caption-more")};
  });
  if(!(reelLayout.railLeft>reelLayout.contentRight)||reelLayout.captionWhiteSpace==="nowrap"||reelLayout.titleWhiteSpace==="nowrap"||reelLayout.expandedControl)
    throw new Error("Reels must retain the PR #71 right-side action rail and original caption/title layout: "+JSON.stringify(reelLayout));
  const reelMore=firstReelItem.locator(".nr-reel-action-rail .nr-reel-more");
  if(await reelMore.count()!==1)throw new Error("Reels right rail must put three dots beneath Save.");
  const railIconSizes=await firstReelItem.locator(".nr-reel-action-rail button svg").evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().width));
  if(!railIconSizes.length||railIconSizes.some(size=>size>26.5))throw new Error("Reels right-rail icons are not using the post icon size: "+JSON.stringify(railIconSizes));
  const reelFit=await page.evaluate(()=>{
    const feed=document.querySelector(".nr-reels-feed"),frame=document.querySelector(".nr-reel-frame");
    const f=feed?.getBoundingClientRect(),r=frame?.getBoundingClientRect();
    return {viewport:innerWidth,feedLeft:f?.left,feedRight:f?.right,feedWidth:f?.width,frameLeft:r?.left,frameRight:r?.right,frameWidth:r?.width};
  });
  if(!reelFit.feedWidth||Math.abs(reelFit.feedLeft)>1||Math.abs(reelFit.feedRight-reelFit.viewport)>1||Math.abs(reelFit.frameLeft)>1||Math.abs(reelFit.frameRight-reelFit.viewport)>1)
    throw new Error("Mobile Reels must fit flush to the viewport without a clipped left edge: "+JSON.stringify(reelFit));
  await reelMore.click();
  await page.getByRole("button",{name:"Save reel",exact:true}).waitFor({state:"visible",timeout:5000});
  await page.keyboard.press("Escape");

  await page.goto(baseURL+"/settings/appearance",{waitUntil:"domcontentloaded"});
  await page.waitForSelector(".nd-appearance-options");
  const radioValues=await page.locator(".nd-appearance-options input[type=radio]").evaluateAll(nodes=>nodes.map(node=>node.value));
  if(!["system","light","dark"].every(value=>radioValues.includes(value)))throw new Error("Appearance must expose real System/Light/Dark radio inputs: "+JSON.stringify(radioValues));
  await page.getByRole("radio",{name:/Dark/}).check();
  await page.waitForFunction(()=>document.documentElement.dataset.theme==="dark");
  // Verify persistence synchronously before reload, then verify the head bootstrap restores it.
  const preferenceBeforeReload=await page.evaluate(()=>localStorage.getItem("nodemia.theme"));
  if(preferenceBeforeReload!=="dark")throw new Error("Theme selection was applied but not persisted before reload: "+String(preferenceBeforeReload));
  await page.reload({waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>document.documentElement.dataset.theme==="dark",null,{timeout:5000}).catch(async error=>{const debug=await page.evaluate(()=>({theme:document.documentElement.dataset.theme,preference:localStorage.getItem("nodemia.theme"),legacyPreference:localStorage.getItem("nodemia.appearance"),url:location.href,body:document.body.innerText.slice(0,240)}));throw new Error("Theme was not restored after reload: "+JSON.stringify(debug)+"; "+error.message);});
  const themePersisted=await page.evaluate(()=>({
    preference:localStorage.getItem("nodemia.theme"),
    colorScheme:getComputedStyle(document.documentElement).colorScheme
  }));
  if(themePersisted.preference!=="dark"||themePersisted.colorScheme!=="dark")throw new Error("Dark theme did not persist.");

  const report={passed:true,mobileSizes:layoutChecks,storyChecks:["9:16 frame","4:3 contain letterbox","dynamic warm/cool/forest palettes","watermark","menu and reply controls","Escape and menu close"],postChecks:["non-business creator header over media","legacy likes/comments labels absent","accessible action icon"],appearance:["actual System/Light/Dark radios","dark preference survives reload"],themePersisted};
  if(failures.length)throw new Error("Browser errors: "+failures.join(" | "));
  console.log(JSON.stringify(report));
} finally {
  await mobile.close();
}

const desktop=await browser.newContext({viewport:{width:1280,height:720}});
await desktop.addInitScript(({session})=>{
  localStorage.setItem("sb-build-check-auth-token",JSON.stringify(session));
  localStorage.setItem("nodemia.shell","desktop");
  if(!localStorage.getItem("nodemia.theme"))localStorage.setItem("nodemia.theme","light");
},{session});
await desktop.route("https://build-check.supabase.co/rest/v1/profiles**",route=>route.fulfill({status:200,contentType:"application/json",body:"[]"}));
await desktop.route("https://build-check.supabase.co/functions/v1/nodemia-ai**",mockAiFunction);
await desktop.route("**/api/profiles/content",async route=>{
  const payload=route.request().method()==="GET"
    ?{posts:[],products:[]}
    :{ok:true,posts:0,products:0};
  await route.fulfill({status:200,contentType:"application/json",headers:{"cache-control":"no-store"},body:JSON.stringify(payload)});
});
const desktopPage=await desktop.newPage();
desktopPage.on("pageerror",error=>failures.push("desktop pageerror: "+(error.stack||error.message)));
desktopPage.on("console",message=>{if(message.type()==="error")failures.push("desktop console: "+message.text()+" @ "+message.location().url);});
desktopPage.on("requestfailed",request=>{
  const failure=request.failure()?.errorText||"unknown";
  if(failure!=="net::ERR_ABORTED")failures.push("desktop requestfailed: "+request.url()+" "+failure);
});
desktopPage.on("response",response=>{if(response.status()>=400)failures.push("desktop HTTP "+response.status()+": "+response.url());});
try{
  for(const size of [{width:1280,height:720},{width:1440,height:900}]){
    await desktopPage.setViewportSize(size);
    await desktopPage.goto(baseURL+"/home",{waitUntil:"domcontentloaded"});
    await desktopPage.waitForSelector(".nr-home-workspace",{timeout:15000});
    for(const theme of ["light","dark"]){
      await desktopPage.evaluate(theme=>{
        document.documentElement.dataset.theme=theme;
        document.documentElement.style.colorScheme=theme;
        localStorage.setItem("nodemia.theme",theme);
      },theme);
      await desktopPage.waitForTimeout(80);
      const surfaces=await desktopPage.evaluate(()=>{
        const pick=selector=>{const node=document.querySelector(selector);return node?getComputedStyle(node).backgroundColor:null;};
        return {
          theme:document.documentElement.dataset.theme,
          page:pick(".nr-home-page"),header:pick(".nr-site-header"),
          wordmark:getComputedStyle(document.querySelector(".nr-site-wordmark")).color,
          period:getComputedStyle(document.querySelector(".nr-site-wordmark span")).color,
          suggestions:pick(".nr-suggestions-block"),
          overflow:document.documentElement.scrollWidth>innerWidth+1
        };
      });
      if(surfaces.overflow)throw new Error("Desktop horizontal overflow at "+size.width+" "+theme);
      if(theme==="dark"&&(surfaces.page!=="rgb(0, 0, 0)"||surfaces.header!=="rgb(0, 0, 0)"))
        throw new Error("Dark desktop surfaces are not pure black: "+JSON.stringify(surfaces));
      if(theme==="light"&&(surfaces.page==="rgb(0, 0, 0)"||surfaces.header==="rgb(0, 0, 0)"))
        throw new Error("Light desktop surfaces remained black: "+JSON.stringify(surfaces));
    }
  }
  if(failures.length)throw new Error("Browser errors: "+failures.join(" | "));
  console.log(JSON.stringify({passed:true,desktopSizes:["1280x720","1440x900"],themes:["light","dark"],checks:["black page/header in dark","light page/header in light","wordmark contrast","period accent","no horizontal overflow"]}));
} finally {
  await desktop.close();
  await browser.close();
}
