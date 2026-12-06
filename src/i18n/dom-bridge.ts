import { useEffect } from 'react';
import type { Locale } from './locale';
import { translateUiPhrase } from './phrase-map';

/**
 * Selectors whose content MUST remain in authentic Arabic script even in English UI mode
 * (Quranic verses, Mushaf pages, Hadith matn, Adhkar recitations, Arabic calligraphy).
 */
const SACRED_SKIP_SELECTOR = [
  '[data-no-translate]',
  '[data-quran-text]',
  '[lang="ar"]',
  '.mushaf-page',
  '.mushaf-text',
  '.mushaf-ayah',
  '.quran-text',
  '.quran-ayah',
  '.ayah-text',
  '.ayah-arabic',
  '.hero-ayah-text',
  '.hero-ayah-arabic',
  '.hadith-arabic',
  '.hadith-matn',
  '.zikr-text',
  '.dhikr-text',
  '.azkar-text',
  '.typo-adhkar',
  '.hifz-ayah-text',
  '.surah-name-ar',
  'script',
  'style',
  'code',
  'pre',
  'textarea',
].join(',');

const TRANSLATABLE_ATTRS = ['aria-label', 'title', 'placeholder'] as const;

const originalTextNodes = new WeakMap<Text, string>();
const lastTranslatedTextNodes = new WeakMap<Text, string>();
const trackedTextNodes = new Set<Text>();
const originalAttrs = new WeakMap<Element, Partial<Record<(typeof TRANSLATABLE_ATTRS)[number], string>>>();
const lastTranslatedAttrs = new WeakMap<Element, Partial<Record<(typeof TRANSLATABLE_ATTRS)[number], string>>>();
const trackedElements = new Set<Element>();

function isSacredContext(node: Node | null): boolean {
  let el: Element | null =
    node instanceof Element ? node : node?.parentElement ?? null;
  if (!el) return false;
  return Boolean(el.closest(SACRED_SKIP_SELECTOR));
}

function applyTextNodeTranslation(node: Text): void {
  if (isSacredContext(node)) return;
  const current = node.nodeValue ?? '';
  if (!current.trim()) return;

  // If React updated this text node to a brand-new value, refresh the stored Arabic base.
  const prevOut = lastTranslatedTextNodes.get(node);
  if (prevOut !== undefined && current !== prevOut) {
    originalTextNodes.set(node, current);
    lastTranslatedTextNodes.delete(node);
  }

  const base = originalTextNodes.get(node) ?? current;
  const translated = translateUiPhrase(base);
  if (translated && translated !== current) {
    if (!originalTextNodes.has(node)) {
      originalTextNodes.set(node, current);
      trackedTextNodes.add(node);
    }
    lastTranslatedTextNodes.set(node, translated);
    node.nodeValue = translated;
  }
}

function applyElementAttrTranslations(el: Element): void {
  if (isSacredContext(el)) return;
  for (const attr of TRANSLATABLE_ATTRS) {
    const val = el.getAttribute(attr);
    if (!val) continue;
    const prevOutMap = lastTranslatedAttrs.get(el);
    let saved = originalAttrs.get(el);
    if (prevOutMap && prevOutMap[attr] !== undefined && val !== prevOutMap[attr]) {
      const refreshed = saved ?? {};
      refreshed[attr] = val;
      originalAttrs.set(el, refreshed);
      saved = refreshed;
      delete prevOutMap[attr];
    }
    const base = saved?.[attr] ?? val;
    const translated = translateUiPhrase(base);
    if (translated && translated !== val) {
      const nextSaved = saved ?? {};
      if (!(attr in nextSaved)) {
        nextSaved[attr] = val;
        originalAttrs.set(el, nextSaved);
        trackedElements.add(el);
      }
      const nextOut = prevOutMap ?? {};
      nextOut[attr] = translated;
      lastTranslatedAttrs.set(el, nextOut);
      el.setAttribute(attr, translated);
    }
  }
}

function translateSubtree(root: Node): void {
  if (root instanceof Text) {
    applyTextNodeTranslation(root);
    return;
  }
  if (!(root instanceof Element) && !(root instanceof Document)) return;

  const rootEl = root instanceof Document ? root.body : root;
  if (!rootEl || isSacredContext(rootEl)) return;

  applyElementAttrTranslations(rootEl);

  const walker = document.createTreeWalker(
    rootEl,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
  );

  let current: Node | null = walker.nextNode();
  while (current) {
    if (current instanceof Text) {
      applyTextNodeTranslation(current);
    } else if (current instanceof Element) {
      applyElementAttrTranslations(current);
    }
    current = walker.nextNode();
  }
}

export function restoreOriginalArabicDom(): void {
  for (const textNode of trackedTextNodes) {
    const orig = originalTextNodes.get(textNode);
    if (orig !== undefined && textNode.isConnected) {
      textNode.nodeValue = orig;
    }
    originalTextNodes.delete(textNode);
  }
  trackedTextNodes.clear();

  for (const el of trackedElements) {
    const saved = originalAttrs.get(el);
    if (saved && el.isConnected) {
      for (const attr of TRANSLATABLE_ATTRS) {
        if (saved[attr] !== undefined) {
          el.setAttribute(attr, saved[attr]!);
        }
      }
    }
    originalAttrs.delete(el);
  }
  trackedElements.clear();
}

/**
 * Mounts a lightweight MutationObserver when locale === 'en' to translate secondary UI chrome
 * across lazy views while preserving sacred Arabic script and restoring exact Arabic on switch.
 */
export function useLocaleDomBridge(locale: Locale): void {
  useEffect(() => {
    if (typeof document === 'undefined' || !document.body) return;

    if (locale === 'ar') {
      restoreOriginalArabicDom();
      return;
    }

    let rafId: number | null = null;
    const pendingNodes = new Set<Node>();

    const flush = () => {
      rafId = null;
      for (const node of pendingNodes) {
        if (node.isConnected) translateSubtree(node);
      }
      pendingNodes.clear();
    };

    const schedule = (node: Node) => {
      pendingNodes.add(node);
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    // Initial pass on current DOM
    translateSubtree(document.body);

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'childList') {
          m.addedNodes.forEach((n) => schedule(n));
        } else if (m.type === 'characterData' && m.target) {
          schedule(m.target);
        } else if (m.type === 'attributes' && m.target) {
          schedule(m.target);
        }
      }
    });

    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATABLE_ATTRS],
    });

    return () => {
      observer.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [locale]);
}
