import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {describe,expect,it} from 'vitest';

const html=readFileSync('index.html','utf8').replace(/\r\n?/g,'\n');
const netlify=readFileSync('netlify.toml','utf8');

function parse(policy:string){
  const map=new Map<string,string[]>();
  for(const part of policy.split(';')){
    const tokens=part.trim().split(/\s+/).filter(Boolean);
    if(tokens.length===0)continue;
    map.set(tokens[0],tokens.slice(1));
  }
  return map;
}

const metaContent=/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1];
const headerContent=/Content-Security-Policy = "([^"]+)"/.exec(netlify)?.[1];

const meta=parse(metaContent??'');
const header=parse(headerContent??'');

// سكربتات index.html الداخلية (بلا src، وليست كتلة JSON-LD غير منفَّذة)
const inlineScripts=[...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)]
  .filter(([,attrs])=>!attrs.includes('application/ld+json'))
  .map(([,attrs,body])=>({attrs:attrs.trim(),hash:`sha256-${createHash('sha256').update(body,'utf8').digest('base64')}`}));

describe('PR-04 · سياسة CSP فعّالة ومطابقة بين index.html وnetlify',()=>{
  it('السياسة موجودة في المكانين',()=>{
    expect(metaContent, 'CSP meta مفقودة من index.html').toBeTruthy();
    expect(headerContent, 'CSP header مفقود من netlify.toml').toBeTruthy();
  });

  it('script-src لا يسمح بـunsafe-inline ولا unsafe-eval',()=>{
    const scriptSrc=meta.get('script-src')??[];
    expect(scriptSrc[0]).toBe("'self'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
  });

  it('كل سكربت داخلي له بصمة sha256 في السياستين',()=>{
    expect(inlineScripts.length).toBeGreaterThan(0);
    for(const script of inlineScripts){
      expect(meta.get('script-src'),`بصمة مفقودة في meta: ${script.hash}`).toContain(`'${script.hash}'`);
      expect(header.get('script-src'),`بصمة مفقودة في netlify: ${script.hash}`).toContain(`'${script.hash}'`);
    }
  });

  it('بقية التوجيهات متطابقة بين النسختين (لا انحراف)',()=>{
    const skip=new Set(['frame-ancestors','upgrade-insecure-requests']);
    const keys=new Set([...meta.keys(),...header.keys()]);
    for(const key of keys){
      if(skip.has(key))continue;
      expect(meta.get(key),`توجيه ${key} مفقود من meta`).toBeDefined();
      expect(header.get(key),`توجيه ${key} مفقود من netlify`).toBeDefined();
      expect([...(meta.get(key)??[])].sort(),`توجيه ${key} مختلف بين النسختين`).toEqual([...(header.get(key)??[])].sort());
    }
  });

  it('السياسة تُعلن قبل أول سكربت حتى تُطبَّق عليه',()=>{
    const metaAt=html.indexOf('http-equiv="Content-Security-Policy"');
    const firstScript=html.indexOf('<script');
    expect(metaAt).toBeGreaterThan(-1);
    expect(metaAt).toBeLessThan(firstScript);
  });

  it('لا توجيه يحجب الوسائط أو الاتصال الذي يستخدمه التطبيق',()=>{
    expect(meta.get('media-src')).toEqual(expect.arrayContaining(["'self'",'https:','blob:']));
    expect(meta.get('connect-src')).toEqual(expect.arrayContaining(["'self'",'https:']));
    expect(meta.get('img-src')).toEqual(expect.arrayContaining(["'self'",'https:','data:']));
    expect(meta.get('frame-src')).toEqual(["'self'",'https://aloula.sba.sa']);
    expect(meta.get('object-src')).toEqual(["'none'"]);
    expect(meta.get('base-uri')).toEqual(["'self'"]);
  });
});
