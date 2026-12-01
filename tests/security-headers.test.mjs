import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const cloudflareHeaders=await readFile(new URL('../public/_headers',import.meta.url),'utf8');
const indexHtml=await readFile(new URL('../index.html',import.meta.url),'utf8');
const netlifyConfig=await readFile(new URL('../netlify.toml',import.meta.url),'utf8');
const headers={
  'Permissions-Policy':'camera=(), microphone=(), geolocation=(self)',
  'Referrer-Policy':'strict-origin-when-cross-origin',
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
};

test('Netlify and Cloudflare static responses set baseline browser security headers',()=>{
  for(const [name,value] of Object.entries(headers)){
    assert.match(cloudflareHeaders,new RegExp(`^  ${name}: ${value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}$`,'m'));
    assert.match(netlifyConfig,new RegExp(`^    ${name} = "${value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}"$`,'m'));
  }
});

test('CSP is one full policy in index.html, netlify.toml and public/_headers',()=>{
  const cloudflare=/^  Content-Security-Policy: (.+)$/m.exec(cloudflareHeaders)?.[1];
  const netlify=/^    Content-Security-Policy = "(.+)"$/m.exec(netlifyConfig)?.[1];
  const meta=/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(indexHtml)?.[1];
  assert.ok(cloudflare&&netlify&&meta,'CSP مفقودة من أحد الملفات الثلاثة');
  // <meta> لا يستطيع تمرير frame-ancestors ولا upgrade-insecure-requests، فهما في الهيدرين فقط.
  const core=policy=>policy
    .replace(/;?\s*frame-ancestors 'none'/,'')
    .replace(/;?\s*upgrade-insecure-requests/,'')
    .replace(/;\s*$/,'')
    .trim();
  assert.equal(core(meta),core(netlify));
  assert.equal(core(meta),core(cloudflare));
  const scriptSrc=/script-src([^;]+)/.exec(meta)?.[1]??'';
  assert.match(scriptSrc,/'self'/);
  assert.doesNotMatch(scriptSrc,/'unsafe-inline'/);
  assert.doesNotMatch(scriptSrc,/'unsafe-eval'/);
  assert.match(netlify,/frame-ancestors 'none'/);
  assert.match(cloudflare,/frame-ancestors 'none'/);
});
