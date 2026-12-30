import {describe, expect, it} from 'vitest';
import {securityNotes} from '../src/web/security';
import {DOC_DEFAULT_INPUTS} from './fixtures/assumptions';

describe('securityNotes', () => {
  it('is labelled general guidance, not legal advice', () => {
    expect(securityNotes(DOC_DEFAULT_INPUTS).disclaimer).toMatch(
      /general guidance.*not legal/i,
    );
  });

  it('compares cloud and self-hosted risk side by side', () => {
    const notes = securityNotes(DOC_DEFAULT_INPUTS);
    expect(notes.comparison.length).toBeGreaterThanOrEqual(5);
    for (const row of notes.comparison) {
      expect(row.cloud).not.toBe('');
      expect(row.selfHosted).not.toBe('');
    }
  });

  it('speaks to the hosting that was chosen', () => {
    const cloud = securityNotes({...DOC_DEFAULT_INPUTS, hosting: 'cloud'});
    const self = securityNotes({...DOC_DEFAULT_INPUTS, hosting: 'self-hosted'});
    expect(cloud.headline).toMatch(/leave your network/i);
    expect(self.headline).toMatch(/you run/i);
    expect(cloud.exposure.join(' ')).toMatch(/retention/i);
    expect(self.exposure.join(' ')).toMatch(/patch/i);
  });

  it('adds what the type of work tends to put in prompts', () => {
    const docs = securityNotes({
      ...DOC_DEFAULT_INPUTS,
      workType: 'long-documents',
    });
    const code = securityNotes({...DOC_DEFAULT_INPUTS, workType: 'coding'});
    expect(docs.exposure.join(' ')).toMatch(/contracts/i);
    expect(code.exposure.join(' ')).toMatch(/secrets/i);
  });

  it('lists compliance questions to ask', () => {
    const text = securityNotes(DOC_DEFAULT_INPUTS).compliance.join(' ');
    expect(text).toMatch(/SOC 2/);
    expect(text).toMatch(/HIPAA/);
    expect(text).toMatch(/GDPR/);
  });
});
