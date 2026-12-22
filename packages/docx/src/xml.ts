// Small helpers for reading a .docx file's XML parts.
import { DOMParser, type Element } from '@xmldom/xmldom';
import { strFromU8 } from 'fflate';

export const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export const ELEMENT_NODE = 1;

export function parseXml(bytes: Uint8Array | undefined) {
  if (!bytes) return undefined;
  try {
    return new DOMParser().parseFromString(strFromU8(bytes), 'application/xml');
  } catch {
    return undefined;
  }
}
export type XmlDocument = NonNullable<ReturnType<typeof parseXml>>;

/** An element's own children, in order. */
export function childrenOf(parent: Element): Element[] {
  const out: Element[] = [];
  for (let c = parent.firstChild; c; c = c.nextSibling) if (c.nodeType === ELEMENT_NODE) out.push(c as Element);
  return out;
}

export function childNS(parent: Element | undefined, ns: string, localName: string): Element | undefined {
  for (let c = parent?.firstChild; c; c = c.nextSibling) {
    if (c.nodeType === ELEMENT_NODE && (c as Element).namespaceURI === ns && (c as Element).localName === localName) return c as Element;
  }
  return undefined;
}

/** A child's `w:val`, or undefined without the child or the value. */
export const valOf = (parent: Element | undefined, localName: string): string | undefined =>
  childNS(parent, W, localName)?.getAttributeNS(W, 'val') || undefined;

const OFF = new Set(['0', 'false', 'off', 'none']);
/** An on/off property: `<w:b/>` is on, `<w:b w:val="0"/>` off, undefined when it isn't there. */
export function onOff(parent: Element | undefined, localName: string): boolean | undefined {
  const el = childNS(parent, W, localName);
  return el && !OFF.has((el.getAttributeNS(W, 'val') || 'on').toLowerCase());
}
