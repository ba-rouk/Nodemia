import { chromium } from "playwright";

const baseURL = process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000";
const widths = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 768, height: 900 },
  { width: 900, height: 700 },
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 180, height: 320 } // 200% zoom equivalent of a 360px CSS viewport
];

const now = Math.floor(Date.now() / 1000);
const b64url = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = [
  b64url({ alg: "HS256", typ: "JWT" }),
  b64url({
    sub: "viewport-smoke-user",
    aud: "authenticated",
    role: "authenticated",
    exp: now + 3600,
    iat: now,
    iss: "https://build-check.supabase.co/auth/v1"
  }),
  "viewport-smoke-signature"
].join(".");
const session = {
  access_token: token,
  refresh_token: "viewport-smoke-refresh-token",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: now + 3600,
  user: {
    id: "viewport-smoke-user",
    aud: "authenticated",
    role: "authenticated",
    email: "viewport-smoke@nodemia.invalid",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: { username: "viewporttester", full_name: "Viewport Tester", bio: "Profile test bio", avatar_url: "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2080%2080%22%3E%3Crect%20width%3D%2280%22%20height%3D%2280%22%20fill%3D%22%230d9488%22%2F%3E%3Ccircle%20cx%3D%2240%22%20cy%3D%2230%22%20r%3D%2214%22%20fill%3D%22%23fff%22%2F%3E%3Cpath%20d%3D%22M12%2078c2-18%2016-28%2028-28s26%2010%2028%2028%22%20fill%3D%22%23fff%22%2F%3E%3C%2Fsvg%3E" },
    created_at: new Date().toISOString()
  }
};

async function assertProfileThemeContrast(page, expectedTheme) {
  await page.goto(baseURL + "/profile", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".nr-profile-sheet-wide .nr-profile-section h2", { timeout: 8000 });
  const audit=await page.evaluate(()=>{
    const panel=document.querySelector(".nr-profile-sheet-wide");
    const pick=selector=>panel?.querySelector(selector);
    const parse=value=>{
      const canvas=document.createElement("canvas");canvas.width=1;canvas.height=1;
      const ctx=canvas.getContext("2d");ctx.fillStyle=value;ctx.fillRect(0,0,1,1);
      return [...ctx.getImageData(0,0,1,1).data].slice(0,3).map(v=>v/255);
    };
    const lum=color=>{
      const rgb=parse(color).map(v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2));
      return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
    };
    const contrast=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
    const background=getComputedStyle(panel).backgroundColor;
    const heading=pick(".nr-profile-section h2"),website=pick(".nr-profile-url>span"),active=pick(".nr-profile-tabs button.is-active");
    const profileName=document.querySelector(".nr-profile-header .nr-profile-name");
    const profileBio=document.querySelector(".nr-profile-header .nr-profile-bio");
    const mood=document.querySelector(".nr-profile-sheet-wide .nr-mood");
    return {
      theme:document.documentElement.dataset.theme,
      background,
      headingContrast:heading?contrast(getComputedStyle(heading).color,background):0,
      websiteContrast:website?contrast(getComputedStyle(website).color,background):0,
      activeTabContrast:active?contrast(getComputedStyle(active).color,background):0,
      profileName:profileName?.textContent?.trim()||"",
      profileBio:profileBio?.textContent?.trim()||"",
      bioWhiteSpace:profileBio?getComputedStyle(profileBio).whiteSpace:"",
      moodBoardsVisible:!!document.querySelector(".nr-profile-sheet-wide .nr-mood-row"),
      moodBoardCount:panel?.querySelectorAll(".nr-mood").length||0,
      themeTextColor:getComputedStyle(panel).color
    };
  });
  if(audit.theme!==expectedTheme||audit.headingContrast<4.5||audit.websiteContrast<4.5||audit.activeTabContrast<4.5||!audit.profileName||!audit.profileBio||audit.bioWhiteSpace!=="nowrap"||!audit.moodBoardsVisible||audit.moodBoardCount!==4)
    throw new Error("Profile content/theme styling does not follow "+expectedTheme+" theme: "+JSON.stringify(audit));
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: widths[0] });
await context.addInitScript(({ savedSession }) => {
  localStorage.setItem("sb-build-check-auth-token", JSON.stringify(savedSession));
  if (!localStorage.getItem("nodemia.shell")) localStorage.setItem("nodemia.shell", "mobile");
}, { savedSession: session });

async function installProfileApiMocks(browserContext) {
  await browserContext.route("**/api/profiles**", async route => {
    const request=route.request(),url=new URL(request.url()),path=url.pathname;
    if(path==="/api/profiles/content"){
      return route.fulfill({
        status:200,
        contentType:"application/json",
        headers:{"cache-control":"no-store"},
        body:JSON.stringify(request.method()==="GET"?{posts:[],products:[]}:{ok:true,posts:0,products:0})
      });
    }
    if(path==="/api/profiles"){
      return route.fulfill({status:200,contentType:"application/json",headers:{"cache-control":"no-store"},body:JSON.stringify({profiles:[]})});
    }
    const username=decodeURIComponent(path.split("/").filter(Boolean).at(-1)||"").toLowerCase();
    if(username==="not-a-registered-account"){
      return route.fulfill({
        status:200,
        contentType:"application/json",
        headers:{"cache-control":"no-store"},
        body:JSON.stringify({profile:null})
      });
    }
    return route.fulfill({
      status:200,
      contentType:"application/json",
      headers:{"cache-control":"no-store"},
      body:JSON.stringify({profile:{
        id:"viewport-smoke-user",
        username:username||"viewporttester",
        displayName:"Viewport Tester",
        bio:"Profile test bio",
        avatarUrl:"",
        coverUrl:"",
        website:"",
        location:"",
        accountType:"Individual",
        verified:false,
        followers:0,
        following:0,
        moodBoards:[],
        highlights:[],
        posts:[],
        products:[]
      }})
    });
  });
}

await installProfileApiMocks(context);
const page = await context.newPage();
await context.route("https://build-check.supabase.co/rest/v1/profiles**", route => route.fulfill({
  status: 200,
  contentType: "application/json",
  body: "[]"
}));
const failures = [];
page.on("pageerror", error => failures.push("pageerror: " + error.stack));
page.on("console", message => { if (message.type() === "error") failures.push("console: " + message.text()); });
page.on("requestfailed", request => {
  const errorText = request.failure()?.errorText || "";
  // Media requests commonly abort when a story video is paused or unmounted.
  if (errorText === "net::ERR_ABORTED") return;
  failures.push("request failed: " + request.url() + " " + errorText);
});
page.on("response", response => {
  if (response.status() >= 400) {
    failures.push("HTTP " + response.status() + ": " + response.url());
  }
});

