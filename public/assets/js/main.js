// AIVELLY – nawigacja, drobne animacje i formularz kontaktowy.
(function () {
  'use strict';

  var config = window.AIVELLY_CONFIG || {};
  // Strona angielska (/en/) ma <html lang="en">: komunikaty formularza są wtedy po angielsku.
  var lang = document.documentElement.lang === 'en' ? 'en' : 'pl';
  function t(pl, en) { return lang === 'en' ? en : pl; }
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Header & mobile menu ----------
  var header = document.querySelector('[data-header]');
  var nav = document.querySelector('[data-nav]');
  var toggle = document.querySelector('[data-nav-toggle]');

  function onScroll() {
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 8);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  function setMenu(open) {
    if (!nav || !toggle) return;
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  }
  if (toggle) {
    toggle.addEventListener('click', function () {
      setMenu(toggle.getAttribute('aria-expanded') !== 'true');
    });
  }
  if (nav) {
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMenu(false);
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && toggle && toggle.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      toggle.focus();
    }
  });

  // ---------- One quiet reveal for section headings ----------
  if (!reduceMotion && 'IntersectionObserver' in window) {
    var targets = document.querySelectorAll('.section-head, .about h2, .demo-copy h2, .contact-copy h2');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -10% 0px' });
    targets.forEach(function (t) {
      t.classList.add('reveal');
      io.observe(t);
    });
  }

  // "Wybieram Start/Pro" buttons pre-fill the contact message with the chosen plan.
  document.querySelectorAll('[data-plan]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var msg = document.getElementById('message');
      if (msg && !msg.value.trim()) {
        msg.value = btn.getAttribute('data-plan') === 'Indywidualny'
          ? 'Dzień dobry, proszę o wycenę indywidualnego rozwiązania dla mojej firmy.'
          : 'Dzień dobry, interesuje mnie pakiet ' + btn.getAttribute('data-plan') + '.';
      }
    });
  });

  var year = document.querySelector('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());

  // ---------- Contact form ----------
  var form = document.querySelector('[data-contact-form]');
  if (!form || !window.AivellyValidation) return;

  var statusEl = form.querySelector('[data-form-status]');
  var noteEl = form.querySelector('[data-form-note]');
  if (noteEl) {
    noteEl.textContent = config.formEndpoint
      ? ''
      : config.contactEmail
        ? t('Po kliknięciu otworzy się Twój program pocztowy z gotową wiadomością do ',
            'Clicking the button opens your e-mail app with a ready message to ') + config.contactEmail + '.'
        : '';
  }
  var submitBtn = form.querySelector('[data-submit]');
  var FIELDS = ['name', 'email', 'company', 'site', 'message', 'consent'];
  var loadedAt = Date.now();

  function readForm() {
    return {
      name: form.elements.name.value,
      email: form.elements.email.value,
      company: form.elements.company.value,
      site: form.elements.site.value,
      message: form.elements.message.value,
      consent: form.elements.consent.checked,
      website: form.elements.website.value,
      elapsedMs: Date.now() - loadedAt,
    };
  }

  function showErrors(errors) {
    FIELDS.forEach(function (name) {
      var input = form.elements[name];
      var errEl = form.querySelector('[data-error-for="' + name + '"]');
      var msg = errors[name] || '';
      if (errEl) errEl.textContent = msg;
      if (msg) {
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', name + '-error');
      } else {
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
      }
    });
  }

  function setStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.className = 'form-status' + (kind ? ' is-' + kind : '');
  }

  // Re-check a field as soon as the visitor fixes it.
  form.addEventListener('input', function (e) {
    var name = e.target.name;
    if (!name || !e.target.hasAttribute('aria-invalid')) return;
    var errors = window.AivellyValidation.validateContact(readForm(), lang).errors;
    var only = {};
    FIELDS.forEach(function (f) {
      if (f !== name && form.elements[f].hasAttribute('aria-invalid')) only[f] = errors[f];
    });
    only[name] = errors[name];
    showErrors(only);
  });

  function mailtoLink(data) {
    var subject = t('Zapytanie ze strony AIVELLY', 'Enquiry from the AIVELLY website') + (data.company ? ' – ' + data.company : '');
    var body =
      t('Imię: ', 'Name: ') + data.name + '\n' +
      'E-mail: ' + data.email + '\n' +
      (data.company ? t('Firma: ', 'Company: ') + data.company + '\n' : '') +
      (data.site ? t('Strona: ', 'Website: ') + data.site + '\n' : '') +
      '\n' + data.message;
    return 'mailto:' + encodeURIComponent(config.contactEmail) +
      '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var data = readForm();
    var result = window.AivellyValidation.validateContact(data, lang);
    showErrors(result.errors);

    if (!result.valid) {
      setStatus(t('Popraw zaznaczone pola.', 'Please correct the highlighted fields.'), 'error');
      var first = FIELDS.filter(function (f) { return result.errors[f]; })[0];
      if (first) form.elements[first].focus();
      return;
    }
    if (result.spam) return;

    // Option 1: a real form endpoint is configured (e.g. Formspree).
    if (config.formEndpoint) {
      submitBtn.disabled = true;
      setStatus(t('Wysyłanie…', 'Sending…'));
      fetch(config.formEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          name: data.name,
          email: data.email,          // Formspree uses this as the reply-to address
          company: data.company,
          site: data.site,
          message: data.message,
          _subject: t('Zapytanie ze strony AIVELLY', 'Enquiry from the AIVELLY website (EN)'),
          _gotcha: data.website,      // Formspree's own honeypot field
        }),
      })
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          form.reset();
          setStatus(t('Dziękujemy – wiadomość została wysłana. Odpowiemy mailowo możliwie szybko.',
            'Thank you – your message has been sent. We will reply by e-mail as soon as we can.'), 'ok');
        })
        .catch(function () {
          setStatus(
            t('Nie udało się wysłać wiadomości. Spróbuj ponownie za chwilę', 'The message could not be sent. Please try again in a moment') +
            (config.contactEmail ? t(' albo napisz bezpośrednio na ', ' or write directly to ') + config.contactEmail + '.' : '.'),
            'error'
          );
        })
        .finally(function () {
          submitBtn.disabled = false;
        });
      return;
    }

    // Option 2: only an e-mail address is configured – open the visitor's e-mail app
    // with a ready message. The visitor still has to press "Send" there, so we say so.
    if (config.contactEmail) {
      var href = mailtoLink(data);
      if (noteEl) noteEl.textContent = '';
      statusEl.className = 'form-status';
      statusEl.textContent = '';
      statusEl.append(
        t('Otwieramy Twój program pocztowy z gotową wiadomością – kliknij w nim „Wyślij”. ' +
          'Nic się nie otworzyło? Napisz bezpośrednio na ',
          'We are opening your e-mail app with a ready message – press “Send” there. ' +
          'Nothing opened? Write directly to ')
      );
      var mail = document.createElement('a');
      mail.href = 'mailto:' + config.contactEmail;
      mail.textContent = config.contactEmail;
      statusEl.appendChild(mail);
      statusEl.append(t(' lub ', ' or '));
      var again = document.createElement('a');
      again.href = href;
      again.textContent = t('spróbuj ponownie', 'try again');
      statusEl.appendChild(again);
      statusEl.append('.');
      window.location.href = href;
      return;
    }

    // Option 3: nothing configured – be honest, nothing was sent.
    setStatus(
      t('Formularz jest jeszcze konfigurowany – ta wiadomość nie została wysłana. Spróbuj ponownie wkrótce.',
        'The form is still being set up – this message was not sent. Please try again soon.'),
      'error'
    );
  });
})();
