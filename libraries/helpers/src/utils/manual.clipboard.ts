import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';
import DOMPurify from 'isomorphic-dompurify';

export function manualClipboard(
  content: string,
  editor?: 'none' | 'normal' | 'html' | 'markdown'
): { text: string; html?: string } {
  const text = stripHtmlValidation(
    editor === 'markdown' ? 'markdown' : 'normal',
    content
  ).trimEnd();
  if (editor !== 'html') return { text };

  return {
    text,
    html: DOMPurify.sanitize(content, {
      ALLOWED_TAGS: [
        'p',
        'br',
        'strong',
        'u',
        'a',
        'ul',
        'li',
        'h1',
        'h2',
        'h3',
      ],
      ALLOWED_ATTR: ['href'],
      ALLOW_DATA_ATTR: false,
    }),
  };
}
