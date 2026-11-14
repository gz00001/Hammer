import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { run } from './summarize';

const fixture = (name: string): string => fileURLToPath(new URL(`../tests/fixtures/${name}`, import.meta.url));

describe('summarize CLI', () => {
  it('prints the summary JSON for a saved page', () => {
    const { exitCode, stdout } = run([fixture('sold-s-card.html')], '2026-11-14T12:00:00.000Z');
    const summary = JSON.parse(stdout);
    expect(exitCode).toBe(0);
    expect(summary.query).toBe('rtx 3080');
    // Four listings parse; the $150 parts-only one is flagged as an outlier.
    expect(summary.sampleSize).toBe(3);
    expect(summary.outliersExcluded).toBe(1);
    expect(summary.median).toBe(412);
    expect(summary.thin).toBe(true);
  });

  it('pools several files and counts an item only once', () => {
    const page = fixture('sold-s-card.html');
    const { stdout } = run([page, page], '2026-11-14T12:00:00.000Z');
    expect(JSON.parse(stdout).sampleSize).toBe(3);
  });

  it('honours --min-sample', () => {
    const { stdout } = run([fixture('sold-s-card.html'), '--min-sample', '3'], '2026-11-14T12:00:00.000Z');
    expect(JSON.parse(stdout).thin).toBe(false);
  });

  it('fails with a readable message and a non-zero exit code on a bad file', () => {
    const { exitCode, stderr } = run([fixture('README.md')], '2026-11-14T12:00:00.000Z');
    expect(exitCode).toBe(1);
    expect(stderr).toMatch(/README\.md/);
  });

  it('prints usage when given no file', () => {
    const { exitCode, stderr } = run([], '2026-11-14T12:00:00.000Z');
    expect(exitCode).toBe(2);
    expect(stderr).toMatch(/Usage/);
  });
});
