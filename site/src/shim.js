/*
 * Lets the extension's own fill engine run in this page. In the extension, the background worker
 * hands it your profile. Here it gets what was typed into the box beside the form.
 */
window.lazy = { profile: {} };
Object.defineProperty(window, 'chrome', {
  configurable: true,
  value: { runtime: { sendMessage: async (m) => (m.type === 'page:data' && !m.resume ? { profile: window.lazy.profile, settings: { showPanel: false } } : null) } },
});
// The visitor is typing next door, so filling must not take the cursor or scroll their page
HTMLElement.prototype.focus = () => {};
Element.prototype.scrollIntoView = () => {};
