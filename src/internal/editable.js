// Whether `el` is something people write in. Its own file, so that a toast does not load the key bindings.
const TEXTUAL = 'textarea,select,[role=textbox],[role=searchbox],[role=combobox]';

export const editable = el => !!el && (el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName) || !!el.matches?.(TEXTUAL)
  || (el.tagName === 'INPUT' && !/^(button|submit|reset|checkbox|radio|range|color|file|image)$/i.test(el.type)));
