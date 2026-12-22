import {describe, expect, it, vi} from 'vitest';
import {createOnceReporter} from './storage-error-report';

// The storage-full toast re-fired on every state change because the write effect ran
// on each render while localStorage kept rejecting the value.
describe('storage error reporting', () => {
  it('reports the failure once and then stays quiet', () => {
    const report = vi.fn();
    const notify = createOnceReporter(report);
    notify('storage full');
    notify('storage full');
    notify('storage full');
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith('storage full');
  });

  it('reports nothing until the first failure', () => {
    const report = vi.fn();
    createOnceReporter(report);
    expect(report).not.toHaveBeenCalled();
  });

  it('gives every store instance its own once-only state', () => {
    const first = vi.fn();
    const second = vi.fn();
    createOnceReporter(first)('a');
    createOnceReporter(second)('a');
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });
});
