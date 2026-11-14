/**
 * Unwraps a page saved as a single file (Chrome's "Webpage, Single File", .mhtml),
 * which is the HTML packed in a MIME message, usually quoted-printable encoded.
 */

const utf8 = new TextDecoder('utf-8');

/** Decodes quoted-printable text (RFC 2045) whose bytes are UTF-8. */
export function decodeQuotedPrintable(text: string): string {
  const joined = text.replace(/=\r?\n/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < joined.length; i++) {
    const ch = joined[i]!;
    const hex = joined.slice(i + 1, i + 3);
    if (ch === '=' && /^[0-9A-Fa-f]{2}$/.test(hex)) {
      bytes.push(Number.parseInt(hex, 16));
      i += 2;
    } else {
      const code = ch.charCodeAt(0);
      if (code < 0x80) bytes.push(code);
      else bytes.push(...new TextEncoder().encode(ch));
    }
  }
  return utf8.decode(new Uint8Array(bytes));
}

function decodeBase64(text: string): string {
  const binary = atob(text.replace(/\s+/g, ''));
  return utf8.decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

/** True when the text is a MIME multipart message rather than an HTML document. */
export function isMhtml(text: string): boolean {
  const head = text.slice(0, 4000);
  const headers = head.split(/\r?\n\r?\n/, 1)[0] ?? '';
  return /^MIME-Version:/im.test(headers) && /Content-Type:\s*multipart\/related/i.test(headers);
}

/** Header lines of a MIME part, unfolded, keyed by lowercase name. */
function readHeaders(block: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const line of block.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon > 0) headers[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
  }
  return headers;
}

/** Returns the first text/html part of an MHTML file, decoded. */
export function extractHtmlFromMhtml(text: string): string {
  const split = text.search(/\r?\n\r?\n/);
  const top = readHeaders(split === -1 ? text : text.slice(0, split));
  const boundary = top['content-type']?.match(/boundary="?([^";]+)"?/i)?.[1];
  if (!boundary) throw new Error('This single-file save has no parts I can read.');

  const parts = text.split(`--${boundary}`).slice(1);
  for (const part of parts) {
    if (part.startsWith('--')) break;
    const body = part.replace(/^\r?\n/, '');
    const gap = body.search(/\r?\n\r?\n/);
    if (gap === -1) continue;
    const headers = readHeaders(body.slice(0, gap));
    if (!/^text\/html/i.test(headers['content-type'] ?? '')) continue;

    const content = body.slice(gap).replace(/^\r?\n\r?\n/, '').replace(/\r?\n$/, '');
    const encoding = (headers['content-transfer-encoding'] ?? '').toLowerCase();
    if (encoding === 'quoted-printable') return decodeQuotedPrintable(content);
    if (encoding === 'base64') return decodeBase64(content);
    return content;
  }
  throw new Error('There is no web page inside this single-file save.');
}
