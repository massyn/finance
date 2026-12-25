/**
 * Shared utility functions for Finance Tools calculators
 */

const FinanceUtils = {
  /** Whole-dollar AUD, with the sign before the "$". */
  formatCurrency(amount) {
    const num = Math.round(Number(amount));
    if (!Number.isFinite(num) || num === 0) return '$0';
    return (num < 0 ? '-$' : '$') + Math.abs(num).toLocaleString('en-AU');
  },

  /**
   * Thousand-separate a money input as the user types, keeping up to two
   * decimal places, a leading minus (so validation can reject it) and the caret.
   * The input should be type="text" inputmode="decimal"; read it with parseAmount().
   */
  attachThousandsSeparator(input) {
    const significant = /[\d.-]/g;
    const format = () => {
      const caret = input.selectionStart ?? input.value.length;
      const before = (input.value.slice(0, caret).match(significant) || []).length;
      const raw = input.value.replace(/[^\d.-]/g, '');
      const sign = raw.startsWith('-') ? '-' : '';
      const [whole, ...rest] = raw.replace(/-/g, '').split('.');
      const digits = whole.replace(/^0+(?=\d)/, '');
      const grouped = digits ? Number(digits).toLocaleString('en-AU') : '';
      const decimals = rest.length ? '.' + rest.join('').slice(0, 2) : '';
      input.value = sign + grouped + decimals;

      let newCaret = 0;
      for (let seen = 0; newCaret < input.value.length && seen < before; newCaret++) {
        if (/[\d.-]/.test(input.value[newCaret])) seen++;
      }
      if (document.activeElement === input) input.setSelectionRange(newCaret, newCaret);
    };

    input.addEventListener('input', format);
    // Format any default value already in the field
    if (input.value) format();
  },

  /** "1,234.50" -> 1234.5; NaN for blank or anything that is not a number. */
  parseAmount(value) {
    const text = String(value).replace(/,/g, '').trim();
    return text === '' ? NaN : Number(text);
  },

  /** Read a number or money input; blank gives the fallback. */
  read(id, fallback = NaN) {
    const value = this.parseAmount(document.getElementById(id).value);
    return Number.isNaN(value) ? fallback : value;
  },

  setError(input, message) {
    const feedback = document.createElement('div');
    feedback.className = 'invalid-feedback d-block';
    feedback.id = `${input.id}-error`;
    feedback.textContent = message;
    input.classList.add('is-invalid');
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', feedback.id);
    input.insertAdjacentElement('afterend', feedback);
  },

  clearError(input) {
    input.classList.remove('is-invalid');
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    document.getElementById(`${input.id}-error`)?.remove();
  },

  /**
   * Validate number and money fields, showing a message under each bad one and
   * focusing the first.
   * @param {Array<{id: string, label: string, positive?: boolean, optional?: boolean,
   *   max?: number, integer?: boolean}>} rules - zero is allowed unless positive is set
   * @returns {boolean} True when every field is acceptable
   */
  validate(rules) {
    let firstBad = null;
    rules.forEach(({ id, label, positive, optional, max, integer }) => {
      const input = document.getElementById(id);
      this.clearError(input);
      const value = this.parseAmount(input.value);
      let message = '';
      if (input.value.trim() === '' && !input.validity.badInput) {
        if (!optional) message = `Enter ${label}`;
      } else if (!Number.isFinite(value)) {
        message = `Enter a number for ${label}`;
      } else if (positive ? value <= 0 : value < 0) {
        message = `Enter ${label} ${positive ? 'above zero' : 'of zero or more'}`;
      } else if (max !== undefined && value > max) {
        message = `Enter ${label} of ${max.toLocaleString('en-AU')} or less`;
      } else if (integer && !Number.isInteger(value)) {
        message = `Enter a whole number for ${label}`;
      }
      if (message) {
        this.setError(input, message);
        firstBad ??= input;
      }
    });
    firstBad?.focus();
    return firstBad === null;
  },

  /** Collapse the questions, then bring the results into view and focus them. */
  showResults(results, section) {
    const reveal = () => {
      results.setAttribute('tabindex', '-1');
      results.focus({ preventScroll: true });
      results.scrollIntoView({ block: 'start' });
    };
    if (section && section.classList.contains('show')) {
      section.addEventListener('hidden.bs.collapse', reveal, { once: true });
      bootstrap.Collapse.getOrCreateInstance(section, { toggle: false }).hide();
    } else {
      reveal();
    }
  },

  /**
   * Submit handling every calculator shares: show the results on success and
   * clear stale ones on failure.
   * @param {HTMLFormElement} form
   * @param {{calculate: () => boolean, results: HTMLElement, section?: HTMLElement,
   *   clear?: () => void}} options
   */
  bindCalculator(form, { calculate, results, section, clear }) {
    form.noValidate = true;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (calculate()) {
        this.showResults(results, section);
      } else if (clear) {
        clear();
      } else {
        results.innerHTML = '';
      }
    });
  },

  /**
   * Fill fields from a shared link. Values live after the "#" so they are never
   * sent to the server; older "?" links still work.
   * @returns {boolean} True if the link carried any of these fields
   */
  loadFromUrl(fieldIds) {
    const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
    let found = false;
    fieldIds.forEach((id) => {
      const element = document.getElementById(id);
      const value = params.get(id);
      if (!element || value === null) return;
      found = true;
      if (element.options && ![...element.options].some((option) => option.value === value)) return;
      element.value = value;
    });
    return found;
  },

  generateShareUrl(fieldIds) {
    const params = new URLSearchParams();
    fieldIds.forEach((id) => {
      const value = document.getElementById(id)?.value;
      if (value) params.set(id, value);
    });
    return `${window.location.origin}${window.location.pathname}#${params}`;
  },

  setupShareButton(fieldIds, buttonId) {
    const button = document.getElementById(buttonId);
    const original = button.innerHTML;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(this.generateShareUrl(fieldIds));
        button.innerHTML = '<i class="bi bi-check-circle" aria-hidden="true"></i> Copied';
      } catch (error) {
        console.error('Could not copy the link', error);
        button.innerHTML = '<i class="bi bi-x-circle" aria-hidden="true"></i> Copy failed';
      }
      setTimeout(() => { button.innerHTML = original; }, 2000);
    });
  }
};

// Make available globally
window.FinanceUtils = FinanceUtils;
