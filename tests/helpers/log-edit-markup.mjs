// Content tests compare speaker and paragraph markup independently of inline editing.
export function withoutLogEditControls(html) {
  return html
    .replaceAll('<p class="log-editable-paragraph">', '<p>')
    .replace(/<span class="log-edit-tail">([\s\S]*?)<button type="button" class="log-edit-trigger"[^>]*>[\s\S]*?<\/button><\/span>/g, '$1');
}