try {
  await page.goto(baseURL, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  const initialState = await page.evaluate(() => ({
    title: document.title,
    body: (document.body?.innerText || "").slice(0, 1200),
    storageKeys: Object.keys(localStorage),
    appShell: !!document.querySelector(".nd-app-shell"),
    authScreen: !!document.querySelector(".auth-screen"),
    loadingScreen: !!document.querySelector(".loading-screen")
  }));
  if (!initialState.appShell) {
    const stack = failures.find(item => item.startsWith("pageerror:")) || "";
    const location = stack.match(/(\/_next\/static\/chunks\/[^:]+\.js):(\d+):(\d+)/);
    let codeContext = null;
    if (location) {
      const response = await page.request.get(baseURL + location[1]);
      if (response.ok()) {
        const source = await response.text();
        const sourceLines = source.split(/\r?\n/);
        const lineNumber = Number(location[2]);
        const column = Number(location[3]);
        const sourceLine = sourceLines[lineNumber - 1] || "";
        codeContext = {
          file: location[1],
          line: lineNumber,
          column,
          aroundFailure: sourceLine.slice(Math.max(0, column - 2200), column + 2200),
          declarationSnippets: source.split("aN").slice(0, 12).map(part => part.slice(-120, 120))
        };
      }
    }
    throw new Error("Signed-in UI runtime failure: " + JSON.stringify({ initialState, failures, codeContext }));
  }
  await page.waitForSelector(".nr-stories-row", { timeout: 15000 });
  const suggestionsBlock=page.locator(".nr-suggestions-block");
  if(await suggestionsBlock.count())await suggestionsBlock.first().waitFor({state:"visible",timeout:5000});
  const mobileHomeHierarchy=await page.evaluate(()=>{
    const categories=document.querySelector(".nr-home-page .nr-chip-row.nr-sticky-chips");
    const chip=categories?.querySelector(".nr-chip");
    const story=document.querySelector(".nr-home-page .nr-story-square");
    return {categoryHeight:categories?.getBoundingClientRect().height||0,chipHeight:chip?.getBoundingClientRect().height||0,storyWidth:story?.getBoundingClientRect().width||0,storyHeight:story?.getBoundingClientRect().height||0};
  });
  if(mobileHomeHierarchy.categoryHeight>48||mobileHomeHierarchy.chipHeight>34||mobileHomeHierarchy.storyWidth<70||mobileHomeHierarchy.storyHeight<70)
    throw new Error("Mobile Home hierarchy should keep categories compact and story tiles larger: "+JSON.stringify(mobileHomeHierarchy));

  const feedHeaderMotion=await page.evaluate(async()=>{
    const viewport=document.querySelector(".nd-app-viewport");
    const home=document.querySelector(".nr-home-page");
    const header=home?.querySelector(".nr-site-header");
    const categories=home?.querySelector(".nr-chip-row.nr-sticky-chips");
    if(!viewport||!home||!header||!categories)return {supported:false,reason:"Live feed header elements were not found."};
    const maxScroll=viewport.scrollHeight-viewport.clientHeight;
    if(maxScroll<180)return {supported:false,reason:"Feed fixtures do not provide enough scrollable content.",maxScroll};
    const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    viewport.scrollTop=0;
    await frame();
    const topVisible=home.dataset.headerHidden!=="true";
    const reservedHeight=viewport.scrollHeight;
    viewport.scrollTop=140;
    await frame();
    const downHidden=home.dataset.headerHidden==="true";
    const hiddenCategoryTop=categories.getBoundingClientRect().top;
    const hiddenHeaderStyle=getComputedStyle(header);
    const hiddenCategoryStyle=getComputedStyle(categories);
    const hiddenHeight=viewport.scrollHeight;
    for(let index=0;index<8;index++){
      viewport.scrollTop+=index%2===0?4:-4;
      await frame();
    }
    const stableDuringSmallReversals=home.dataset.headerHidden==="true";
    viewport.scrollTop=112;
    await frame();
    const shownOnUp=home.dataset.headerHidden!=="true";
    const shownHeaderStyle=getComputedStyle(header);
    viewport.scrollTop=0;
    await frame();
    const shownAtTop=home.dataset.headerHidden!=="true";
    return {
      supported:true,
      maxScroll,
      topVisible,
      downHidden,
      hiddenCategoryTop,
      stableDuringSmallReversals,
      shownOnUp,
      shownAtTop,
      reservedHeight,
      hiddenHeight,
      headerTransition:shownHeaderStyle.transitionProperty,
      headerTransform:shownHeaderStyle.transform,
      categoryTransform:hiddenCategoryStyle.transform,
      hiddenHeaderTransform:hiddenHeaderStyle.transform
    };
  });
  if(!feedHeaderMotion.supported||!feedHeaderMotion.topVisible||!feedHeaderMotion.downHidden||!feedHeaderMotion.stableDuringSmallReversals||!feedHeaderMotion.shownOnUp||!feedHeaderMotion.shownAtTop||feedHeaderMotion.hiddenCategoryTop>8||Math.abs(feedHeaderMotion.hiddenHeight-feedHeaderMotion.reservedHeight)>1||!feedHeaderMotion.headerTransition.includes("transform")||feedHeaderMotion.hiddenHeaderTransform==="none"||feedHeaderMotion.categoryTransform==="none")
    throw new Error("Feed header motion flickered, jumped or failed to replace the header: "+JSON.stringify(feedHeaderMotion));

  const typePage=await context.newPage();
  try {
    await typePage.goto(baseURL + "/?dev=1#/dev/type", { waitUntil: "domcontentloaded" });
    await typePage.waitForSelector(".nd-type-dev-page .nd-type-demo", { timeout: 10000 });
    await typePage.evaluate(()=>document.fonts.ready);
    const typeViewports=[
      {width:360,height:640},{width:390,height:844},
      {width:768,height:1024},{width:1440,height:900}
    ];
    for(const theme of ["light","dark"]){
      await typePage.evaluate(value=>{
        document.documentElement.dataset.theme=value;
        document.documentElement.style.colorScheme=value;
      },theme);
      for(const viewport of typeViewports){
        await typePage.setViewportSize(viewport);
        await typePage.waitForTimeout(100);
        const audit=await typePage.evaluate(()=>{
          const root=document.documentElement;
          const body=getComputedStyle(document.body);
          const input=document.querySelector(".nd-type-demo input.t-input");
          const appbar=document.querySelector(".nd-type-demo .t-appbar");
          const title=document.querySelector(".nd-type-demo .t-title");
          const section=document.querySelector(".nd-type-demo .t-section");
          const code=document.querySelector(".nd-type-demo pre");
          const codeFace=code?getComputedStyle(code).fontFamily:"";
          const prose=document.querySelector(".nd-type-demo .prose");
          return {
            width:root.clientWidth,scrollWidth:root.scrollWidth,
            bodyFont:body.fontFamily,codeFont:codeFace,
            inputSize:input?parseFloat(getComputedStyle(input).fontSize):0,
            appbarSize:appbar?parseFloat(getComputedStyle(appbar).fontSize):0,
            titleSize:title?parseFloat(getComputedStyle(title).fontSize):0,
            sectionSize:section?parseFloat(getComputedStyle(section).fontSize):0,
            codeWrap:code?getComputedStyle(code).whiteSpace:"",
            hasParagraph:!!prose?.querySelector("p"),
            hasList:!!prose?.querySelector("ul li"),
            hasOrdered:!!prose?.querySelector("ol li"),
            hasInlineCode:!!prose?.querySelector("code"),
            hasLink:prose?.querySelector("a")?.rel==="noopener noreferrer",
            hasQuote:!!prose?.querySelector("blockquote")
          };
        });
        if(audit.scrollWidth>audit.width+1)throw new Error("Typography dev page horizontal overflow in "+theme+" at "+viewport.width+"x"+viewport.height+": "+JSON.stringify(audit));
        if(audit.inputSize<16||audit.appbarSize<16||audit.titleSize<19||audit.sectionSize<12||audit.codeWrap!=="pre-wrap"||!audit.hasParagraph||!audit.hasList||!audit.hasOrdered||!audit.hasInlineCode||!audit.hasLink||!audit.hasQuote)
          throw new Error("Typography dev preview failed role or rich-text checks in "+theme+" at "+viewport.width+"x"+viewport.height+": "+JSON.stringify(audit));
      }
    }
    await typePage.setViewportSize({width:360,height:640});
    await typePage.evaluate(()=>{document.documentElement.style.fontSize="200%";});
    const zoomAudit=await typePage.evaluate(()=>({width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth}));
    if(zoomAudit.scrollWidth>zoomAudit.width+1)throw new Error("Typography dev page overflows at 200% root font size: "+JSON.stringify(zoomAudit));
  } finally {
    await typePage.close();
  }
  await page.goto(baseURL, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".nr-stories-row", { timeout: 10000 });

  for (const theme of ["light", "dark"]) {
    await page.evaluate(value => {
      document.documentElement.dataset.theme = value;
      document.documentElement.style.colorScheme = value;
    }, theme);
    for (const viewport of widths) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(250);
      const dimensions = await page.evaluate(() => ({
        innerWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth
      }));
      if (dimensions.documentWidth > dimensions.innerWidth + 1 || dimensions.bodyWidth > dimensions.innerWidth + 1) {
        throw new Error("Horizontal page overflow in " + theme + " theme at " + viewport.width + "x" + viewport.height + ": " + JSON.stringify(dimensions));
      }
    }
    await page.setViewportSize({ width: 360, height: 640 });
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    const largeTextDimensions = await page.evaluate(() => ({
      innerWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth
    }));
    await page.evaluate(() => { document.documentElement.style.removeProperty("font-size"); });
    if (largeTextDimensions.documentWidth > largeTextDimensions.innerWidth + 1 || largeTextDimensions.bodyWidth > largeTextDimensions.innerWidth + 1) {
      throw new Error("Horizontal page overflow with 200% root text sizing in " + theme + " theme: " + JSON.stringify(largeTextDimensions));
    }
  }

  await page.setViewportSize(widths[0]);
  const mobileShellAfterResize = await page.evaluate(() => ({ shell: document.documentElement.dataset.shell, sidebar: (() => { const node = document.querySelector(".nd-desktop-sidebar"); return node ? { display: getComputedStyle(node).display, pointerEvents: getComputedStyle(node).pointerEvents } : null; })() }));
  if (mobileShellAfterResize.shell !== "mobile" || mobileShellAfterResize.sidebar?.display !== "none") throw new Error("Mobile shell changed or desktop navigation became visible after viewport resizing: " + JSON.stringify(mobileShellAfterResize));
  const followButton = page.locator(".nr-suggestion-card .nr-suggestion-follow").first();
  if (await followButton.count()) {
    await followButton.click();
    if ((await followButton.innerText()).trim() !== "Following") throw new Error("Follow state did not update to Following.");
    await followButton.click();
    if ((await followButton.innerText()).trim() !== "Follow") throw new Error("Follow state did not toggle back to Follow.");
  }

  const shareButton = page.locator('.nd-post-card button[aria-label="Share post"]').first();
  if (await shareButton.count()) {
    await shareButton.click();
    await page.waitForSelector(".nd-bottom-sheet .nd-share-layout", { timeout: 8000 });
    // Measure after the sheet entrance transition; the initial translateY(25px)
    // animation frame intentionally starts below its final viewport position.
    await page.waitForTimeout(250);
    const sharePanel = await page.locator(".nd-bottom-sheet").boundingBox();
    if (!sharePanel || sharePanel.y < 0 || sharePanel.y + sharePanel.height > widths[0].height + 1) {
      throw new Error("Share sheet is outside the 320x568 viewport.");
    }
    await page.getByRole("button", { name: "Close" }).last().click();
    await page.waitForSelector(".nd-sheet-backdrop", { state: "detached", timeout: 5000 });
  }

  const storyTile = page.locator(".nr-story-tile-open").nth(1);
  if (await storyTile.count()) {
    await storyTile.click();
    await page.waitForTimeout(500);
    const storyDebug = await page.evaluate(() => ({
      storyTiles: [...document.querySelectorAll(".nr-story-tile-open")].map(node => ({ label: node.innerText, disabled: node.disabled, rect: (() => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })() })),
      storyOverlay: (() => { const node = document.querySelector(".nd-story-overlay[role=dialog]"); return node ? { label: node.getAttribute("aria-label"), display: getComputedStyle(node).display, visibility: getComputedStyle(node).visibility, rect: (() => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })() } : null; })(),
      bodyText: (document.body.innerText || "").slice(-1200)
    }));
    if (!storyDebug.storyOverlay) throw new Error("Story tile click did not open viewer: " + JSON.stringify({ storyDebug, failures }));
    await page.waitForSelector(".nd-story-overlay[role=dialog]", { timeout: 8000 });
    await page.keyboard.press("Escape");
    await page.waitForSelector(".nd-story-overlay", { state: "detached", timeout: 5000 });
  }

  await page.evaluate(() => { window.location.hash = "#/reels"; });
  await page.waitForSelector(".nr-reels-feed", { timeout: 8000 });
  await page.waitForTimeout(500);
  const reelGeometry = await page.evaluate(() => {
    const feed = document.querySelector(".nr-reels-feed");
    const nav = document.querySelector(".nd-unified-nav-wrap");
    const feedRect = feed?.getBoundingClientRect();
    const navRect = nav?.getBoundingClientRect();
    return {
      feedBottom: feedRect?.bottom ?? null,
      navTop: nav && getComputedStyle(nav).display !== "none" ? navRect?.top ?? null : null,
      viewportHeight: window.innerHeight
    };
  });
  if (reelGeometry.navTop !== null && Math.abs(reelGeometry.feedBottom - reelGeometry.navTop) > 2) {
    throw new Error("Reels feed does not end at the navigation edge: " + JSON.stringify(reelGeometry));
  }

  await page.evaluate(() => { window.location.hash = "#/home"; });
  const floatingIconAudit=await page.evaluate(()=>{
    const nav=document.querySelector(".nd-unified-bottom-nav>button:not(.nd-unified-ai) svg.icon");
    const action=document.querySelector(".nd-post-social-actions button svg.icon");
    return {navWidth:nav?.getBoundingClientRect().width||0,navHeight:nav?.getBoundingClientRect().height||0,actionWidth:action?.getBoundingClientRect().width||0,navFill:nav?getComputedStyle(nav).fill:"",actionFill:action?getComputedStyle(action).fill:"",navColor:nav?getComputedStyle(nav).color:"",actionColor:action?getComputedStyle(action).color:""};
  });
  if(floatingIconAudit.navWidth<25.5||floatingIconAudit.navHeight<25.5||floatingIconAudit.navFill!=="none"||
     (floatingIconAudit.actionWidth>0&&(floatingIconAudit.actionWidth<21.5||floatingIconAudit.actionFill!=="none"||floatingIconAudit.navColor!==floatingIconAudit.actionColor)))
    throw new Error("Floating navigation icons must use the same enlarged outline style and color as visible post actions: "+JSON.stringify(floatingIconAudit));

  // Switch the same desktop browser session to its explicit desktop shell.
  // Shell selection is locked at navigation time and must not follow viewport width.
  await page.evaluate(() => { localStorage.setItem("nodemia.shell", "desktop"); });
  // Desktop-only workspace checks. These assertions run after the mobile flows
  // and explicitly verify that the screenshot layout is not applied to mobile.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(baseURL + "/home", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".nr-home-workspace", { timeout: 12000 });
  await page.waitForSelector(".nr-home-notifications", { state: "visible", timeout: 8000 });
  const sidebar = page.locator(".nd-desktop-sidebar");
  if (!(await sidebar.isVisible())) throw new Error("Desktop left navigation is not visible on Home.");
  const desktopFloatingNavigation = await page.evaluate(() => {
    const selectors = [".nd-unified-nav-wrap", ".nd-floating-controls", ".nd-bottom-nav", ".nd-ai-fab"];
    return selectors.filter(selector => [...document.querySelectorAll(selector)].some(node => {
      const style = getComputedStyle(node), rect = node.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
    }));
  });
  if (desktopFloatingNavigation.length) {
    throw new Error("Floating navigation must be removed on desktop: " + desktopFloatingNavigation.join(", "));
  }
  await sidebar.hover();
  await page.waitForTimeout(250);
  const expandedWidth = await sidebar.evaluate(node => node.getBoundingClientRect().width);
  const homeLabel = sidebar.getByText("Home", { exact: true });
  if (expandedWidth < 200 || !(await homeLabel.isVisible())) {
    throw new Error("Desktop sidebar did not expand with text labels on hover: " + expandedWidth);
  }
  const desktopHome = await page.evaluate(() => ({
    columns: getComputedStyle(document.querySelector(".nr-home-workspace")).gridTemplateColumns,
    posts: document.querySelectorAll(".nr-home-page .nr-feed-grid .nd-post-card").length,
    notifications: !!document.querySelector(".nr-home-notifications")
  }));
  if (!desktopHome.notifications) throw new Error("Desktop Home notifications layout did not render: " + JSON.stringify(desktopHome));
  const productCard=page.locator(".nr-home-page .nr-feed-grid .nd-post-card").first();
  if (await productCard.count()) {
    await productCard.waitFor({state:"visible",timeout:8000});
    if(!(await productCard.locator(".nd-post-media-detail").isVisible()))throw new Error("Commerce details are not overlaid on the real post media.");
    const productActions=productCard.locator(".nd-post-category-actions>.nd-action-icon");
    const postActionAudit=await productCard.evaluate(card=>{
      const row=card.querySelector(".nd-post-actions"),icons=[...card.querySelectorAll(".nd-post-category-actions>.nd-action-icon")];
      const socialIcon=card.querySelector(".nd-post-social-actions svg");
      return {
        wrap:row?getComputedStyle(row).flexWrap:"",
        rowWidth:row?.clientWidth||0,
        rowScrollWidth:row?.scrollWidth||0,
        actionCount:icons.length,
        anyLabels:icons.some(node=>!!node.querySelector(".nd-action-icon-label")),
        textOnlyCount:icons.filter(node=>node.classList.contains("is-text-only")).length,
        textBeforeIcons:icons.filter(node=>node.classList.contains("is-text-only")).every((node,index)=>icons.findIndex(entry=>!entry.classList.contains("is-text-only"))<0||index<icons.findIndex(entry=>!entry.classList.contains("is-text-only"))),
        actionIconSize:icons.find(node=>!node.classList.contains("is-text-only"))?.querySelector("svg")?.getBoundingClientRect().width||0,
        socialIconSize:socialIcon?.getBoundingClientRect().width||0,
        bookmarks:card.querySelectorAll(".nd-post-bookmark-mobile,.nd-post-bookmark-desktop").length
      };
    });
    if(await productActions.count()>4||postActionAudit.actionCount>4||postActionAudit.anyLabels||postActionAudit.bookmarks||postActionAudit.wrap!=="nowrap"||postActionAudit.rowScrollWidth>postActionAudit.rowWidth+2||postActionAudit.actionIconSize>24.5||postActionAudit.socialIconSize>24.5||postActionAudit.textOnlyCount<1||!postActionAudit.textBeforeIcons)
      throw new Error("Post actions must fit one row, show no Save/labels, and cap business icons at four: "+JSON.stringify(postActionAudit));
    const businessPostChrome=await productCard.evaluate(card=>({header:!!card.querySelector(".nd-post-head.nd-post-head-overlay"),dots:!!card.querySelector(".nd-post-head-overlay .nd-post-media-dots"),squareAvatar:(()=>{const box=card.querySelector(".nd-post-head-overlay .nd-avatar-post")?.getBoundingClientRect();return !!box&&box.width>0&&box.height>0&&Math.abs(box.width-box.height)<1;})(),media:!!card.querySelector(".nd-post-media-stage"),overlay:!!card.querySelector(".nd-post-media-detail")}));
    if(!businessPostChrome.header||!businessPostChrome.dots||!businessPostChrome.squareAvatar||!businessPostChrome.media||!businessPostChrome.overlay)
      throw new Error("Business posts must show the square creator identity and three-dot menu in the media header while retaining media title/price: "+JSON.stringify(businessPostChrome));
    const postDetails=productCard.locator(".nd-post-details");
    if(await postDetails.isVisible())throw new Error("Rating/specification details must be hidden before the Details action is clicked.");
    await productCard.getByRole("button",{name:"Details",exact:true}).click();
    await page.waitForFunction(()=>{const node=document.querySelector('[data-post-id] .nd-post-details');return !!node&&getComputedStyle(node).visibility==="visible";},undefined,{timeout:3000});
    if(!(await postDetails.isVisible()))throw new Error("Post details did not become visible after clicking Details.");
    await productCard.getByRole("button",{name:"Hide details",exact:true}).click();
    await page.waitForFunction(()=>{const node=document.querySelector('[data-post-id] .nd-post-details');return !!node&&getComputedStyle(node).visibility==="hidden";},undefined,{timeout:3000});
    const postChrome=await productCard.evaluate(card=>{
      const stage=card.querySelector(".nd-post-media-stage"),detail=card.querySelector(".nd-post-media-detail");
      return {top:getComputedStyle(card).borderTopWidth,bottom:getComputedStyle(card).borderBottomWidth,detailLeft:detail?parseFloat(getComputedStyle(detail).left):999,caption:card.querySelector(".nd-post-caption")?.innerText||""};
    });
    if(postChrome.top!=="0px"||postChrome.bottom!=="0px"||postChrome.detailLeft!==8)throw new Error("Post containers must have no top/bottom borders and title/price must sit closer to the media left edge: "+JSON.stringify(postChrome));
    if(postChrome.caption.includes("Minimal Desk Lamp")||postChrome.caption.includes("75,000"))throw new Error("Media title/price must not be repeated in the post description: "+postChrome.caption);
    const postActions=await productCard.locator(".nd-post-actions").evaluate(node=>({wrap:getComputedStyle(node).flexWrap,width:node.getBoundingClientRect().width,scrollWidth:node.scrollWidth}));
    if(postActions.wrap!=="nowrap"||postActions.scrollWidth>postActions.width+2)throw new Error("Post engagement row wraps or causes horizontal overflow: "+JSON.stringify(postActions));

  }
  const overlayStoryTile=page.locator(".nr-story-tile-open").nth(1);
  if (await overlayStoryTile.count()) {
    await overlayStoryTile.click();
    await page.waitForSelector(".nd-story-overlay .nd-story-stage",{timeout:8000});
    const storyOverlayAudit=await page.evaluate(()=>{const stage=document.querySelector(".nd-story-stage"),head=stage?.querySelector(".nd-story-viewer-header"),footer=stage?.querySelector(".nd-story-viewer-footer"),progress=stage?.querySelector(".nd-story-progress");return {headPosition:head?getComputedStyle(head).position:"",footerPosition:footer?getComputedStyle(footer).position:"",hasProgress:!!progress,headerInsideStage:!!head&&stage.contains(head),footerInsideStage:!!footer&&stage.contains(footer)};});
    if(storyOverlayAudit.headPosition!=="absolute"||storyOverlayAudit.footerPosition!=="absolute"||!storyOverlayAudit.hasProgress||!storyOverlayAudit.headerInsideStage||!storyOverlayAudit.footerInsideStage)throw new Error("Story controls are not floating over the story media: "+JSON.stringify(storyOverlayAudit));
    await page.locator(".nd-story-desktop-close[aria-label='Close story viewer']").click();
    await page.waitForSelector(".nd-story-overlay",{state:"detached",timeout:5000});
  }
  const categories=page.locator(".nr-home-page .nr-chip-row.nr-sticky-chips");
  if(!(await categories.isVisible()))throw new Error("Desktop feed category row is missing.");
  await page.getByRole("button",{name:"Football",exact:true}).click();
  if(!(await categories.getByRole("button",{name:"Football",exact:true}).getAttribute("aria-pressed")==="true"))throw new Error("Feed category selection is not wired to the active feed state.");
  await page.getByRole("button",{name:"For you",exact:true}).click();


  await page.goto(baseURL + "/messages", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".nd-chat-desktop-thread .nd-chat-empty-state", { timeout: 12000 });
  const desktopMessages = await page.evaluate(() => {
    const grid = document.querySelector(".nd-messages-layout");
    const list = document.querySelector(".nd-chat-list-pane");
    const story = document.querySelector(".nd-chat-story-photo");
    const chat = document.querySelector(".nd-chat-desktop-thread");
    const emptyState = chat?.querySelector(".nd-chat-empty-state");
    const lr = list?.getBoundingClientRect(), sr = story?.getBoundingClientRect(), cr = chat?.getBoundingClientRect();
    return {
      columns: grid ? getComputedStyle(grid).gridTemplateColumns : "",
      listWidth: lr?.width ?? 0,
      chatWidth: cr?.width ?? 0,
      storyWidth: sr?.width ?? 0,
      storyHeight: sr?.height ?? 0,
      threadVisible: !!emptyState,
      storyTrayCount: document.querySelectorAll(".nd-chat-story-photo").length
    };
  });
  if (!desktopMessages.threadVisible || desktopMessages.chatWidth < desktopMessages.listWidth) {
    throw new Error("Desktop Messages split layout failed: " + JSON.stringify(desktopMessages));
  }
  if (desktopMessages.storyTrayCount !== 0) {
    throw new Error("The story tray should be omitted on desktop Messages: " + JSON.stringify(desktopMessages));
  }

  // Verify deep links reload through the app's catch-all route and restore the
  // selected chat without requiring a prior in-app navigation.
  await page.goto(baseURL + "/messages", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".nd-chat-desktop-thread .nd-chat-empty-state", { timeout: 12000 });

  // Desktop Create flow: modal, multi-media preview, type-specific form fields,
  // and discard confirmation.
  await page.goto(baseURL + "/home", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".nr-home-workspace", { timeout: 12000 });
  await page.locator(".nd-desktop-sidebar").hover();
  const createNavigation = page.getByRole("button", { name: "Create/Post" });
  await createNavigation.click();
  try {
    await page.waitForSelector(".nd-create-dialog", { timeout: 8000 });
  } catch (error) {
    const state = await page.evaluate(() => ({
      shell: document.documentElement.dataset.shell,
      shellPreference: localStorage.getItem("nodemia.shell"),
      route: document.querySelector(".nd-app-shell")?.getAttribute("data-route"),
      sidebarButtons: [...document.querySelectorAll(".nd-desktop-sidebar button")].map(button => ({ label: button.innerText, aria: button.getAttribute("aria-label"), expanded: button.getAttribute("aria-expanded") })),
      sheets: [...document.querySelectorAll(".nd-bottom-sheet")].map(sheet => sheet.innerText.slice(0, 400)),
      createDialog: !!document.querySelector(".nd-create-dialog"),
      createMenu: !!document.querySelector(".nd-create-menu"),
      body: document.body.innerText.slice(-900)
    }));
    throw new Error("Desktop Create dialog did not open: " + JSON.stringify(state));
  }
  await page.locator("#nd-create-desktop-file").setInputFiles({
    name: "nodemia-test.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64")
  });
  try {
    await page.waitForSelector(".nd-create-selected-item", { timeout: 8000 });
  } catch (error) {
    const state = await page.evaluate(() => ({
      pickerErrors: [...document.querySelectorAll(".nd-create-dialog .nd-field-error")].map(node=>node.textContent),
      mediaItems: window.nodemiaMediaAudit ? "audit available" : "no audit helper",
      body: document.querySelector(".nd-create-dialog")?.innerText.slice(-700) || ""
    }));
    throw new Error("Selected media did not appear after file upload: " + JSON.stringify(state));
  }
  await page.locator(".nd-create-dialog-footer").getByRole("button", { name: "Next" }).first().click();
  await page.waitForSelector(".nd-studio-formats", { timeout: 8000 });
  await page.getByRole("group", { name: "Choose post type" }).getByRole("button", { name: "Post" }).click();
  await page.locator(".nd-create-dialog-footer").getByRole("button", { name: "Next" }).click();
  await page.waitForSelector(".nd-create-flow--edit", { timeout: 8000 });
  await page.locator(".nd-studio-bottom").getByRole("button", { name: "Next" }).click();
  await page.waitForSelector(".nd-create-details-page", { timeout: 8000 });
  const detailsAudit = await page.locator(".nd-create-details-page").first().evaluate(node => ({
    format: node.getAttribute("data-create-format"),
    storyOnly: node.classList.contains("nd-story-create-details"),
    hasTypeChips: !!node.querySelector(".nd-create-type-chips"),
    text: (node.innerText || "").slice(0, 900)
  }));
  if (detailsAudit.format !== "post" || !detailsAudit.hasTypeChips) {
    throw new Error("Create flow did not preserve Post details after Edit: " + JSON.stringify(detailsAudit));
  }
  const productKind = page.locator(".nd-create-type-chips button").filter({ hasText: "Product" }).first();
  const productCount = await productKind.count();
  if (productCount !== 1) {
    const detailsDom = await page.locator(".nd-create-details-page").evaluateAll(nodes => nodes.map(node => ({
      format: node.getAttribute("data-create-format"),
      visible: !!(node.offsetWidth || node.offsetHeight || node.getClientRects().length),
      classes: node.className,
      typeButtons: Array.from(node.querySelectorAll(".nd-create-type-chips button")).map(button => ({
        text: button.textContent,
        disabled: button.disabled,
        hidden: button.hidden,
        ariaHidden: button.getAttribute("aria-hidden")
      }))
    })));
    throw new Error("Product option missing. Details DOM: " + JSON.stringify(detailsDom));
  }
  if (!(await productKind.isDisabled())) throw new Error("Product kind should remain locked until a business profile is created.");
  await page.locator(".nd-create-type-chips").getByRole("button", { name: "Just sharing" }).click();
  await page.getByRole("button", { name: "Add song" }).waitFor({ state: "visible", timeout: 5000 });
  await page.locator(".nd-create-fields textarea").fill("Unsaved acceptance-test caption");
  await page.locator(".nd-sheet-head button[aria-label='Close']").click();
  const discardDialog = page.getByRole("alertdialog", { name: "Discard post?" });
  await discardDialog.waitFor({ state: "visible", timeout: 5000 });
  await discardDialog.getByRole("button", { name: "Discard", exact: true }).click();
  await page.waitForSelector(".nr-home-workspace", { timeout: 8000 });
  await page.waitForSelector(".nd-create-dialog", { state: "detached", timeout: 8000 });
  await page.waitForSelector(".nd-sheet-backdrop", { state: "detached", timeout: 8000 });

  // Exercise post menu and Saved only when this account has an actual post.
  const postMenuButtons = page.locator('button[aria-label="More post options"]');
  const postMenuCount = await postMenuButtons.count();
  if (postMenuCount) {
    const productMenu = postMenuButtons.first();
    try {
      await productMenu.click({ timeout: 5000 });
    } catch (error) {
      const interactionGeometry = await page.evaluate(() => {
        const post = document.querySelector(".nr-feed-grid .nd-post-card, .nr-feed-grid .nr-post");
        const button = document.querySelector('button[aria-label="More post options"]');
        const feed = document.querySelector(".nr-home-page .nr-feed-grid");
        const panel = document.querySelector(".nr-home-notifications");
        const viewport = document.querySelector(".nd-app-viewport");
        const shell = document.querySelector(".nd-app-shell");
        const workspace = document.querySelector(".nr-home-workspace");
        const homePage = document.querySelector(".nr-home-page");
        const rect = node => {
          if (!node) return null;
          const r = node.getBoundingClientRect();
          const s = getComputedStyle(node);
          return { left:r.left, right:r.right, top:r.top, bottom:r.bottom, width:r.width, height:r.height, position:s.position, zIndex:s.zIndex, display:s.display, pointerEvents:s.pointerEvents, marginLeft:s.marginLeft, paddingLeft:s.paddingLeft, transform:s.transform, leftStyle:s.left };
        };
        const b = button?.getBoundingClientRect();
        const hit = b ? document.elementFromPoint(b.left+b.width/2,b.top+b.height/2) : null;
        const viewportRules = [...document.styleSheets].flatMap(sheet => {
          try { return [...sheet.cssRules].map(rule => rule.cssText).filter(text => text.includes("nd-app-viewport") && (text.includes("sidebar-expanded") || text.includes("data-shell"))); }
          catch { return []; }
        }).slice(-30);
        return { shellClasses:shell?.className, rootShell:document.documentElement.dataset.shell, viewportWidth:innerWidth, documentWidth:document.documentElement.scrollWidth, viewportRules, shell:rect(shell), viewport:rect(viewport), workspace:rect(workspace), homePage:rect(homePage), post:rect(post), button:rect(button), feed:rect(feed), notifications:rect(panel), hit:hit?{tag:hit.tagName,cls:hit.className,aria:hit.getAttribute("aria-label")}:null };
      });
      throw new Error("Desktop post control was blocked: " + JSON.stringify(interactionGeometry) + " | " + error.message);
    }
    await page.waitForSelector(".nd-anchored-menu-spotlight", { timeout: 5000 });
    const saveAction = page.getByRole("button", { name: "Save", exact: true });
    const unsaveAction = page.getByRole("button", { name: "Unsave", exact: true });
    if (await saveAction.count()) {
      await saveAction.click();
    } else if (!(await unsaveAction.count())) {
      throw new Error("The post menu did not expose a Save or Unsave action.");
    }
    await page.goto(baseURL + "/saved", { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".nd-saved-page", { timeout: 8000 });
    if (!(await page.locator(".nd-saved-page .nd-post-card").count())) {
      throw new Error("Saved page did not show the post saved from Home.");
    }
  }

  // Explore switches from popular media to accounts-first search results.
  await page.goto(baseURL + "/explore", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".nd-explore-search-page", { timeout: 8000 });
  const exploreInput = page.locator(".nd-explore-search-page input[type=search]");
  await exploreInput.fill("kigali");
  await page.waitForTimeout(400);
  const accountResults=await page.locator(".nd-search-account-result").count();
  if(accountResults&&!(await page.getByText("Accounts", { exact: true }).isVisible())) {
    throw new Error("Explore search results are not grouped under Accounts.");
  }
  await exploreInput.press("Escape");
  await page.waitForSelector(".nd-explore-search-page", { state:"visible", timeout:8000 });

  // Notifications tabs and read action.
  await page.goto(baseURL + "/notifications", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".nd-notifications-page", { timeout: 8000 });
  for (const tab of ["All", "Follows", "Comments", "Orders"]) {
    await page.getByRole("button", { name: tab, exact: true }).waitFor({ state: "visible" });
  }
  await page.getByRole("button", { name: "Orders", exact: true }).click();

  // Owner-only website action must not appear on another account's profile.
  await page.goto(baseURL + "/profile", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".nr-profile-page", { timeout: 8000 });
  await page.getByRole("button", { name: "Edit website" }).waitFor({ state: "visible" });
  await page.getByRole("tab", { name: "Saved", exact: true }).click();
  await page.waitForSelector(".nr-saved-profile-panel", { timeout: 5000 });
  await page.goto(baseURL + "/u/not-a-registered-account", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".nr-profile-page", { timeout: 8000 });
  if (await page.getByRole("button", { name: "Edit website" }).count() ||
      await page.getByRole("button", { name: "Publish" }).count()) {
    throw new Error("Owner-only website actions are visible on a visitor profile.");
  }

  // Order/checkout is exercised only when the account has a published product.
  const orderCard=page.locator(".nr-home-page .nr-feed-grid .nd-post-card").filter({has:page.getByRole("button",{name:"Order",exact:true})}).first();
  if (await orderCard.count()) {
    await orderCard.getByRole("button",{name:"Order",exact:true}).click();
    const orderSheet=page.locator("#overlay-root .nd-bottom-sheet");
    await orderSheet.waitFor({state:"visible",timeout:5000});
    await orderSheet.getByRole("button",{name:/Add to cart/}).click();
    await page.waitForTimeout(300);
    await page.goto(baseURL + "/cart", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Checkout", exact: true }).waitFor({ state: "visible", timeout: 8000 });
    await page.getByRole("button", { name: "Checkout", exact: true }).click();
    const checkoutSheet = page.getByRole("dialog", { name: "Checkout" });
    await checkoutSheet.waitFor({ state: "visible", timeout: 5000 });
    if (await checkoutSheet.getByText("Mobile money", { exact: true }).count() || await checkoutSheet.getByText("Card", { exact: true }).count()) {
      throw new Error("Deferred payment methods are still visible in checkout.");
    }
    if ((await checkoutSheet.innerText()).includes("payment UI simulation")) {
      throw new Error("Obsolete simulated-payment messaging is still visible.");
    }
    await checkoutSheet.getByRole("button", { name: "Review order", exact: true }).waitFor({ state: "visible" });
    await checkoutSheet.getByRole("button", { name: "Close" }).click();
  }

  // Desktop Reels shell and controls.
  await page.goto(baseURL + "/reels", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".nr-reels-desktop-stage", { timeout: 8000 });
  await page.waitForSelector(".nr-reels-desktop-brand", { timeout: 8000 });
  await page.waitForSelector(".nr-reels-desktop-controls", { timeout: 8000 });
  if (!(await page.locator(".nd-desktop-sidebar").isVisible())) {
    throw new Error("Desktop sidebar must remain visible on Reels.");
  }

  await page.evaluate(() => { localStorage.setItem("nodemia.shell", "mobile"); });
  await page.setViewportSize(widths[1]);
  await page.goto(baseURL + "/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".nd-app-shell", { timeout: 10000 });
  await page.waitForSelector(".nd-unified-nav-wrap", { state: "visible", timeout: 8000 });
  const mobileRail = page.locator(".nd-desktop-sidebar");
  if (await mobileRail.isVisible()) throw new Error("Desktop sidebar leaked into the mobile layout.");
  await page.locator(".nd-unified-ai").click();
  await page.getByRole("dialog",{name:"nodemia AI"}).waitFor({state:"visible",timeout:5000});
  if(await page.locator(".nd-assistant-page").count())throw new Error("Mobile assistant opened desktop page instead of its sheet.");
  await page.locator(".nd-sheet-head button[aria-label='Close']").click();

  // Mobile Reels must be full-bleed and keep the category overflow menu visible.
  await page.goto(baseURL + "/reels", { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".nr-reels-page .nr-reels-feed", { timeout: 8000 });
  const mobileReel=page.locator(".nr-reel-item").first();
  if (await mobileReel.count()) {
    await mobileReel.waitFor({state:"visible",timeout:8000});
    const mobileReelMenu=mobileReel.locator(".nr-reel-action-rail button.nr-reel-more");
    const duplicateMobileReelMenu=mobileReel.locator(".nr-reel-category-actions .nr-reel-category-more");
    if(await mobileReelMenu.count()!==1||!(await mobileReelMenu.isVisible())||await duplicateMobileReelMenu.count()!==0)
      throw new Error("Mobile Reels must show one More control in the right action rail and none in the left category row.");
    const mobileReelAudit=await page.evaluate(()=>{
      const page=document.querySelector(".nr-reels-page"),frame=document.querySelector(".nr-reel-frame"),row=document.querySelector(".nr-reel-category-actions");
      const p=page?.getBoundingClientRect(),f=frame?.getBoundingClientRect();
      const menu=document.querySelector(".nr-reel-action-rail .nr-reel-more");
      const duplicateMenu=row?.querySelector(".nr-reel-category-more");
      const m=menu?.getBoundingClientRect();
      const textAction=row?.querySelector(".nd-action-icon.is-text-only"),iconAction=row?.querySelector(".nd-action-icon:not(.is-text-only)");
      return {viewport:innerWidth,pageLeft:p?.left,pageRight:p?.right,frameLeft:f?.left,frameRight:f?.right,categoryCount:row?.querySelectorAll(":scope > .nd-action-icon").length||0,menuVisible:!!menu&&getComputedStyle(menu).display!=="none"&&getComputedStyle(menu).visibility!=="hidden"&&m?.width>0,menuInRightRail:!!menu&&!!menu.closest(".nr-reel-action-rail"),duplicateLeftMenu:!!duplicateMenu,menuBottom:m?.bottom||0,frameBottom:f?.bottom||0,textBackground:textAction?getComputedStyle(textAction).backgroundColor:"",textBorder:textAction?getComputedStyle(textAction).borderStyle:"",iconWidth:iconAction?.querySelector("svg")?.getBoundingClientRect().width||0};
    });
    if(mobileReelAudit.frameLeft < -1 || mobileReelAudit.frameRight > mobileReelAudit.viewport+1 || mobileReelAudit.pageLeft < -1 || mobileReelAudit.pageRight > mobileReelAudit.viewport+1)
      throw new Error("Mobile Reels must fit the screen without a clipped left edge: "+JSON.stringify(mobileReelAudit));
    if(mobileReelAudit.categoryCount>3||!mobileReelAudit.menuVisible||!mobileReelAudit.menuInRightRail||mobileReelAudit.duplicateLeftMenu||mobileReelAudit.menuBottom>mobileReelAudit.frameBottom+1)
      throw new Error("Mobile Reels must keep More in the right rail only, visible inside the frame: "+JSON.stringify(mobileReelAudit));
    if(mobileReelAudit.textBorder!=="none"||mobileReelAudit.iconWidth>24.5)
      throw new Error("Reels category actions must be text/icon only without oversized controls: "+JSON.stringify(mobileReelAudit));
  } else {
    await page.waitForSelector(".nr-reels-empty-state, .nr-reel-empty-state", { timeout: 8000 });
  }

  // A desktop device remains desktop when the browser is narrowed or resized.
  const desktopContext = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  await installProfileApiMocks(desktopContext);
  await desktopContext.addInitScript(({ savedSession }) => {
    localStorage.setItem("sb-build-check-auth-token", JSON.stringify(savedSession));
    localStorage.setItem("nodemia.shell", "desktop");
  }, { savedSession: session });
  const desktopPage = await desktopContext.newPage();
  const desktopFailures = [];
  desktopPage.on("pageerror", error => desktopFailures.push(error.stack || error.message));
  await desktopPage.goto(baseURL + "/", { waitUntil: "domcontentloaded" });
  await desktopPage.waitForSelector(".nr-home-workspace", { timeout: 15000 });
  const desktopShell = await desktopPage.evaluate(() => document.documentElement.dataset.shell);
  if (desktopShell !== "desktop") throw new Error("Explicit desktop override did not select desktop shell.");
  await desktopPage.mouse.move(700,350);
  const initialWidth=await desktopPage.locator(".nd-desktop-sidebar").evaluate(node=>node.getBoundingClientRect().width);
  if(initialWidth>80)throw new Error("Desktop sidebar did not start collapsed at 72px: "+initialWidth);
  if(await desktopPage.locator('.nd-desktop-sidebar button[aria-label="Home"] span').isVisible())throw new Error("Collapsed sidebar exposed the Home text label.");
  const desktopWidths = [
    { width: 1024, height: 768 },
    { width: 1280, height: 720 },
    { width: 1366, height: 768 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
    { width: 640, height: 800 },
    { width: 800, height: 900 },
    { width: 768, height: 1024 }
  ];
  for (const viewport of desktopWidths) {
    await desktopPage.setViewportSize(viewport);
    await desktopPage.waitForTimeout(100);
    const geometry = await desktopPage.evaluate(() => {
      const feed = document.querySelector(".nr-home-page .nr-feed-grid");
      const sidebar = document.querySelector(".nd-desktop-sidebar");
      const dock = document.querySelector(".nd-unified-nav-wrap");
      const rect = feed?.getBoundingClientRect();
      const viewport = document.querySelector(".nd-app-viewport");
      const workspace = document.querySelector(".nr-home-workspace");
      const viewportRect = viewport?.getBoundingClientRect();
      const workspaceRect = workspace?.getBoundingClientRect();
      return {
        shell: document.documentElement.dataset.shell,
        width: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        feedLeft: rect?.left ?? null,
        feedWidth: rect?.width ?? null,
        feedCenter: rect ? rect.left + rect.width / 2 : null,
        cardLeft: document.querySelector(".nr-home-page .nr-feed-grid .nd-post-card")?.getBoundingClientRect().left ?? null,
        cardWidth: document.querySelector(".nr-home-page .nr-feed-grid .nd-post-card")?.getBoundingClientRect().width ?? null,
        cardCenter: (() => { const card=document.querySelector(".nr-home-page .nr-feed-grid .nd-post-card")?.getBoundingClientRect(); return card ? card.left + card.width / 2 : null; })(),
        viewportLeft: viewportRect?.left ?? null,
        viewportWidth: viewportRect?.width ?? null,
        workspaceLeft: workspaceRect?.left ?? null,
        workspaceWidth: workspaceRect?.width ?? null,
        sidebarPosition: sidebar ? getComputedStyle(sidebar).position : null,
        sidebarWidth: sidebar?.getBoundingClientRect().width ?? null,
        dockDisplay: dock ? getComputedStyle(dock).display : null
      };
    });
    if (geometry.shell !== "desktop") throw new Error("Desktop shell changed after resizing to " + viewport.width + "px.");
    if (geometry.documentWidth > viewport.width + 1) throw new Error("Desktop overflow at " + viewport.width + "px: " + JSON.stringify(geometry));
    if (geometry.feedWidth !== null && geometry.feedWidth < Math.min(300, viewport.width - 32)) throw new Error("Desktop feed became too narrow at " + viewport.width + "px: " + JSON.stringify(geometry));
    if (geometry.cardCenter !== null && Math.abs(geometry.cardCenter - geometry.feedCenter) > 2) throw new Error("Desktop post card is not centered inside its feed column at " + viewport.width + "px: " + JSON.stringify(geometry));
    if (geometry.sidebarPosition !== "fixed") throw new Error("Desktop sidebar is not a fixed overlay at " + viewport.width + "px.");
    if (geometry.dockDisplay !== "none") throw new Error("Mobile navigation dock is visible in desktop mode at " + viewport.width + "px.");
  }
  await desktopPage.setViewportSize({width:1280,height:720});
  await desktopPage.mouse.move(700,350);await desktopPage.waitForTimeout(180);
  if(await desktopPage.locator(".nd-desktop-sidebar").evaluate(node=>node.getBoundingClientRect().width)>80)throw new Error("Sidebar did not collapse on pointer leave.");
  const homeNav=desktopPage.locator('.nd-desktop-sidebar button[aria-label="Home"]');await homeNav.focus();await desktopPage.waitForTimeout(180);
  if(await desktopPage.locator(".nd-desktop-sidebar").evaluate(node=>node.getBoundingClientRect().width)<200)throw new Error("Keyboard focus did not expand the sidebar.");
  await desktopPage.evaluate(()=>document.activeElement?.blur());await desktopPage.mouse.move(700,350);await desktopPage.waitForTimeout(180);
  if(await desktopPage.locator(".nd-desktop-sidebar").evaluate(node=>node.getBoundingClientRect().width)>80)throw new Error("Sidebar did not collapse after focus left.");

  await desktopPage.locator(".nd-desktop-sidebar").hover();await desktopPage.getByRole("button",{name:"Open AI assistant"}).click();
  await desktopPage.waitForSelector(".nd-assistant-page",{timeout:8000});
  if(await desktopPage.locator(".nd-unified-nav-wrap").isVisible().catch(()=>false))throw new Error("Mobile dock appeared on desktop assistant page.");
  const assistantComposer=desktopPage.getByRole("textbox",{name:"Ask nodemia AI",exact:true});
  if(!(await assistantComposer.isVisible()))throw new Error("Assistant composer textbox is missing its accessible name.");
  const assistantComposerForm=desktopPage.locator(".nd-assistant-page .nd-assistant-composer");
  await assistantComposerForm.getByRole("button",{name:"More actions",exact:true}).click();
  await desktopPage.getByRole("button",{name:"Attach photo",exact:true}).waitFor({state:"visible",timeout:3000});
  await desktopPage.getByRole("button",{name:"Feed preferences",exact:true}).waitFor({state:"visible",timeout:3000});
  await assistantComposerForm.getByRole("button",{name:"More actions",exact:true}).click();
  await assistantComposer.fill("Desktop assistant acceptance message");
  await assistantComposerForm.getByRole("button",{name:"Send",exact:true}).waitFor({state:"visible",timeout:3000});
  await assistantComposer.press("Enter");
  await desktopPage.getByText("Desktop assistant acceptance message",{exact:true}).waitFor({state:"visible",timeout:5000});
  await desktopPage.getByRole("button",{name:"Minimize assistant"}).click();await desktopPage.waitForSelector(".nd-assistant-float-launcher",{timeout:5000});
  await desktopPage.locator(".nd-desktop-sidebar").hover();await desktopPage.getByRole("button",{name:"Reels",exact:true}).click();await desktopPage.waitForSelector(".nr-reels-desktop-stage",{timeout:8000});
  const launcher=desktopPage.locator(".nd-assistant-float-launcher");
  if(!(await launcher.isVisible())||!(await desktopPage.locator(".nd-desktop-sidebar").isVisible()))throw new Error("Sidebar or assistant launcher disappeared on Reels.");
  const drag=await launcher.boundingBox();await desktopPage.mouse.move(drag.x+drag.width/2,drag.y+drag.height/2);await desktopPage.mouse.down();await desktopPage.mouse.move(-250,-250,{steps:8});await desktopPage.mouse.up();await desktopPage.waitForTimeout(350);
  const moved=await launcher.boundingBox();if(!moved||moved.x<0||moved.y<0||moved.x+moved.width>1280||moved.y+moved.height>720)throw new Error("Assistant launcher escaped viewport bounds.");
  await launcher.click();await desktopPage.waitForSelector(".nd-assistant-page",{timeout:5000});
  await desktopPage.getByText("Desktop assistant acceptance message",{exact:true}).waitFor({state:"visible",timeout:5000});
  await desktopPage.getByRole("button",{name:"Minimize assistant"}).click();await desktopPage.waitForSelector(".nd-assistant-float-launcher",{timeout:5000});
  await desktopPage.locator(".nd-desktop-sidebar").hover();await desktopPage.getByRole("button",{name:"Menu/More"}).click();
  await desktopPage.getByRole("dialog",{name:"Menu"}).getByRole("button",{name:/Settings/}).click();await desktopPage.waitForFunction(()=>location.hash.includes("/settings"));
  if(!(await launcher.isVisible())||!(await desktopPage.locator(".nd-desktop-sidebar").isVisible()))throw new Error("Sidebar/launcher missing on Settings.");
  await desktopPage.locator(".nd-desktop-sidebar").hover();await desktopPage.getByRole("button",{name:"Profile",exact:true}).click();await desktopPage.waitForSelector(".nr-profile-page",{timeout:8000});
  if(!(await launcher.isVisible()))throw new Error("Launcher missing on Profile.");
  await desktopPage.locator(".nd-desktop-sidebar").hover();await desktopPage.getByRole("button",{name:"Messages",exact:true}).click();await desktopPage.waitForSelector(".nd-chat-desktop-thread .nd-chat-empty-state",{timeout:8000});
  if(!(await launcher.isVisible()))throw new Error("Launcher missing on Messages.");
  const surfaces=await desktopPage.evaluate(()=>{
    const page=document.querySelector(".nd-messages-page"),head=document.querySelector(".nd-chats-head"),list=document.querySelector(".nd-chat-list-pane"),row=document.querySelector(".nd-chat-row"),cluster=head?.querySelector(".nd-chat-cluster");
    const center=node=>{const rect=node?.getBoundingClientRect();return rect?rect.left+rect.width/2:NaN;};
    return {page:getComputedStyle(page).backgroundColor,head:getComputedStyle(head).backgroundColor,list:getComputedStyle(list).backgroundColor,row:getComputedStyle(row).backgroundColor,headCenter:center(head),clusterCenter:center(cluster)};
  });
  if(surfaces.head!==surfaces.page||surfaces.list!==surfaces.page||surfaces.row!==surfaces.page)throw new Error("Chat header, list and people rows must match the page background: "+JSON.stringify(surfaces));
  if(!Number.isFinite(surfaces.clusterCenter)||Math.abs(surfaces.clusterCenter-surfaces.headCenter)>2)throw new Error("Three story cards must stay centered within the Chats header: "+JSON.stringify(surfaces));
  const empty=await desktopPage.locator(".nd-chat-empty-state").boundingBox(),pane=await desktopPage.locator(".nd-chat-desktop-thread").boundingBox();
  if(!empty||!pane||Math.abs((empty.y+empty.height/2)-(pane.y+pane.height/2))>3)throw new Error("Messages empty state is not centered in its pane.");
  await desktopPage.locator(".nd-chat-empty-state").getByRole("button",{name:"New message",exact:true}).click();
  const compose=desktopPage.getByRole("dialog",{name:"New message"});await compose.waitFor({state:"visible",timeout:5000});
  await compose.getByRole("button",{name:"Message Yael",exact:true}).click();await desktopPage.waitForSelector(".nd-thread-page",{timeout:8000});
  if(await desktopPage.locator(".nd-chat-empty-state").count())throw new Error("Messages empty state remained after selecting a conversation.");
  if(!(await launcher.isVisible()))throw new Error("Launcher disappeared after new conversation.");
  if(desktopFailures.length)throw new Error("Desktop browser page errors: "+desktopFailures.join(" | "));
  // Restore the route expected by the existing WIDE notifications assertions.
  await desktopPage.locator(".nd-desktop-sidebar").hover();
  await desktopPage.getByRole("button",{name:"Home",exact:true}).click();
  await desktopPage.waitForSelector(".nr-home-notifications",{timeout:8000});
  await desktopPage.setViewportSize({ width: 1280, height: 720 });
  if (await desktopPage.locator(".nr-home-notifications").isVisible().catch(()=>false) !== true) {
    throw new Error("Desktop notifications panel did not appear at WIDE.");
  }
  await desktopPage.setViewportSize({ width: 1024, height: 768 });
  if (await desktopPage.locator(".nr-home-notifications").isVisible().catch(()=>false) !== true) {
    throw new Error("Notifications panel became hidden at a narrow desktop width.");
  }
  await desktopPage.setViewportSize({width:800,height:900});
  const narrowHome=await desktopPage.evaluate(()=>({shell:document.documentElement.dataset.shell,notifications:getComputedStyle(document.querySelector(".nr-home-notifications")).display,sidebar:getComputedStyle(document.querySelector(".nd-desktop-sidebar")).display,feedWidth:document.querySelector(".nr-home-page")?.getBoundingClientRect().width,categoryTop:document.querySelector(".nr-chip-row.nr-sticky-chips")?.getBoundingClientRect().top,documentWidth:document.documentElement.scrollWidth,viewportWidth:innerWidth}));
  if(narrowHome.shell!=="desktop"||narrowHome.notifications==="none"||narrowHome.sidebar==="none"||narrowHome.documentWidth>narrowHome.viewportWidth+1)throw new Error("Narrow desktop Home lost its workspace regions or overflowed: "+JSON.stringify(narrowHome));
  await desktopPage.goto(baseURL+"/settings/profile",{waitUntil:"domcontentloaded"});
  await desktopPage.waitForSelector(".nd-profile-edit-container",{timeout:8000});
  const profileNameField=desktopPage.getByRole("textbox",{name:"Profile name"});
  const profileBioField=desktopPage.getByRole("textbox",{name:"Bio"});
  const profileWebsiteField=desktopPage.getByRole("textbox",{name:"Website"});
  if(!(await profileNameField.isVisible())||!(await profileBioField.isVisible())||!(await profileWebsiteField.isVisible()))throw new Error("Edit Profile must expose editable name, short bio and website fields.");
  if(await desktopPage.locator(".nd-profile-edit-preferences").count())throw new Error("Removed Threads / AI profile preference section is still displayed.");
  if(!(await desktopPage.getByRole("button",{name:"Share profile",exact:true}).isVisible()))throw new Error("Share profile must be available from Edit Profile settings.");
  await profileNameField.fill("Nodemia Preview Test");
  await profileBioField.fill("Design and product builder");
  if(await desktopPage.locator(".nd-profile-edit-name-preview").innerText()!=="Nodemia Preview Test")throw new Error("Profile preview name did not update live.");
  if(await desktopPage.locator(".nd-profile-edit-bio-preview").innerText()!=="Design and product builder")throw new Error("Profile preview bio did not update live.");
  const intensityControl=desktopPage.locator("#nd-profile-shadow-intensity");
  await intensityControl.focus();
  await intensityControl.press("End");
  await desktopPage.waitForFunction(()=>document.querySelector("#nd-profile-shadow-intensity-value")?.textContent==="100%");
  const blurControl=desktopPage.locator("#nd-profile-shadow-blur");
  await blurControl.focus();
  await blurControl.press("End");
  await desktopPage.waitForFunction(()=>document.querySelector("#nd-profile-shadow-blur-value")?.textContent==="60px");
  const photoInput=desktopPage.locator("#nd-photo-profile-gallery");
  if(await photoInput.getAttribute("accept")!=="image/*")throw new Error("Profile photo picker must accept image formats.");
  await profileWebsiteField.fill("nodemia.example");
  await desktopPage.locator(".nd-profile-edit-save").click();
  await desktopPage.waitForFunction(()=>localStorage.getItem("nodemia.profileName")==="Nodemia Preview Test"&&localStorage.getItem("nodemia.profileBio")==="Design and product builder"&&localStorage.getItem("nodemia.profileWebsite")==="nodemia.example"&&localStorage.getItem("nodemia.profileShadowIntensity")==="100"&&localStorage.getItem("nodemia.profileShadowBlur")==="60");
  await desktopPage.evaluate(()=>{window.location.hash="#/profile";});
  await desktopPage.waitForSelector(".nr-profile-header .nr-profile-bio",{timeout:8000});
  const syncedProfile=await desktopPage.evaluate(()=>{
    const images=[...document.querySelectorAll(".nr-profile-avatar img,.nr-profile-header-photo img")],stats=[...document.querySelectorAll(".nr-profile-stat")];
    return {
      name:document.querySelector(".nr-profile-header .nr-profile-name")?.textContent?.trim(),
      bio:document.querySelector(".nr-profile-header .nr-profile-bio")?.textContent?.trim(),
      profileImages:images.map(image=>({src:!!image.getAttribute("src"),loaded:image.complete&&image.naturalWidth>0})),
      statBackgrounds:stats.map(node=>getComputedStyle(node).backgroundColor),
      statBorders:stats.map(node=>getComputedStyle(node).borderStyle),
      moodBoards:!!document.querySelector(".nr-profile-sheet-wide .nr-mood-row"),
      moodBoardCount:document.querySelectorAll(".nr-profile-sheet-wide .nr-mood").length
    };
  });
  if(syncedProfile.name!=="Nodemia Preview Test"||syncedProfile.bio!=="Design and product builder"||
      syncedProfile.profileImages.some(image=>!image.src||!image.loaded)||
      syncedProfile.statBackgrounds.some(color=>color!=="rgba(0, 0, 0, 0)")||
      syncedProfile.statBorders.some(border=>border!=="none")||!syncedProfile.moodBoards||syncedProfile.moodBoardCount!==4)
    throw new Error("Profile metadata, any supplied photos, transparent stats or four mood boards are incorrect: "+JSON.stringify(syncedProfile));
  await desktopPage.goto(baseURL+"/site/viewporttester",{waitUntil:"domcontentloaded"});
  await desktopPage.waitForSelector(".nd-live-creator-page",{timeout:8000});
  if(await desktopPage.locator(".nd-creator-moods").count()||await desktopPage.getByRole("heading",{name:"Mood boards"}).count())
    throw new Error("Mood boards must not appear on the public domain/creator website.");
  await desktopPage.goto(baseURL + "/settings/appearance", { waitUntil: "domcontentloaded" });
  await desktopPage.waitForSelector(".nd-appearance-page", { timeout: 8000 });
  await desktopPage.getByRole("radio", { name: /Dark/ }).click();
  const darkSelection = await desktopPage.evaluate(() => ({ theme: document.documentElement.dataset.theme, stored: localStorage.getItem("nodemia.appearance"), background: getComputedStyle(document.querySelector(".nd-app-shell")).backgroundColor }));
  if (darkSelection.theme !== "dark" || darkSelection.stored !== "dark" || darkSelection.background === "rgb(247, 250, 248)" || darkSelection.background === "rgb(255, 255, 255)") throw new Error("Dark appearance did not apply and persist: " + JSON.stringify(darkSelection));
  await desktopPage.reload({ waitUntil: "domcontentloaded" });
  await desktopPage.waitForSelector(".nd-appearance-page", { timeout: 8000 });
  await desktopPage.waitForFunction(() => document.documentElement.dataset.theme === "dark");
  for (const path of ["/", "/messages", "/profile", "/notifications", "/reels"]) {
    await desktopPage.goto(baseURL + path, { waitUntil: "domcontentloaded" });
    await desktopPage.waitForSelector(".nd-app-shell", { timeout: 8000 });
    const theme = await desktopPage.evaluate(() => document.documentElement.dataset.theme);
    if (theme !== "dark") throw new Error("Dark theme was lost while navigating to " + path + ".");
  }
  await assertProfileThemeContrast(desktopPage,"dark");
  await desktopPage.goto(baseURL+"/messages",{waitUntil:"domcontentloaded"});
  await desktopPage.waitForSelector(".nd-chats-head",{timeout:8000});
  const darkChatAudit=await desktopPage.evaluate(()=>{
    const header=document.querySelector(".nd-chats-head"),row=document.querySelector(".nd-chat-row");
    const rowStyle=row?getComputedStyle(row):null;
    return {headerColor:header?getComputedStyle(header).color:"",headerBackground:header?getComputedStyle(header).backgroundColor:"",rowBorder:rowStyle?.borderBottomWidth||"",rowBorderStyle:rowStyle?.borderBottomStyle||"",rowBackground:rowStyle?.backgroundColor||"",rowHeight:row?.getBoundingClientRect().height||0,avatarSize:row?.querySelector(".nd-avatar")?.getBoundingClientRect().width||0,nameSize:row?getComputedStyle(row.querySelector("strong")).fontSize:""};
  });
  const darkPageBackground=await desktopPage.locator(".nd-messages-page").evaluate(node=>getComputedStyle(node).backgroundColor);
  if(darkChatAudit.headerColor!=="rgb(245, 245, 245)"||darkChatAudit.rowHeight>70||darkChatAudit.avatarSize>46||parseFloat(darkChatAudit.nameSize)>14||darkChatAudit.rowBackground!==darkPageBackground)throw new Error("Dark chat people rows must use the page background without brighter row surfaces: "+JSON.stringify({...darkChatAudit,pageBackground:darkPageBackground}));
  await desktopPage.goto(baseURL+"/messages",{waitUntil:"domcontentloaded"});
  const thread=desktopPage.locator(".nd-thread-head");
  if(await thread.count()){
    const darkThreadAudit=await thread.first().evaluate(node=>({text:getComputedStyle(node).color,background:getComputedStyle(node).backgroundColor,heading:getComputedStyle(node.querySelector("strong")).color}));
    if(darkThreadAudit.text!=="rgb(245, 245, 245)"||darkThreadAudit.heading!=="rgb(245, 245, 245)")throw new Error("Dark conversation header text is not white: "+JSON.stringify(darkThreadAudit));
  }else{
    const emptyState=desktopPage.locator(".nd-chat-empty-state");
    await emptyState.waitFor({state:"visible",timeout:5000});
    if(!(await emptyState.innerText()).includes("Select a chat to start messaging"))throw new Error("Empty inbox should show its new-conversation prompt.");
  }
  await desktopPage.goto(baseURL+"/studio",{waitUntil:"domcontentloaded"});
  await desktopPage.waitForSelector(".nd-business-studio-page .nd-module-grid",{timeout:8000});
  const studioEmptyActivity=desktopPage.locator(".nd-business-studio-page .nd-profile-section-empty");
  await studioEmptyActivity.waitFor({state:"visible",timeout:5000});
  if(!(await studioEmptyActivity.innerText()).includes("No pending activity yet"))
    throw new Error("An account with no demo orders or bookings should show the empty activity state.");
  await desktopPage.goto(baseURL + "/settings/appearance", { waitUntil: "domcontentloaded" });
  await desktopPage.waitForSelector(".nd-appearance-page", { timeout: 8000 });
  await desktopPage.getByRole("radio", { name: /Light/ }).click();
  const lightSelection = await desktopPage.evaluate(() => ({ theme: document.documentElement.dataset.theme, stored: localStorage.getItem("nodemia.appearance") }));
  if (lightSelection.theme !== "light" || lightSelection.stored !== "light") throw new Error("Light appearance did not restore and persist: " + JSON.stringify(lightSelection));
  await assertProfileThemeContrast(desktopPage,"light");
  await desktopPage.setViewportSize({width:1280,height:720});
  await desktopPage.goto(baseURL + "/reels", { waitUntil: "domcontentloaded" });
  // Move the pointer off the desktop sidebar so its hover-expanded panel cannot cover Reels controls.
  await desktopPage.mouse.move(720, 420);
  await desktopPage.waitForTimeout(250);
  await desktopPage.waitForSelector(".nr-reels-desktop-stage", { timeout: 8000 });
  const firstDesktopReel=desktopPage.locator(".nr-reel-item").first();
  const duplicateDesktopReelMenu=firstDesktopReel.locator(".nr-reel-category-actions .nr-reel-category-more");
  if(await duplicateDesktopReelMenu.count()!==0)throw new Error("The left Reels category row must not contain a second More button.");
  const railSave=firstDesktopReel.locator(".nr-reel-action-rail button[aria-label='Save reel']");
  const railMore=firstDesktopReel.locator(".nr-reel-action-rail button.nr-reel-more");
  if(await railSave.count()!==1||await railMore.count()!==1)throw new Error("Reels rail must keep More directly below Save.");
  const saveBox=await railSave.boundingBox(),moreBox=await railMore.boundingBox();
  if(!saveBox||!moreBox||moreBox.y<saveBox.y+saveBox.height-1)throw new Error("Reels rail More action is not below Save.");
  const reelInlineActions=firstDesktopReel.locator(".nr-reel-category-actions>.nd-action-icon");
  if(await reelInlineActions.count()>3)throw new Error("A Reels item must keep no more than three category actions beside its rail menu.");
  if(!(await firstDesktopReel.locator(".nr-reel-category-actions .nd-action-icon.is-text-only").count()))throw new Error("Reels must render unfamiliar actions as text.");
  if(!(await firstDesktopReel.locator(".nr-reel-category-actions .nd-action-icon:not(.is-text-only)").count()))throw new Error("Reels must retain Cart/Chat/Listen icon actions.");
  const reelActionColorAudit=await desktopPage.evaluate(()=>{
    const inspect=tone=>{
      const node=[...document.querySelectorAll('.nr-reel-category-actions .nd-action-icon[data-tone="'+tone+'"]')][0];
      if(!node)return null;
      const probe=document.createElement("span");
      probe.style.color="var(--act-"+tone+")";
      document.body.appendChild(probe);
      const expected=getComputedStyle(probe).color;
      probe.remove();
      return {label:node.getAttribute("aria-label"),textOnly:node.classList.contains("is-text-only"),actual:getComputedStyle(node).color,expected};
    };
    return {details:inspect("details"),primary:inspect("primary"),chat:inspect("chat"),listen:inspect("listen")};
  });
  if(["details","primary","chat","listen"].some(key=>!reelActionColorAudit[key]||reelActionColorAudit[key].actual!==reelActionColorAudit[key].expected))
    throw new Error("Reels Details/primary/chat/listen actions must use their semantic theme tokens: "+JSON.stringify(reelActionColorAudit));
  const reelRailSizes=await desktopPage.locator(".nr-reel-action-rail button svg").evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().width));
  if(!reelRailSizes.length||reelRailSizes.some(size=>size>26.5))throw new Error("Reels engagement icons do not match post icon sizing: "+JSON.stringify(reelRailSizes));
  const reelFrameAudit=await desktopPage.evaluate(()=>{
    const stage=document.querySelector(".nr-reels-desktop-stage"),feed=document.querySelector(".nr-reels-feed"),frame=document.querySelector(".nr-reel-frame");
    const a=stage?.getBoundingClientRect(),b=feed?.getBoundingClientRect(),c=frame?.getBoundingClientRect();
    return {viewport:innerWidth,stageLeft:a?.left,stageRight:a?.right,feedLeft:b?.left,feedRight:b?.right,frameLeft:c?.left,frameRight:c?.right};
  });
  if(reelFrameAudit.frameLeft<reelFrameAudit.stageLeft-1||reelFrameAudit.frameRight>reelFrameAudit.stageRight+1)
    throw new Error("Desktop Reels frame extends outside its visible stage: "+JSON.stringify(reelFrameAudit));
  const reelMenuProbe=await railMore.evaluate(node=>{
    const rect=node.getBoundingClientRect();
    const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    const hit=document.elementFromPoint(x,y);
    const propsKey=Object.keys(node).find(key=>key.startsWith("__reactProps$"));
    const chain=[];
    for(let current=node;current&&chain.length<6;current=current.parentElement){
      const style=getComputedStyle(current);
      chain.push({tag:current.tagName,cls:typeof current.className==="string"?current.className:"",pointerEvents:style.pointerEvents,overflow:style.overflow,zIndex:style.zIndex,rect:current.getBoundingClientRect().toJSON()});
    }
    return {rect:rect.toJSON(),visible:!!(rect.width&&rect.height),hit:hit?{tag:hit.tagName,cls:typeof hit.className==="string"?hit.className:"",same:hit===node,inside:node.contains(hit)}:null,hasReactClick:typeof node[propsKey]?.onClick==="function",chain};
  });
  console.log("REEL_MENU_PROBE "+JSON.stringify({...reelMenuProbe,viewportWidth:await desktopPage.evaluate(()=>innerWidth),shell:await desktopPage.evaluate(()=>document.documentElement.dataset.shell)}));
  if(!reelMenuProbe.hit?.same&&!reelMenuProbe.hit?.inside)throw new Error("Reels overflow button is covered at its click point: "+JSON.stringify(reelMenuProbe));
  await railMore.click();
  const reelOptionsDialog = desktopPage.getByRole("dialog", { name: "Post options" });
  await reelOptionsDialog.waitFor({ state: "visible", timeout: 5000 });
  // Saved state may differ between the rail item and the post backing the menu.
  // Accept either accessible action label, but require the save control to be visible.
  await reelOptionsDialog.getByRole("button", { name: /^(?:Un)?Save reel$/ }).waitFor({ state: "visible", timeout: 5000 });
  await desktopPage.keyboard.press("Escape");
  for (const viewport of [{width:640,height:800},{width:800,height:900},{width:1280,height:720}]) {
    await desktopPage.setViewportSize(viewport);
    const shell = await desktopPage.evaluate(() => document.documentElement.dataset.shell);
    if (shell !== "desktop") throw new Error("Reels switched away from desktop shell.");
    if (await desktopPage.locator(".nr-reels-desktop-stage").isVisible().catch(()=>false) !== true) throw new Error("Desktop Reels stage disappeared at " + viewport.width + "px.");
  }
  if (desktopFailures.length) throw new Error("Desktop browser page errors: " + desktopFailures.join(" | "));
  await desktopContext.close();

  // A real touch/mobile context at tablet width must keep the mobile shell.
  const tabletContext = await browser.newContext({ viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true });
  await installProfileApiMocks(tabletContext);
  await tabletContext.addInitScript(({ savedSession }) => {
    localStorage.setItem("sb-build-check-auth-token", JSON.stringify(savedSession));
    localStorage.setItem("nodemia.shell", "mobile");
  }, { savedSession: session });
  const tabletPage = await tabletContext.newPage();
  await tabletPage.goto(baseURL + "/", { waitUntil: "domcontentloaded" });
  await tabletPage.waitForSelector(".nd-app-shell", { timeout: 10000 });
  if (await tabletPage.evaluate(() => document.documentElement.dataset.shell) !== "mobile") throw new Error("768px touch context did not keep the mobile shell.");
  await tabletPage.locator(".nd-unified-nav-wrap").waitFor({ state: "visible", timeout: 8000 });
  if (await tabletPage.locator(".nd-desktop-sidebar").isVisible()) throw new Error("Desktop sidebar appeared in 768px touch/mobile context.");
  await tabletPage.setViewportSize({ width: 1024, height: 768 });
  await tabletPage.waitForTimeout(200);
  const wideTouch = await tabletPage.evaluate(() => ({
    shell: document.documentElement.dataset.shell,
    width: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    sidebarDisplay: getComputedStyle(document.querySelector(".nd-desktop-sidebar")).display,
    navDisplay: getComputedStyle(document.querySelector(".nd-unified-nav-wrap")).display,
    notificationsDisplay: getComputedStyle(document.querySelector(".nr-home-notifications")).display,
    viewportLeft: document.querySelector(".nd-app-viewport")?.getBoundingClientRect().left
  }));
  if (wideTouch.shell !== "mobile" || wideTouch.sidebarDisplay !== "none" || wideTouch.navDisplay === "none" || wideTouch.notificationsDisplay !== "none" || wideTouch.documentWidth > wideTouch.width + 1 || wideTouch.viewportLeft !== 0) {
    throw new Error("1024px touch tablet did not retain the mobile shell: " + JSON.stringify(wideTouch));
  }
  await tabletPage.setViewportSize({width:768,height:1024});
  await tabletPage.goto(baseURL+"/reels",{waitUntil:"domcontentloaded"});
  await tabletPage.waitForSelector(".nr-reel-item",{timeout:8000});
  const mobileReelMore=tabletPage.locator(".nr-reel-item").first().locator(".nr-reel-action-rail button.nr-reel-more");
  const duplicateMobileReelMore=tabletPage.locator(".nr-reel-item").first().locator(".nr-reel-category-actions .nr-reel-category-more");
  await mobileReelMore.waitFor({state:"visible",timeout:8000});
  if(await duplicateMobileReelMore.count()!==0)throw new Error("The mobile Reels category row must not show a second More control.");
  const mobileReelHit=await mobileReelMore.evaluate(node=>{
    const rect=node.getBoundingClientRect(),nav=document.querySelector(".nd-unified-nav-wrap")?.getBoundingClientRect();
    const hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
    return {rect:rect.toJSON(),nav:nav?.toJSON(),hit:hit?{tag:hit.tagName,cls:typeof hit.className==="string"?hit.className:"",same:hit===node,inside:node.contains(hit)}:null};
  });
  if(!mobileReelHit.nav||mobileReelHit.rect.bottom>mobileReelHit.nav.top-2||(!mobileReelHit.hit?.same&&!mobileReelHit.hit?.inside))
    throw new Error("Mobile Reels overflow button is under the navigation or not hit-testable: "+JSON.stringify(mobileReelHit));
  await mobileReelMore.click();
  await tabletPage.getByRole("dialog",{name:"Post options"}).waitFor({state:"visible",timeout:5000});
  await tabletPage.keyboard.press("Escape");
  await tabletContext.close();

  if (failures.length) throw new Error("Browser page errors: " + failures.join(" | "));
  process.stdout.write("Viewport smoke checks passed: required 360x640, 390x844, 768x1024 and 1440x900 plus 200% zoom-equivalent 180x320; both themes, horizontal overflow, mobile/desktop shell lock, feed, notifications, story overlay and Reels.\\n");
} finally {
  await browser.close();
}
