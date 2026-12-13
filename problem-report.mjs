/** A local template: never serialize a project, URL, storage or error message. */
export function createProblemReport({ versions = {}, mode = 'local', now = new Date().toISOString() } = {}) {
  const version = (value, pattern) => typeof value === 'string' && pattern.test(value) ? value : 'unknown';
  const generated = typeof now === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(now)
    && Number.isFinite(Date.parse(now)) ? now : 'unknown';
  return [
    'Home Decision problem report', 'Submission status: not sent',
    `Application: ${version(versions?.application, /^\d+\.\d+\.\d+$/)}`,
    `Rules: ${version(versions?.rules, /^home-decision-evidence-\d+\.\d+$/)}`,
    `Analysis cache: ${version(versions?.analysis, /^source-bound-agents-\d+\.\d+$/)}`,
    `Mode: ${['local', 'online'].includes(mode) ? mode : 'unknown'}`,
    `Generated: ${generated}`, '', 'Task:', '', 'Steps:', '', 'Expected:', '', 'Actual:', '',
    'Review anything you enter. Omit addresses, financial figures, names, documents and session details.',
    'Copying or downloading creates a local draft only. It does not send a report.', '',
  ].join('\n');
}
