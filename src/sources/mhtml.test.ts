import { describe, expect, it } from 'vitest';
import { decodeQuotedPrintable, extractHtmlFromMhtml, isMhtml } from './mhtml';

const mhtml = [
  'From: <Saved by Blink>',
  'Snapshot-Content-Location: https://www.ebay.com/sch/i.html?_nkw=rtx+3080&LH_Sold=1',
  'Subject: rtx 3080 for sale | eBay',
  'MIME-Version: 1.0',
  'Content-Type: multipart/related;',
  '\ttype="text/html";',
  '\tboundary="----MultipartBoundary--abc123----"',
  '',
  '',
  '------MultipartBoundary--abc123----',
  'Content-Type: text/html',
  'Content-ID: <frame-1@mhtml.blink>',
  'Content-Transfer-Encoding: quoted-printable',
  'Content-Location: https://www.ebay.com/sch/i.html',
  '',
  '<html><body><li class=3D"s-card" data-listingid=3D"356100000001">Sold  Oct 12, =',
  '2026 =E2=80=94 $412.00</li></body></html>',
  '------MultipartBoundary--abc123----',
  'Content-Type: text/css',
  'Content-Transfer-Encoding: quoted-printable',
  'Content-Location: cid:css-1@mhtml.blink',
  '',
  'body { color: red; }',
  '------MultipartBoundary--abc123------',
  '',
].join('\r\n');

describe('decodeQuotedPrintable', () => {
  it('joins soft line breaks and decodes escaped bytes as UTF-8', () => {
    expect(decodeQuotedPrintable('a=3Db =\r\nc =E2=80=94 d')).toBe('a=b c — d');
  });
});

describe('isMhtml', () => {
  it('recognises a Chrome single-file save', () => {
    expect(isMhtml(mhtml)).toBe(true);
  });
  it('does not mistake plain HTML for one', () => {
    expect(isMhtml('<!DOCTYPE html><html><body>Content-Type: multipart/related</body></html>')).toBe(false);
  });
});

describe('extractHtmlFromMhtml', () => {
  it('returns the decoded HTML part and ignores the stylesheet', () => {
    expect(extractHtmlFromMhtml(mhtml)).toBe(
      '<html><body><li class="s-card" data-listingid="356100000001">Sold  Oct 12, 2026 — $412.00</li></body></html>',
    );
  });

  it('handles a base64-encoded HTML part', () => {
    const html = '<html><body>£249.99</body></html>';
    const encoded = Buffer.from(html, 'utf8').toString('base64');
    const file = [
      'MIME-Version: 1.0',
      'Content-Type: multipart/related; boundary="B"',
      '',
      '--B',
      'Content-Type: text/html; charset=utf-8',
      'Content-Transfer-Encoding: base64',
      '',
      encoded.slice(0, 20),
      encoded.slice(20),
      '--B--',
    ].join('\n');
    expect(extractHtmlFromMhtml(file)).toBe(html);
  });

  it('explains when there is no HTML part', () => {
    const file = 'MIME-Version: 1.0\nContent-Type: multipart/related; boundary="B"\n\n--B\nContent-Type: text/css\n\nbody{}\n--B--\n';
    expect(() => extractHtmlFromMhtml(file)).toThrow(/no web page inside/i);
  });
});
