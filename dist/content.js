(()=>{var _="flipchecker-overlay",P="flipchecker-trigger",Be=24*60*60*1e3,Me=100,De=100,se=500,Ne=5e3,Pe=1e3,W=1e4,Re=5,V=300,ae=5,$e=14,Oe=500,Ue=60*60*1e3,ze=10;var h={currentUrl:typeof window<"u"?window.location.href:null,loggedIn:!1,currentUser:null,lastExtractedData:null,currentJobId:null,isExtracting:!1};function R(e){h={...h,...e}}function x(){return!!h.loggedIn}function qe(){return h.currentUser}function le(e){h.lastExtractedData=e}function M(){return h.lastExtractedData}function Ge(){h.lastExtractedData=null}function ce(){let e=Date.now()+"_"+Math.random().toString(36).substr(2,9);return h.currentJobId=e,h.isExtracting=!0,e}function b(e){return h.currentJobId===e}function F(e){h.currentJobId===e&&(h.isExtracting=!1)}var de=typeof window<"u"?window.location.href:"",pe=null,X=null,He=!1,Ve=[];function Xe(e){Ve.push(e)}function zt(e=window.location.href){let t=e.match(/\/marketplace\/item\/(\d+)/);return t?t[1]:null}function ue(e=window.location.href){return e.includes("/marketplace/item/")}function qt(){let e=document.getElementById(P),t=document.getElementById(_);e&&e.remove(),t&&t.remove()}function We(e,t){Ve.forEach(o=>{try{o(e,t)}catch{}})}function j(){let e=window.location.href;if(ue(e)){let t=zt(e),r=M()?.itemId;t!==r&&Ge(),We(e,t)}else qt(),We(e,null)}function Gt(){let e=history.pushState,t=history.replaceState;history.pushState=function(...o){e.apply(this,o),j()},history.replaceState=function(...o){t.apply(this,o),j()},window.addEventListener("popstate",j)}function Ht(){X&&(X.disconnect(),X=null);let e=new MutationObserver(()=>{pe&&clearTimeout(pe),pe=setTimeout(()=>{window.location.href!==de&&(de=window.location.href,j())},De)});return e.observe(document.body,{childList:!0,subtree:!0}),X=e,e}function je(){He||(He=!0,de=window.location.href,Gt(),Ht())}function Je(e){return!!e&&typeof e.title=="string"&&e.title.trim().length>0&&typeof e.price=="number"&&Number.isFinite(e.price)&&e.price>=0}function me(e,t){if(typeof e!="string")return null;let o=e.trim();return o?o.substring(0,t):null}function Wt(e){let t=typeof e=="number"?e:typeof e=="string"?parseFloat(e.replace(/[^0-9.]/g,"")):NaN;return Number.isFinite(t)&&t>=0&&t<=1e7?t:null}function Ye(e){if(!e||typeof e!="object")return null;let t=typeof e.itemId=="string"||typeof e.itemId=="number"?String(e.itemId):"";if(!/^\d{5,25}$/.test(t))return null;let o=Array.isArray(e.images)?e.images.filter(r=>typeof r=="string"&&/^https:\/\//i.test(r)).slice(0,10):[];return{itemId:t,title:me(e.title,300),price:Wt(e.price),location:me(e.location,120),seller:me(e.seller,120),images:o,source:"graphql"}}var Ke=new Map,Vt=[];function Qe(e){return Ke.get(e)||null}function Xt(e){try{let t=typeof e=="string"?JSON.parse(e):e;if(t?.data?.marketplace_product_details_page){let o=t.data.marketplace_product_details_page;return{itemId:o.id,title:o.marketplace_listing_title,price:o.listing_price?.amount,priceFormatted:o.listing_price?.formatted_amount,currency:o.listing_price?.currency,location:o.location?.reverse_geocode?.city||o.location_text?.text,seller:o.marketplace_listing_seller?.name,description:o.redacted_description?.text,images:o.listing_photos?.map(r=>r.image?.uri).filter(Boolean),condition:o.condition,category:o.marketplace_listing_category_id,source:"graphql"}}if(t?.data?.node?.__typename==="MarketplaceListing"){let o=t.data.node;return{itemId:o.id,title:o.marketplace_listing_title,price:o.listing_price?.amount,priceFormatted:o.listing_price?.formatted_amount,location:o.location_text?.text,seller:o.story?.comet_sections?.seller?.seller?.name,images:o.listing_photos?.map(r=>r.image?.uri).filter(Boolean),source:"graphql"}}if(t?.data?.marketplace_pdp?.product){let o=t.data.marketplace_pdp.product;return{itemId:o.id,title:o.title||o.name,price:o.price?.amount,priceFormatted:o.price?.formatted,location:o.location,seller:o.seller?.name,images:o.images?.map(r=>r.uri||r.url).filter(Boolean),source:"graphql"}}return null}catch{return null}}function jt(e,t){Ke.set(e,t),Vt.forEach(o=>{try{o(e,t)}catch{}})}function Ze(){window.addEventListener("message",e=>{if(!(e.source!==window||e.origin!==window.location.origin)&&e.data?.type==="FLIPCHECKER_GRAPHQL_RESPONSE"){let t=Ye(Xt(e.data.data));t&&jt(t.itemId,t)}})}var et={tier1:['[data-testid="marketplace_pdp_title"]','[data-testid="marketplace_pdp_component"] h1'],tier2:["span.x1lliihq.x6ikm8r.x10wlt62.x1n2onr6:not(.xlyipyv)",'[data-testid="marketplace_pdp_component"] span[dir="auto"]','div[role="main"] span.x1lliihq.x6ikm8r.x10wlt62'],tier3:['div[role="main"] h1','h1[dir="auto"]','[role="heading"][aria-level="1"]']};var tt={tier1:['[data-testid="marketplace_pdp_location"]','[data-testid="marketplace_pdp-location"]'],tier2:['span[dir="auto"]','a[href*="/marketplace/"]'],tier3:[]},ot={tier1:['[data-testid="marketplace_pdp_seller_name"]','[data-testid="marketplace_pdp-seller_profile_link"]','a[href*="/marketplace/profile/"] span'],tier2:['a[role="link"][href*="/profile.php"] span','a[role="link"][href*="facebook.com/"][href*="/"]'],tier3:[]},rt={tier1:['img[data-testid="marketplace_pdp_image"]','[data-testid="marketplace_pdp-image"] img'],tier2:['div[role="main"] img[style*="object-fit"]','div[role="main"] div[aria-label] img[src*="scontent"]','div[role="main"] div[data-pagelet] img[src*="scontent"]'],tier3:['div[role="main"] img[src*="scontent"]','img[src*="scontent"]']};function $(e){return[...e.tier1||[],...e.tier2||[],...e.tier3||[]]}var fe=/^\$[\d,]+(\.\d{2})?$/,nt=[/Listed in (.+)/i,/Location: (.+)/i,/in ([A-Z][a-z]+,?\s*[A-Z]{2})/],it=[/Listed (\d+) (day|week|hour|minute)s? ago/i,/(\d+) (day|week|hour|minute)s? ago/i];var Jt=["marketplace","facebook marketplace","listing","item","product","details","seller details","description","about this item","chat history is missing","message seller","send message","is this still available","see more","see less","show more","sponsored","suggested for you","similar items","related items"],Yt=[/^(send|chat|message|call|contact)/i,/^(see|view|show|hide|load)\s+(more|less|all)/i,/facebook/i,/messenger/i,/^(listed|posted|sold)\s+(in|on|ago)/i,/^\d+\s+(views?|likes?|saves?|comments?)/i,/^(share|save|report|hide)\s*(this)?/i,/history is (missing|unavailable)/i,/^(sign|log)\s*(in|out|up)/i,/^(join|create|start)/i,/enter your pin/i,/restore chat/i,/end-to-end encrypted/i,/^\d+\s*(new\s*)?(message|notification)/i,/your (message|chat|conversation)/i,/turn on notifications/i,/^\s*•\s*/,/^(tap|click|press)\s+(to|here)/i,/learn more$/i];function S(e){if(!e)return!0;let t=e.toLowerCase().trim();if(Jt.includes(t))return!0;for(let o of Yt)if(o.test(e))return!0;return e.length<Re}function st(e,t){if(!e||!t)return!1;let o=/iphone|ipad|macbook|playstation|ps5|xbox|nintendo|airpods/i;return e<10&&o.test(t)}function J(e){let t=window.getComputedStyle(e);return parseFloat(t.fontSize)||0}function O(){return document.querySelector('div[role="main"]')}function at(e=W){let t=O();return t?t.innerText.substring(0,e):document.body.innerText.substring(0,e)}function w(e){if(!e)return"";let t=document.createElement("div");return t.textContent=e,t.innerHTML}function ge(e){if(!e)return"#";try{let t=new URL(e);return["https:","http:"].includes(t.protocol)?e:"#"}catch{return"#"}}function v(e){if(!e)return null;if(e.toLowerCase()==="free")return 0;let t=e.replace(/[^0-9.]/g,""),o=parseFloat(t);return isNaN(o)?null:o}function T(e){return e==null?"N/A":e===0?"Free":"$"+e.toLocaleString("en-US",{minimumFractionDigits:0,maximumFractionDigits:0})}function Y(e){if(!e)return null;let t=e.replace(/[^\w\s-]/g," ").replace(/\s+/g," ").trim().substring(0,100);return`https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(t)}&LH_Complete=1&LH_Sold=1&_sop=13`}function he(e,t,o,r=.87){return t==null||o==null||e==null?{low:null,high:null}:{low:Math.round(t*r-e),high:Math.round(o*r-e)}}function xe(e,t){return t<0?"profit-negative":e<0?"profit-mixed":"profit-positive"}function lt(e,t=24*60*60*1e3){return e?Date.now()-e<t:!1}function K(){let e=window.location.href.match(/\/marketplace\/item\/(\d+)/);return e?e[1]:null}function Q(){return window.location.href.includes("/marketplace/item/")}function ct(e,t,o=Ne,r=null){return new Promise(n=>{let s=Date.now(),i=M();if(i?.itemId===t&&i?.title){n(!0);return}let a=()=>{if(r&&!b(r)){n(!1);return}let l=pt(),c=Date.now()-s,p=S(l),d=l&&!p&&l!==e&&c>=se,m=!e&&l&&!p&&c>=se;if(d||m){let E=Kt();if(E&&Qt(l,E)){n(!0);return}}if(c>o){n("timeout");return}setTimeout(a,200)};a()})}function Kt(){let e=document.querySelectorAll('h1, [role="heading"][aria-level="1"]');for(let o of e){let r=o.textContent.trim();if(r.length>10&&r.length<200&&!r.startsWith("$")&&!/^\d+$/.test(r)&&!S(r))return r}let t=O();if(t){let o=t.querySelectorAll('span[dir="auto"]');for(let r of o){let n=r.textContent.trim(),s=J(r);if(n.length>10&&n.length<200&&s>=20&&!n.startsWith("$")&&!/^\d+$/.test(n)&&!S(n))return n}}return null}function Qt(e,t){if(!e||!t)return!1;let o=e.replace(/^Marketplace\s*[-–]\s*/i,"").trim().toLowerCase(),r=t.replace(/^Marketplace\s*[-–]\s*/i,"").trim().toLowerCase();if(o===r||o.includes(r)||r.includes(o))return!0;let n=Math.min(o.length,r.length,30);return n>=15&&o.substring(0,n)===r.substring(0,n)}function Zt(){let e=document.title||"";if(!e)return null;let t=e.replace(/\s*[\|\-]\s*(Facebook|Marketplace).*$/i,"").trim();if(!t||t.length<5)return null;let o=t.replace(/\s*[-–]\s*\$[\d,]+.*$/,"").trim();return o&&o.length>=5&&(t=o),S(t)||t.startsWith("$")||/^\d+$/.test(t)?null:t}function eo(){let t=(document.title||"").match(/\$[\d,]+/);if(t){let o=v(t[0]);if(o>=ae)return o}return null}function pt(){let e=Zt();if(e)return e;let t=$(et);for(let n of t)try{let s=document.querySelectorAll(n);for(let i of s){let a=i.textContent.trim();if(a.length>15&&a.length<V&&!a.startsWith("$")&&!/^\d+$/.test(a)&&!S(a))return a}}catch{}let o=O();if(o){let n=o.querySelectorAll('span[dir="auto"]'),s=[];for(let i of n){let a=i.textContent.trim();if(a.length>15&&a.length<200&&!a.startsWith("$")&&!S(a)&&!/^\d+$/.test(a)){let l=J(i);s.push({text:a,fontSize:l,element:i})}}if(s.sort((i,a)=>a.fontSize-i.fontSize),s.length>0)return s[0].text}let r=document.querySelectorAll('h1, h2, [role="heading"]');for(let n of r){let s=n.textContent.trim();if(s.length>10&&s.length<V&&!S(s)&&!s.startsWith("$"))return s}return null}function to(){let e=eo();if(e)return e;let t=document.querySelector("h1");if(t){let s=t.closest("div");if(s){let i=s.parentElement?.querySelectorAll("span")||[];for(let a of i){let l=a.textContent.trim();if(fe.test(l))return v(l)}}}let o=document.querySelectorAll("span"),r=[];for(let s of o){let i=s.textContent.trim();if(fe.test(i)){let a=J(s),l=v(i);r.push({element:s,price:l,fontSize:a})}}if(r.sort((s,i)=>i.fontSize-s.fontSize),r.length>0){let s=r.find(i=>i.price>=ae&&i.fontSize>=$e);return s?s.price:r[0].price}let n=O();if(n){let i=n.innerText.match(/\$[\d,]+(\.\d{2})?/);if(i)return v(i[0])}return null}function oo(){let e=$(tt);for(let t of e)try{let o=document.querySelectorAll(t);for(let r of o){let n=r.textContent.trim();for(let s of nt){let i=n.match(s);if(i)return i[1]||n}if(/^[A-Z][a-z]+,?\s*[A-Z]{2}$/.test(n))return n}}catch{}return null}function ro(){let e=$(ot);for(let t of e)try{let o=document.querySelector(t);if(o&&o.textContent.trim()&&o.textContent.trim().length<50)return o.textContent.trim()}catch{}return null}function no(){let e=document.querySelectorAll("span");for(let t of e){let o=t.textContent.trim();for(let r of it)if(r.test(o))return o}return null}function U(){let t=$(rt);for(let o of t)try{let r=document.querySelectorAll(o),n=null,s=0;for(let i of r){if(!i.src)continue;let a=i.naturalWidth||i.width||0,l=i.naturalHeight||i.height||0,c=Math.max(a,l);c>=200&&c>s&&(n=i.src,s=c)}if(n)return n}catch{}return null}function dt(e){return{title:pt(),price:to(),location:oo(),seller:ro(),daysListed:no(),imageUrl:U(),itemId:e,source:"dom"}}function y(e,t="GET",o){return new Promise(r=>{try{chrome.runtime.sendMessage({type:"apiRequest",path:e,method:t,body:o},n=>{if(chrome.runtime.lastError||!n){r({ok:!1,status:0,error:chrome.runtime.lastError?.message||"No response"});return}n.status===401&&R({loggedIn:!1,currentUser:null}),r(n)})}catch(n){r({ok:!1,status:0,error:n.message})}})}async function ut(){if(!x())return null;let e=at(W),t=await y("/api/extract","POST",{pageText:e,url:window.location.href});return!t.ok||!t.data?null:t.data}function mt(e,t){return{title:e.title||null,price:typeof e.price=="number"?e.price:v(e.price),location:e.location||null,seller:e.seller||null,daysListed:e.daysListed||null,imageUrl:null,itemId:t,source:"ai"}}function io(){return new Promise(e=>{chrome.runtime.sendMessage({type:"captureScreenshot"},t=>{if(chrome.runtime.lastError){e(null);return}if(!t||!t.success){e(null);return}e(t.screenshot)})})}async function ft(){if(!x())return null;let e=window.location.href,t=await io();if(!t||window.location.href!==e)return null;let o=await y("/api/vision-extract","POST",{screenshot:t,url:e});return!o.ok||!o.data||o.data.error?null:o.data}function gt(e,t){return{title:e.title||null,price:typeof e.price=="number"?e.price:v(e.price),location:e.location||null,seller:e.seller||null,daysListed:e.daysListed||null,imageUrl:null,itemId:t,source:"vision"}}var z={CLOUD:"cloud",LOCAL:"local",REJECTED:"rejected",FAILED:"failed"};function ht(e){if(e&&e.ok)return{action:"cloud",message:"Deal saved to your dashboard"};let t=e?e.status:0,o=typeof e?.data?.error=="string"?e.data.error:null;return t===403||t===429?{action:"reject",message:o||"Deal limit reached. Upgrade to save more."}:t===401?{action:"fallback_local",message:"Session expired. Saved on this device only, sign in to sync."}:{action:"fallback_local",message:"Could not reach FlipChecker. Saved on this device only, not synced."}}function xt(e){return!e||typeof e!="string"?"":e.toLowerCase().replace(/[^\w\s]/g," ").replace(/\s+/g," ").trim().substring(0,60).trim().replace(/ /g,"_")}var yt={graphql:"graphql",ai:"ai",vision:"ai",dom:"dom",document_title:"meta"};function bt(e){return Object.prototype.hasOwnProperty.call(yt,e)?yt[e]:null}async function Z(e){if(!x())return{error:"auth_required"};let t=await y("/api/price-lookup","POST",{query:e});if(t.status===401)return{error:"auth_required"};if(t.status===429)return{error:"limit_reached",message:t.data?.error};if(t.status===0)return{error:"network_error"};if(!t.ok||!t.data)return{error:"api_error"};let o=t.data;return{source:o.source,ebay_low:o.prices?.low,ebay_high:o.prices?.high,ebay_avg:o.prices?.avg,ebay_median:o.prices?.median,sample_count:o.prices?.sample_count,samples:o.samples,ebay_url:o.ebay_search_url,usage:o.usage}}async function vt(e,t){let o=async i=>await so(e)?{status:z.LOCAL,message:i}:{status:z.FAILED,message:"Could not save deal"};if(!x())return o("Saved on this device only. Sign in to sync.");let r=t&&!t.error,n=await y("/api/deals","POST",{url:window.location.href,title:e.title,price:e.price,itemId:e.itemId,extractionMethod:bt(e.source),location:e.location,sellerName:e.seller,images:e.images?.length?e.images:e.imageUrl?[e.imageUrl]:null,ebay_search_url:r&&t.ebay_url||null,priceData:r?{ebayLow:t.ebay_low,ebayHigh:t.ebay_high,ebayAvg:t.ebay_avg}:null}),s=ht(n);return s.action==="cloud"?{status:z.CLOUD,message:s.message}:s.action==="reject"?{status:z.REJECTED,message:s.message}:o(s.message)}function so(e){let t={id:Date.now()+"_"+Math.random().toString(36).substr(2,9),title:e.title||"Unknown Item",price:e.price,url:window.location.href,imageUrl:e.imageUrl||e.images&&e.images[0]||null,ebayUrl:Y(e.title),savedAt:new Date().toISOString()};return new Promise(o=>{chrome.storage.local.get(["savedDeals"],r=>{let n=r.savedDeals||[];n.unshift(t),n.length>Me&&n.pop(),chrome.storage.local.set({savedDeals:n},()=>{chrome.runtime.lastError?o(!1):o(!0)})})})}function Et(e){return new Promise(t=>{let o=xt(e);if(!o){t(null);return}let r=`flipchecker_sold_${o}`;chrome.storage.local.get([r],n=>{let s=n[r];t(s&&lt(s.timestamp,Be)?s:null)})})}function ee(){return new Promise(e=>{try{chrome.runtime.sendMessage({type:"getAuthStatus"},t=>{if(chrome.runtime.lastError||!t){e();return}R({loggedIn:!!t.loggedIn,currentUser:t.loggedIn&&t.user||null}),e()})}catch{e()}})}function kt(e){let t=o=>{o.type==="authSuccess"?ee().then(e):o.type==="authCleared"&&R({loggedIn:!1,currentUser:null})};return chrome.runtime.onMessage.addListener(t),()=>{chrome.runtime.onMessage.removeListener(t)}}function _t(e){let t=o=>{o.type==="soldDataAvailable"&&e(o.data)};return chrome.runtime.onMessage.addListener(t),()=>{chrome.runtime.onMessage.removeListener(t)}}function L(){return x()}function wt(){chrome.runtime.sendMessage({type:"openLogin"})}function Ct(){chrome.runtime.sendMessage({type:"openUpgrade"})}function It(){return`
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Space+Grotesk:wght@400;500;600;700&display=swap');

      * {
        box-sizing: border-box;
        font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }
      .container {
        background: #F8F4E8;
        color: #09090B;
        padding: 0;
        width: 310px;
        border: 2px solid #09090B;
        box-shadow: 4px 4px 0px #09090B;
      }
      .header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 16px;
        border-bottom: 2px solid #09090B;
        background: #09090B;
      }
      .logo {
        font-family: 'Dela Gothic One', cursive;
        font-weight: 400;
        font-size: 14px;
        color: #D2E823;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      .tier-badge {
        font-size: 9px;
        padding: 2px 6px;
        background: #D2E823;
        color: #09090B;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        border: 1px solid #09090B;
      }
      .tier-flipper { background: #D2E823; color: #09090B; }
      .tier-pro { background: #D2E823; color: #09090B; }
      .close-btn {
        background: none;
        border: none;
        color: #ffffff50;
        cursor: pointer;
        font-size: 18px;
        padding: 0;
        line-height: 1;
      }
      .close-btn:hover { color: #fff; }
      .price-section {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 16px;
        border-bottom: 2px solid #09090B;
      }
      .listing-image {
        width: 64px;
        height: 64px;
        object-fit: cover;
        border: 2px solid #09090B;
        flex-shrink: 0;
      }
      .price-info {
        flex: 1;
        min-width: 0;
        text-align: center;
      }
      .current-price {
        font-family: 'Dela Gothic One', cursive;
        font-size: 32px;
        font-weight: 400;
        color: #09090B;
      }
      .title {
        font-size: 12px;
        color: #09090B99;
        margin-top: 4px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .alert-match {
        background: #D2E82340;
        color: #09090B;
        padding: 8px 16px;
        font-size: 12px;
        font-weight: 700;
        border-bottom: 2px solid #09090B;
        text-align: center;
        border-left: 4px solid #D2E823;
      }
      .alert-match-icon {
        margin-right: 4px;
      }
      .warning {
        background: #fef2f2;
        color: #dc2626;
        padding: 8px 16px;
        font-size: 12px;
        font-weight: 600;
        border-bottom: 2px solid #09090B;
        text-align: center;
      }
      .login-prompt {
        background: #fff;
        color: #09090B;
        padding: 12px 16px;
        font-size: 12px;
        border-bottom: 2px solid #09090B;
        text-align: center;
      }
      .login-btn {
        background: #09090B;
        color: #D2E823;
        border: 2px solid #09090B;
        padding: 6px 14px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        margin-top: 8px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        transition: transform 0.1s, box-shadow 0.1s;
        box-shadow: 2px 2px 0px #09090B;
      }
      .login-btn:hover {
        transform: translate(1px, 1px);
        box-shadow: 1px 1px 0px #09090B;
      }
      .upgrade-prompt {
        background: #fff;
        color: #09090B;
        padding: 12px 16px;
        font-size: 12px;
        border-bottom: 2px solid #09090B;
        text-align: center;
      }
      .upgrade-btn {
        background: #D2E823;
        color: #09090B;
        border: 2px solid #09090B;
        padding: 6px 14px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        margin-top: 8px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        transition: transform 0.1s, box-shadow 0.1s;
        box-shadow: 2px 2px 0px #09090B;
      }
      .upgrade-btn:hover {
        transform: translate(1px, 1px);
        box-shadow: 1px 1px 0px #09090B;
      }
      .ebay-section {
        background: #fff;
        padding: 12px 16px;
        border-bottom: 2px solid #09090B;
      }
      .ebay-label {
        font-size: 10px;
        color: #09090B80;
        text-transform: uppercase;
        letter-spacing: 1px;
        font-weight: 700;
        margin-bottom: 4px;
      }
      .ebay-range {
        font-family: 'Dela Gothic One', cursive;
        font-size: 18px;
        font-weight: 400;
        color: #09090B;
      }
      .source-tag {
        font-size: 10px;
        color: #09090B60;
        margin-top: 4px;
        font-weight: 600;
      }
      .profit-section {
        background: #fff;
        padding: 12px 16px;
        border-bottom: 2px solid #09090B;
      }
      .profit-label {
        font-size: 10px;
        color: #09090B80;
        text-transform: uppercase;
        letter-spacing: 1px;
        font-weight: 700;
        margin-bottom: 4px;
      }
      .profit-range {
        font-family: 'Dela Gothic One', cursive;
        font-size: 18px;
        font-weight: 400;
      }
      .profit-positive { color: #16a34a; }
      .profit-negative { color: #dc2626; }
      .profit-mixed { color: #ca8a04; }
      .meta {
        font-size: 11px;
        color: #09090B80;
        padding: 8px 16px;
        border-bottom: 2px solid #09090B;
      }
      .meta-item { margin-bottom: 2px; font-weight: 500; }
      .buttons {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px 16px;
      }
      .btn {
        padding: 10px 16px;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        text-align: center;
        text-decoration: none;
        display: block;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        border: 2px solid #09090B;
        transition: transform 0.1s, box-shadow 0.1s;
        box-shadow: 2px 2px 0px #09090B;
      }
      .btn:hover {
        transform: translate(1px, 1px);
        box-shadow: 1px 1px 0px #09090B;
      }
      .btn-primary {
        background: #09090B;
        color: #D2E823;
      }
      .btn-secondary {
        background: #fff;
        color: #09090B;
      }
      .btn-success {
        background: #D2E823;
        color: #09090B;
      }
      .btn:disabled { opacity: 0.5; cursor: not-allowed; }
      .saved-msg {
        text-align: center;
        font-size: 12px;
        font-weight: 700;
        padding: 0 16px;
        display: none;
      }
      .saved-msg.success { color: #16a34a; }
      .saved-msg.local { color: #ca8a04; }
      .saved-msg.error { color: #dc2626; }
      .footer {
        padding: 8px 16px;
        border-top: 2px solid #09090B;
        font-size: 10px;
        color: #09090B60;
        text-align: center;
        font-weight: 600;
      }
      .loading {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        color: #09090B80;
        font-weight: 600;
      }
      .spinner {
        width: 20px;
        height: 20px;
        border: 2px solid #09090B20;
        border-top-color: #D2E823;
        border-radius: 50%;
        animation: spin 1s linear infinite;
        margin-right: 8px;
      }
      @keyframes spin { to { transform: rotate(360deg); } }
      .samples {
        margin-top: 8px;
        padding-top: 8px;
        border-top: 2px solid #09090B20;
      }
      .sample-item {
        font-size: 11px;
        color: #09090B80;
        margin-bottom: 4px;
        display: flex;
        justify-content: space-between;
        font-weight: 500;
      }
      .sample-price { color: #09090B; font-weight: 700; }
      .ebay-section.real-data {
        background: #D2E82320;
        border-left: 4px solid #D2E823;
      }
      .real-badge {
        background: #D2E823;
        color: #09090B;
        padding: 2px 6px;
        font-size: 9px;
        font-weight: 700;
        margin-right: 4px;
        border: 1px solid #09090B;
      }
      .ebay-stats-row {
        display: flex;
        justify-content: space-between;
        font-size: 12px;
        color: #09090B80;
        margin-top: 4px;
        font-weight: 600;
      }
      .get-real-data {
        margin-top: 8px;
        padding-top: 8px;
        border-top: 2px solid #09090B20;
        font-size: 11px;
        color: #09090B80;
        text-align: center;
        font-weight: 600;
      }
    </style>
  `}function ao(){let e=qe();if(!e)return"";let t=e.tier||"free";return t==="flipper"?'<span class="tier-badge tier-flipper">Flipper</span>':t==="pro"?'<span class="tier-badge tier-pro">Pro</span>':'<span class="tier-badge">Free</span>'}async function St(e,t=null,o=[]){let r=K();if(e.itemId&&e.itemId!==r)return;let n=document.getElementById(_);n&&n.remove();let s=document.createElement("div");s.id=_;let i=s.attachShadow({mode:"open"}),a=t&&!t.error,l=L(),c=t?.error==="limit_reached",p=a&&t.ebay_low!=null&&t.ebay_high!=null,d=null,m=null,E="profit-positive";if(p&&e.price){let u=he(e.price,t.ebay_low,t.ebay_high);d=u.low,m=u.high,E=xe(d,m)}let Ce=st(e.price,e.title),Ie=t?.ebay_url||Y(e.title),$t=ao(),Ot=e.images&&e.images[0],Ut=U(),Se=Ot||e.imageUrl||Ut||null,g=`
    ${It()}
    <div class="container">
      <div class="header">
        <span class="logo">FLIPCHECKER ${$t}</span>
        <button class="close-btn" id="close-overlay">&times;</button>
      </div>

      <div class="price-section">
        ${Se?`<img class="listing-image" src="${ge(Se)}" alt="" />`:""}
        <div class="price-info">
          <div class="current-price">${T(e.price)}</div>
          <div class="title" title="${w(e.title||"")}">${w(e.title)||"Unknown Item"}</div>
        </div>
      </div>

      ${o.length>0?o.map(u=>`<div class="alert-match"><span class="alert-match-icon">\u{1F514}</span> ALERT MATCH: ${w(u.search_query)}${u.max_price?` \u2014 under $${u.max_price}`:""}!</div>`).join(""):""}
      ${Ce?'<div class="warning">Warning: Price seems suspiciously low</div>':""}
  `;l||(g+=`
      <div class="login-prompt">
        <div style="font-weight: 700;">Sign in for real eBay price data</div>
        <button class="login-btn" id="login-btn">Sign In Free</button>
      </div>
    `),c&&(g+=`
      <div class="upgrade-prompt">
        <div style="font-weight: 700;">Daily lookup limit reached</div>
        <button class="upgrade-btn" id="upgrade-btn">Upgrade for More</button>
      </div>
    `);let A=await Et(e.title);if(A&&A.stats&&A.stats.count>0){let u=A.stats;if(e.price){let f=he(e.price,u.low,u.high);d=f.low,m=f.high,E=xe(d,m)}if(g+=`
      <div class="ebay-section real-data">
        <div class="ebay-label">
          <span class="real-badge">SOLD</span> eBay Sold Search Results
        </div>
        <div class="ebay-range">${T(u.low)} - ${T(u.high)}</div>
        <div class="ebay-stats-row">
          <span>Median: ${T(u.median)}</span>
          <span>Avg: ${T(u.avg)}</span>
        </div>
        <div class="source-tag">${u.count} sold listings from your eBay search. Check they match this exact item and condition.</div>
        ${A.samples&&A.samples.length>0?`
          <div class="samples">
            ${A.samples.slice(0,3).map(f=>`
              <div class="sample-item">
                <span>${w(f.title.substring(0,25))}...</span>
                <span class="sample-price">$${Number(f.price)||0}</span>
              </div>
            `).join("")}
          </div>
        `:""}
      </div>
    `,d!==null){let f=e.price?Math.round(d/e.price*100):null,k=e.price?Math.round(m/e.price*100):null;g+=`
        <div class="profit-section">
          <div class="profit-label">Est. Profit (after fees)</div>
          <div class="profit-range ${E}">
            ${d>=0?"+":""}$${d} to ${m>=0?"+":""}$${m}
          </div>
          ${f!==null?`<div class="source-tag">ROI: ${f}% \u2013 ${k}%</div>`:""}
        </div>
      `}}else if(a&&p){let f={estimate:"Basic estimate",ebay_active:"eBay active listings",ebay_sold:"eBay sold data"}[t.source]||t.source;if(g+=`
      <div class="ebay-section">
        <div class="ebay-label">Est. eBay Value</div>
        <div class="ebay-range">${T(t.ebay_low)} - ${T(t.ebay_high)}</div>
        <div class="source-tag">Source: ${w(f)}</div>
        ${t.samples&&t.samples.length>0?`
          <div class="samples">
            ${t.samples.slice(0,3).map(k=>`
              <div class="sample-item">
                <span>${w(k.title.substring(0,30))}...</span>
                <span class="sample-price">$${Number(k.price)||0}</span>
              </div>
            `).join("")}
          </div>
        `:""}
        <div class="get-real-data">
          Click "Check eBay Sold Prices" below for real prices
        </div>
      </div>
    `,d!==null){let k=e.price?Math.round(d/e.price*100):null,ie=e.price?Math.round(m/e.price*100):null;g+=`
        <div class="profit-section">
          <div class="profit-label">Est. Profit (after fees)</div>
          <div class="profit-range ${E}">
            ${d>=0?"+":""}$${d} to ${m>=0?"+":""}$${m}
          </div>
          ${k!==null?`<div class="source-tag">ROI: ${k}% \u2013 ${ie}%</div>`:""}
        </div>
      `}}else a&&!p?g+=`
      <div class="ebay-section">
        <div class="ebay-label">Est. eBay Value</div>
        <div class="ebay-range" style="font-size: 14px; color: #09090B80;">Insufficient market data</div>
        <div class="source-tag">Unable to estimate profit. Try searching eBay manually below.</div>
      </div>
    `:l&&!c&&(g+=`
      <div class="ebay-section">
        <div class="ebay-label">Est. eBay Value</div>
        <div class="ebay-range" style="font-size: 14px; color: #09090B80;">Market data unavailable</div>
        <div class="source-tag">Could not load pricing. Close and click Check Flip to retry.</div>
      </div>
    `);g+=`
    <div class="meta">
      ${e.location?`<div class="meta-item">Location: ${w(e.location)}</div>`:""}
      ${e.seller?`<div class="meta-item">Seller: ${w(e.seller)}</div>`:""}
      ${e.daysListed?`<div class="meta-item">${w(e.daysListed)}</div>`:""}
    </div>

    <div class="buttons">
      ${Ie?`<a href="${ge(Ie)}" target="_blank" rel="noopener" class="btn btn-primary">Check eBay Sold Prices</a>`:""}
      <button class="btn btn-success" id="save-deal">Save Deal</button>
    </div>

    <div class="saved-msg" id="saved-msg"></div>
  `,t?.usage&&(g+=`
      <div class="footer">
        ${t.usage.used}/${t.usage.limit} lookups used today
      </div>
    `),g+=`
    <div class="footer">
      Pricing data powered by eBay. eBay and the eBay logo are trademarks of eBay Inc.
    </div>
  `,g+="</div>",i.innerHTML=g,i.getElementById("close-overlay").addEventListener("click",()=>Lt(s));let Te=i.getElementById("login-btn");Te&&Te.addEventListener("click",()=>{wt()});let Le=i.getElementById("upgrade-btn");Le&&Le.addEventListener("click",()=>{Ct()}),i.getElementById("save-deal").addEventListener("click",async()=>{let u=i.getElementById("save-deal"),f=i.getElementById("saved-msg");u.disabled=!0,u.textContent="Saving...";let k=await vt(e,t);u.disabled=!1,u.textContent="Save Deal";let ie={cloud:"success",local:"local",rejected:"error",failed:"error"};f.textContent=k.message,f.className="saved-msg "+(ie[k.status]||"error"),f.style.display="block",setTimeout(()=>{f.style.display="none"},6e3)}),document.body.appendChild(s)}function Tt(e,t){let o=document.getElementById(_);o&&o.remove();let r=document.createElement("div");r.id=_;let n=r.attachShadow({mode:"open"});n.innerHTML=`
    ${It()}
    <style>
      .confirm { padding: 12px 16px; }
      .confirm-note { font-size: 12px; font-weight: 600; margin-bottom: 10px; }
      .confirm label { display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; margin: 8px 0 4px; }
      .confirm input {
        width: 100%; padding: 8px; font-size: 13px;
        border: 2px solid #09090B; background: #fff; color: #09090B;
      }
      .confirm-error { color: #dc2626; font-size: 12px; font-weight: 700; margin-top: 8px; display: none; }
    </style>
    <div class="container">
      <div class="header">
        <span class="logo">FLIPCHECKER</span>
        <button class="close-btn" id="close-overlay">&times;</button>
      </div>
      <form class="confirm" id="confirm-form">
        <div class="confirm-note">Couldn't read this listing reliably. Confirm the details to check it.</div>
        <label for="confirm-title">Item</label>
        <input id="confirm-title" type="text" maxlength="300" placeholder="e.g. Nintendo Switch OLED 64GB" />
        <label for="confirm-price">Asking price ($)</label>
        <input id="confirm-price" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0" />
        <div class="confirm-error" id="confirm-error">Enter the item name and asking price.</div>
        <div class="buttons" style="padding: 12px 0 0;">
          <button class="btn btn-success" type="submit">Check Flip</button>
        </div>
      </form>
    </div>
  `;let s=n.getElementById("confirm-title"),i=n.getElementById("confirm-price");s.value=e.title||"",i.value=typeof e.price=="number"?String(e.price):"",n.getElementById("close-overlay").addEventListener("click",()=>Lt(r)),n.getElementById("confirm-form").addEventListener("submit",a=>{a.preventDefault();let l=s.value.trim(),c=parseFloat(i.value);if(!l||!Number.isFinite(c)||c<0){n.getElementById("confirm-error").style.display="block";return}t({title:l,price:c})}),["keydown","keyup","keypress"].forEach(a=>{r.addEventListener(a,l=>l.stopPropagation())}),document.body.appendChild(r),(e.title?i:s).focus()}function be(e){let t=document.getElementById(_);t&&t.remove();let o=document.createElement("div");o.id=_;let r=o.attachShadow({mode:"open"});return r.innerHTML=`
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Space+Grotesk:wght@400;500;600;700&display=swap');

      * {
        box-sizing: border-box;
        font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }
      .container {
        background: #F8F4E8;
        color: #09090B;
        padding: 0;
        width: 310px;
        border: 2px solid #09090B;
        box-shadow: 4px 4px 0px #09090B;
      }
      .header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 16px;
        border-bottom: 2px solid #09090B;
        background: #09090B;
      }
      .logo {
        font-family: 'Dela Gothic One', cursive;
        font-weight: 400;
        font-size: 14px;
        color: #D2E823;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      .loading {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 40px;
        color: #09090B80;
        font-weight: 600;
      }
      .spinner {
        width: 24px;
        height: 24px;
        border: 2px solid #09090B20;
        border-top-color: #D2E823;
        border-radius: 50%;
        animation: spin 1s linear infinite;
        margin-right: 12px;
      }
      @keyframes spin { to { transform: rotate(360deg); } }
    </style>
    <div class="container">
      <div class="header">
        <span class="logo">FLIPCHECKER</span>
      </div>
      <div class="loading">
        <div class="spinner"></div>
        <span>Fetching prices...</span>
      </div>
    </div>
  `,document.body.appendChild(o),o}var ye=null;function Lt(e){e.remove(),ye&&te(ye)}function te(e){ye=e;let t=document.getElementById(_);t&&t.remove();let o=document.getElementById(P);o&&o.remove();let r=document.createElement("button");r.id=P,r.innerHTML="\u{1F4B0} CHECK FLIP",r.style.cssText=`
    position: fixed;
    bottom: 80px;
    right: 20px;
    z-index: 2147483646;
    background: #D2E823;
    color: #09090B;
    border: 2px solid #09090B;
    padding: 10px 18px;
    font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    box-shadow: 3px 3px 0px #09090B;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    transition: transform 0.1s, box-shadow 0.1s;
  `,r.addEventListener("mouseenter",()=>{r.style.transform="translate(1px, 1px)",r.style.boxShadow="2px 2px 0px #09090B"}),r.addEventListener("mouseleave",()=>{r.style.transform="translate(0, 0)",r.style.boxShadow="3px 3px 0px #09090B"}),r.addEventListener("click",()=>{r.remove(),e()}),document.body.appendChild(r)}var q=null,At=0,lo=5*60*1e3;async function co(){let e=Date.now();if(q&&e-At<lo)return q;if(!x())return[];let t=await y("/api/alerts","GET");return t.ok?(q=t.data?.alerts||[],At=e,q):q||[]}function po(e,t){if(!e||!t)return!1;let o=e.toLowerCase(),r=t.toLowerCase();if(o.includes(r))return!0;let n=r.split(/\s+/).filter(a=>a.length>2),s=o.split(/\s+/).filter(a=>a.length>2);return n.length===0?!1:n.filter(a=>s.some(l=>l.includes(a)||a.includes(l))).length/n.length>=.6}function uo(e,t){x()&&y("/api/alerts/match","POST",{alert_id:e.id,listing_title:t.title,listing_price:t.price,source_url:window.location.href}).then(o=>{o.ok})}async function Ft(e){if(!e?.title)return[];let t=await co();if(!t.length)return[];let o=[];for(let r of t){let n=po(e.title,r.search_query),s=!r.max_price||e.price&&e.price<=r.max_price;n&&s&&(o.push(r),uo(r,e))}return o.length>0,o}function ve(e){if(!e)return!1;try{let o=new URL(e).pathname;return!(!o.startsWith("/marketplace")||o.includes("/marketplace/item/")||o.includes("/marketplace/profile/")||o.includes("/marketplace/you/")||o.includes("/marketplace/create"))}catch{return!1}}function Bt(){let e=[],t=new Set,o=document.querySelectorAll('a[href*="/marketplace/item/"]');for(let r of o){let n=r.href.match(/\/marketplace\/item\/(\d+)/);if(!n)continue;let s=n[1];if(t.has(s))continue;t.add(s);let i=mo(r);if(!i)continue;let a=fo(i);if(!a)continue;let l=go(i);if(l===null)continue;let c=r.href.split("?")[0];e.push({id:s,title:a,price:l,url:c,cardElement:i})}return e}function mo(e){let t=e;for(let o=0;o<6&&t.parentElement;o++){t=t.parentElement;let r=t.querySelector("img"),n=t.textContent||"",s=/\$[\d,]+/.test(n);if(r&&s&&n.length>20)return t}return e.closest("div[class]")||e.parentElement}function fo(e){let t=e.querySelectorAll('span[dir="auto"]');for(let o of t){let r=o.textContent?.trim();if(r&&!/^\$[\d,]+/.test(r)&&!(r.length<10)&&!/^(Listed|Free|Pending|Available|Sold|New|Used)$/i.test(r))return r}return null}function go(e){let t=e.querySelectorAll("span");for(let o of t){let r=o.textContent?.trim();if(r&&/^\$[\d,]+(\.\d{2})?$/.test(r)){let n=v(r);if(n!==null&&n>0)return n}}return null}var D=!1,G=new Map,oe=new Map,B=null,I=!1,C=null,N=null;function ke(){I=!1,!1&&L()&&chrome.storage.local.get(["watchlistFilters"],e=>{let t=e.watchlistFilters;if(!t||t.length===0)return;let o=t.filter(r=>r.is_active!==!1);o.length!==0&&(setTimeout(()=>{I||Mt(o)},1e3),ho(o))})}function ho(e){B&&B.disconnect();let t=document.querySelector('div[role="main"]')||document.body;B=new MutationObserver(()=>{I||(N&&clearTimeout(N),N=setTimeout(()=>{!I&&!D&&(yo(),Mt(e))},500))}),B.observe(t,{childList:!0,subtree:!0})}async function Mt(e){if(!(D||I||!L()||!e.length)){D=!0,vo();try{let t=Bt(),o=Date.now();for(let[i,a]of G)o-a>Ue&&G.delete(i);let r=t.filter(i=>!G.has(i.id));if(r.length===0){Ee(),D=!1;return}let n=[];for(let i of r){for(let a of e)if(xo(i,a)){n.push({listing:i,filter:a});break}G.set(i.id,o)}let s=n.slice(0,ze);for(let{listing:i,filter:a}of s){if(I)break;let l=await Z(i.title);if(I)break;if(l?.error){if(l.error==="limit_reached"||l.error==="auth_required"||l.error==="network_error")break;continue}let c=l?.ebay_avg;if(!c)continue;let p=Math.round(c*.87-i.price);p>=a.min_profit&&(Dt(i.cardElement,i.id,p),bo(i,a,l,p)),I||await new Promise(d=>setTimeout(d,Oe))}}catch{}finally{Ee(),D=!1}}}function xo(e,t){if(!e.price||e.price<=0||e.price>t.max_buy_price)return!1;let o=e.title.toLowerCase();return t.keywords.toLowerCase().split(/\s+/).filter(n=>n.length>0).every(n=>o.includes(n))}function Dt(e,t,o){if(!e||e.querySelector("[data-flipchecker-badge]"))return;let n=e.querySelector("img")?.closest("div")||e;window.getComputedStyle(n).position==="static"&&(n.style.position="relative");let i=document.createElement("div");i.setAttribute("data-flipchecker-badge",t),i.style.cssText=`
    position: absolute;
    top: 8px;
    left: 8px;
    z-index: 10;
    background: #16a34a;
    color: #fff;
    border-radius: 9999px;
    padding: 4px 10px;
    font-size: 12px;
    font-weight: 600;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    display: flex;
    align-items: center;
    gap: 4px;
    box-shadow: 0 2px 4px rgba(0,0,0,0.3);
    pointer-events: auto;
  `;let a=document.createElement("span");a.textContent=`\u{1F525} +$${o} profit`;let l=document.createElement("span");l.textContent="\xD7",l.style.cssText=`
    cursor: pointer;
    margin-left: 4px;
    font-size: 14px;
    opacity: 0.7;
  `,l.addEventListener("click",c=>{c.preventDefault(),c.stopPropagation(),i.remove(),oe.delete(t)}),i.appendChild(a),i.appendChild(l),n.appendChild(i),oe.set(t,{profit:o})}function yo(){for(let[e,t]of oe){if(document.querySelector(`[data-flipchecker-badge="${e}"]`))continue;let o=document.querySelector(`a[href*="/marketplace/item/${e}"]`);if(!o)continue;let r=o.closest("div[class]")||o.parentElement;r&&Dt(r,e,t.profit)}}function bo(e,t,o,r){let n=o?.ebay_avg||null,s={id:`alert_${e.id}_${Date.now()}`,filterId:t.id,title:e.title,price:e.price,ebayAvg:n,profit:r,url:e.url,listingId:e.id,foundAt:new Date().toISOString()};chrome.storage.local.get(["watchlistAlerts"],i=>{let a=i.watchlistAlerts||[];a.some(l=>l.listingId===e.id)||(a.unshift(s),a.length>50&&(a=a.slice(0,50)),chrome.storage.local.set({watchlistAlerts:a}))}),y("/api/watchlist/alerts","POST",{filter_id:t.id,listing_title:e.title,listing_price:e.price,ebay_avg_price:n,estimated_profit:r,listing_url:e.url,fb_listing_id:e.id})}function vo(){if(C)return;C=document.createElement("div"),C.id="flipchecker-scan-indicator",C.style.cssText=`
    position: fixed;
    bottom: 16px;
    left: 16px;
    z-index: 10000;
    background: rgba(22, 33, 62, 0.9);
    color: #4ade80;
    border-radius: 8px;
    padding: 8px 12px;
    font-size: 12px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    display: flex;
    align-items: center;
    gap: 8px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
  `;let e=document.createElement("div");if(e.style.cssText=`
    width: 14px;
    height: 14px;
    border: 2px solid #374151;
    border-top-color: #4ade80;
    border-radius: 50%;
    animation: flipchecker-spin 1s linear infinite;
  `,!document.getElementById("flipchecker-scan-styles")){let o=document.createElement("style");o.id="flipchecker-scan-styles",o.textContent="@keyframes flipchecker-spin { to { transform: rotate(360deg); } }",document.head.appendChild(o)}let t=document.createElement("span");t.textContent="Scanning watchlist...",C.appendChild(e),C.appendChild(t),document.body.appendChild(C)}function Ee(){C&&(C.remove(),C=null)}function re(){I=!0,B&&(B.disconnect(),B=null),N&&(clearTimeout(N),N=null),Ee(),document.querySelectorAll("[data-flipchecker-badge]").forEach(e=>e.remove()),D=!1,G.clear(),oe.clear()}async function Eo(e,t){if(!b(e))return null;let o=null,r=p=>Je(p)?!0:(p&&(p.title||p.price!=null)&&(!o||!o.title&&p.title)&&(o=p),!1),n=Qe(t);if(r(n))return{data:n,method:"graphql",complete:!0};if(L()){let p=!1?await ft():null;if(!b(e))return null;let d=p?gt(p,t):null;if(r(d))return{data:d,method:"vision",complete:!0};let m=await ut();if(!b(e))return null;let E=m?mt(m,t):null;if(r(E))return{data:E,method:"ai",complete:!0}}let s=M()?.title||null,i=await ct(s,t,void 0,e);if(!b(e))return null;let a,l;if(i==="timeout"){let p=document.title.replace(/\s*[\|\-]\s*(Facebook|Marketplace).*$/i,"").replace(/\s*[-–]\s*\$[\d,]+.*$/,"").trim(),d=document.title.match(/\$[\d,]+/);a={title:p||null,price:d?parseFloat(d[0].replace(/[$,]/g,"")):null,location:null,seller:null,daysListed:null,imageUrl:null,itemId:t,source:"document_title"},l="document_title"}else a=dt(t),l="dom";if(r(a))return{data:a,method:l,complete:!0};let c=o||{title:null,price:null,itemId:t,source:l};return{data:{...c,itemId:t},method:c.source||l,complete:!1}}async function ne(){let e=ce(),t=window.location.href,o=K();if(le(null),be({title:"Loading...",itemId:o}),await new Promise(i=>setTimeout(i,Pe)),!b(e)||window.location.href!==t){F(e);return}await ee();let r=await Eo(e,o);if(!r||!b(e)){F(e);return}let{data:n,complete:s}=r;if(!s){Tt(n,i=>{let a=ce();be({title:i.title,itemId:o}),Nt({...n,...i},a)}),F(e);return}await Nt(n,e)}async function Nt(e,t){le(e);let o=null,r=[];if(L()){if(o=await Z(e.title),!b(t)){F(t);return}if(r=await Ft(e),!b(t)){F(t);return}}await St(e,o,r),F(t)}function ko(e,t){te(()=>{ne()})}var Pt=!1,_e=null,we=null;async function Rt(){Pt||(Pt=!0,Ze(),await ee(),chrome.runtime.onMessage.addListener((e,t,o)=>{if(e.type==="getListingImage"){let r=U();o({imageUrl:r})}return!1}),je(),Xe((e,t)=>{ue(e)?(re(),ko(e,t)):ve(e)?(re(),ke()):re()}),_e&&_e(),we&&we(),_e=kt(()=>{!!document.getElementById("flipchecker-overlay")&&Q()&&ne()}),we=_t(e=>{document.getElementById("flipchecker-overlay")&&Q()&&ne()}),Q()?te(()=>{ne()}):ve(window.location.href)&&ke())}document.readyState==="loading"?document.addEventListener("DOMContentLoaded",Rt):Rt();})();
