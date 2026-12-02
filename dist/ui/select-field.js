import {escapeHTML as h, icon} from './shared.js';

// wa-select and wa-option are the controls used by Scene's SelectField.
export const EMPTY_CHOICE = '@empty';

export function selectOptions(options, value) {
  return options.map(option => {
    if (option.options) {
      return '<div role="group" aria-label="'+h(option.label)+'"><span class="select-group-label" aria-hidden="true">'+
        h(option.label)+'</span>'+selectOptions(option.options,value)+'</div>';
    }
    const id = option.value || EMPTY_CHOICE;
    return '<wa-option value="'+h(id)+'"'+(option.value===value ? ' selected' : '')+
      (option.disabled ? ' disabled' : '')+'>'+h(option.label)+'</wa-option>';
  }).join('');
}

export function selectField({name, label, options, value='', disabled=false, compact=false, placeholder='선택해 줘'}) {
  const selected = options.length ? ' value="'+h(value || EMPTY_CHOICE)+'"' : '';
  return '<wa-select class="scene-wa-select'+(compact ? ' model-quick-select' : '')+'" name="'+h(name)+
    '" label="'+h(label)+'" aria-label="'+h(label)+'" placeholder="'+h(placeholder)+'"'+selected+
    (compact ? ' placement="top"' : '')+(disabled ? ' disabled' : '')+'>'+
    selectOptions(options,value)+'<span class="scene-wa-expand" slot="expand-icon">'+icon('chevron-down')+'</span></wa-select>';
}

export function setSelectOptions(field, options, value='') {
  // Change the available option nodes and their default selection together for Lit's slot update.
  const expand = field.querySelector('[slot="expand-icon"]');
  const template = field.ownerDocument.createElement('template');
  template.innerHTML = selectOptions(options,value);
  field.replaceChildren(template.content,expand);
  field.value = value || EMPTY_CHOICE;
}

export function selectValue(field) {
  return field.value===EMPTY_CHOICE ? '' : field.value || '';
}

export function focusControl(element, options) {
  if (!element || typeof element.focus !== 'function') return;
  // Lit/Web Awesome controls (such as wa-select) delegate focus() to an internal
  // shadow DOM input that remains null until the first async render finishes.
  if ('updateComplete' in element && !element.hasUpdated && typeof element.updateComplete?.then === 'function') {
    element.updateComplete.then(() => {
      if (!element.isConnected || !element.hasUpdated) return;
      if ('displayInput' in element && !element.displayInput) return;
      element.focus(options);
    });
    return;
  }
  if ('displayInput' in element && !element.displayInput) return;
  element.focus(options);
}
