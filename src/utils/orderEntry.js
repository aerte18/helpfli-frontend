function validEntryId(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9:-]{1,128}$/.test(value) ? value : null;
}

/** An explicit new Discovery hand-off must not inherit another draft's provider,
 * service, payment choice or budget. A reload of the SAME hand-off resumes the
 * user's edited draft rather than replacing it with the original search text.
 */
export function resolveOrderEntry(navigationState = {}, storedDraft = null) {
  const state = navigationState || {};
  const entryId = validEntryId(state.discoveryEntryId);
  const resumeOwnEntry = Boolean(entryId && storedDraft?.discoveryEntryId === entryId);
  const freshEntry = Boolean(entryId && !resumeOwnEntry);
  return {
    savedDraft: freshEntry ? null : storedDraft,
    preFilled: resumeOwnEntry ? {} : state.preFilled || state.prefill || {},
    initialIsDirect: !resumeOwnEntry && state.direct === true,
    discoveryEntryId: entryId || validEntryId(storedDraft?.discoveryEntryId),
  };
}
