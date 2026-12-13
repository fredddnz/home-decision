// The hosted studio uses English while retaining the launcher's appearance.
(() => {
  const existing = window.DOT_PRESET;
  const fields = existing && typeof existing === 'object' && !Array.isArray(existing)
    ? Object.getOwnPropertyDescriptors(existing) : {};
  // Discard the incoming language without invoking a possible accessor.
  delete fields.lang;
  window.DOT_PRESET = {...Object.defineProperties({}, fields), lang: 'en'};
})();
