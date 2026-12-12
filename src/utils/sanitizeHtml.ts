const ALLOWED_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'CODE', 'PRE', 'A', 'BR']);

/**
 * Telegram HTML is a small subset. The template editor preview must never
 * execute arbitrary HTML, especially inside the Android WebView where
 * window.AndroidBridge is available.
 */
export function sanitizeTelegramHtml(input: string): string {
  if (!input) return '';
  if (typeof document === 'undefined') {
    return input.replace(/<[^>]*>/g, '');
  }

  const template = document.createElement('template');
  template.innerHTML = input;

  const clean = (node: Node): void => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.TEXT_NODE) continue;
      if (child.nodeType !== Node.ELEMENT_NODE) {
        child.remove();
        continue;
      }

      const element = child as HTMLElement;
      if (!ALLOWED_TAGS.has(element.tagName)) {
        const text = document.createTextNode(element.textContent || '');
        element.replaceWith(text);
        continue;
      }

      for (const attribute of Array.from(element.attributes)) {
        const name = attribute.name.toLowerCase();
        if (element.tagName === 'A' && name === 'href') {
          const href = attribute.value.trim();
          if (!/^(https?:\/\/|tg:\/\/|mailto:)/i.test(href)) {
            element.removeAttribute(attribute.name);
          } else {
            element.setAttribute('rel', 'noreferrer noopener');
            element.setAttribute('target', '_blank');
          }
        } else {
          element.removeAttribute(attribute.name);
        }
      }

      clean(element);
    }
  };

  clean(template.content);
  return template.innerHTML;
}
