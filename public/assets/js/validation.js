// Walidacja formularza kontaktowego. Czysta funkcja – działa w przeglądarce
// i w testach (Node.js).
(function (root) {
  'use strict';

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var SITE_RE = /^(https?:\/\/)?[a-z0-9ąćęłńóśźż-]+(\.[a-z0-9ąćęłńóśźż-]+)+(\/\S*)?$/i;
  var PLANS = ['Start', 'Pro', 'Indywidualny'];

  /**
   * @param {{name?:string,email?:string,company?:string,message?:string,consent?:boolean,website?:string,elapsedMs?:number}} data
   * @param {string} [lang] 'en' = komunikaty po angielsku, domyślnie polskie
   * @returns {{valid: boolean, errors: Object<string,string>, spam: boolean}}
   */
  function validateContact(data, lang) {
    var d = data || {};
    // Komunikaty po polsku; dla strony angielskiej (lang === 'en') po angielsku.
    function t(pl, en) { return lang === 'en' ? en : pl; }
    var errors = {};
    var name = String(d.name || '').trim();
    var email = String(d.email || '').trim();
    var company = String(d.company || '').trim();
    var message = String(d.message || '').trim();

    if (!name) errors.name = t('Podaj swoje imię.', 'Please enter your name.');
    else if (name.length < 2) errors.name = t('Imię jest za krótkie.', 'That name is too short.');
    else if (name.length > 100) errors.name = t('Maksymalnie 100 znaków.', '100 characters at most.');

    if (!email) errors.email = t('Podaj adres e-mail.', 'Please enter your e-mail address.');
    else if (!EMAIL_RE.test(email) || email.length > 150) errors.email = t('Sprawdź adres e-mail – np. jan@firma.pl.', 'Please check the e-mail address, e.g. jane@company.com.');

    if (company.length > 120) errors.company = t('Maksymalnie 120 znaków.', '120 characters at most.');

    var site = String(d.site || '').trim();
    if (site && (!SITE_RE.test(site) || site.length > 200)) errors.site = t('Sprawdź adres strony – np. twojafirma.pl.', 'Please check the website address, e.g. yourcompany.com.');

    if (!message) errors.message = t('Napisz, w czym możemy pomóc.', 'Tell us what you need help with.');
    else if (message.length < 10) errors.message = t('Napisz proszę trochę więcej (min. 10 znaków).', 'Please write a little more (at least 10 characters).');
    else if (message.length > 2000) errors.message = t('Maksymalnie 2000 znaków.', '2000 characters at most.');

    if (!d.consent) errors.consent = t('Zaznacz zgodę, abyśmy mogli odpowiedzieć.', 'Please tick the box so we can reply.');

    return {
      valid: Object.keys(errors).length === 0,
      errors: errors,
      // Honeypot: real people don't see this field; bots often fill it in.
      // Also: nobody fills in this form in under 3 seconds – bots do.
      spam: String(d.website || '').trim() !== '' ||
        (typeof d.elapsedMs === 'number' && d.elapsedMs < 3000),
    };
  }

  /**
   * Order ("Zamów wdrożenie") form. Needs enough information to build a demo.
   */
  function validateOrder(data) {
    var d = data || {};
    var base = validateContact({
      name: d.name, email: d.email, company: d.company, site: d.site,
      message: 'x'.repeat(10), consent: d.consent, website: d.website, elapsedMs: d.elapsedMs,
    });
    var errors = base.errors;
    if (!String(d.company || '').trim()) errors.company = 'Podaj nazwę firmy.';
    if (PLANS.indexOf(String(d.plan || '')) === -1) errors.plan = 'Wybierz pakiet.';
    var services = String(d.services || '').trim();
    if (!services) errors.services = 'Wklej cennik usług albo podaj link do niego.';
    else if (services.length < 10) errors.services = 'Napisz proszę trochę więcej (min. 10 znaków).';
    ['services', 'hours', 'faq', 'booking', 'notes'].forEach(function (f) {
      if (String(d[f] || '').length > 5000) errors[f] = 'Maksymalnie 5000 znaków.';
    });
    return { valid: Object.keys(errors).length === 0, errors: errors, spam: base.spam };
  }

  root.AivellyValidation = { validateContact: validateContact, validateOrder: validateOrder };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.AivellyValidation;
})(typeof window !== 'undefined' ? window : globalThis);
