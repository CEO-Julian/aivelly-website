// Testy strony AIVELLY. Uruchom: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSite } from '../scripts/check.mjs';
import { createServer } from '../scripts/serve.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const html = read('public/index.html');

// Browser scripts register themselves on globalThis.
await import('../public/assets/js/validation.js');
await import('../public/demo/salon-data.js');
await import('../public/demo/engine.js');
const { validateContact } = globalThis.AivellyValidation;
const { answerQuestion } = globalThis.DemoEngine;
const salon = globalThis.DEMO_SALON;

// ---------------- Build check (same as Render "Build Command") ----------------
test('build check passes: all links and files exist, no secrets', () => {
  const { problems } = checkSite();
  assert.deepEqual(problems, []);
});

test('build check catches broken links and secrets', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aivelly-'));
  fs.writeFileSync(path.join(dir, 'index.html'),
    '<html lang="pl"><title>Test strony</title><a href="#brak">x</a><img src="/nie-ma.png"><script>const k="sk-ant-abc"</script></html>');
  const { problems } = checkSite(dir);
  assert.equal(problems.length, 3, problems.join('\n'));
});

// ---------------- Content & structure ----------------
test('all required sections, texts and navigation are present', () => {
  for (const id of ['rozwiazania', 'branze', 'demo', 'o-nas', 'kontakt']) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(html, />AIVELLY</);
  assert.match(html, /INTELLIGENCE, REFINED\./);
  assert.match(html, /Inteligentne rozwiązania dla nowoczesnych firm\./);
  assert.match(html, /Automatyzujemy obsługę klientów i pomagamy Twojemu biznesowi rosnąć dzięki sztucznej inteligencji\./);
  for (const label of ['Rozwiązania', 'Branże', 'Cennik', 'O nas', 'Kontakt', 'Zamów bezpłatne demo', 'Poznaj Aivelly', 'Zobacz demo']) {
    assert.ok(html.includes(label), label);
  }
  for (const b of ['Salony beauty', 'Hotele i gastronomia', 'Kliniki i usługi profesjonalne', 'E-commerce', 'Inne przedsiębiorstwa']) {
    assert.ok(html.includes(`<dt>${b}</dt>`), b);
  }
  assert.match(html, /href="#kontakt"[^>]*>Zamów bezpłatne demo/);
  assert.match(html, /href="#rozwiazania">Poznaj Aivelly/);
  assert.match(html, /href="#demo">Zobacz demo/);
});

test('brand colours are used exactly', () => {
  const css = read('public/assets/css/style.css');
  for (const c of ['#0B0B0C', '#1A1A1D', '#D7C5A1', '#F5F1E9', '#8B8B8F']) assert.ok(css.includes(c), c);
});

test('basic SEO and accessibility', () => {
  assert.match(html, /<html lang="pl">/);
  assert.match(html, /<title>[^<]+AIVELLY|AIVELLY[^<]+<\/title>/);
  assert.match(html, /<meta name="description" content="[^"]{50,180}">/);
  assert.match(html, /<meta name="viewport"/);
  assert.match(html, /property="og:title"/);
  assert.match(html, /application\/ld\+json/);
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, 'exactly one h1');
  // every <button> declares its type; every form control has a label
  for (const m of html.matchAll(/<button\b[^>]*>/g)) assert.match(m[0], /type="(button|submit)"/, m[0]);
  for (const m of html.matchAll(/<(input|select|textarea)\b[^>]*\sid="([^"]+)"/g)) {
    assert.ok(html.includes(`for="${m[2]}"`), `label for #${m[2]}`);
  }
  assert.ok(fs.existsSync(path.join(ROOT, 'public/robots.txt')));
});

test('demo is clearly labelled and the site invents no clients or achievements', () => {
  assert.match(html, /<strong>Demonstracja\.<\/strong>/);
  assert.match(html, /fikcyjn/);
  assert.match(html, /chat-badge">DEMO</);
  assert.doesNotMatch(html, /zaufali nam|nasi klienci|klientów zaufało|referencj|\d+\+?\s*(wdrożeń|klientów|projektów)|nagrod/i);
});

// ---------------- Contact form validation ----------------
const valid = {
  name: 'Anna', email: 'anna@firma.pl', company: '',
  message: 'Chcę wdrożyć chatbota w salonie.', consent: true, website: '',
};

test('contact form: valid data passes', () => {
  const r = validateContact(valid);
  assert.equal(r.valid, true);
  assert.equal(r.spam, false);
});

test('contact form: each required field is validated', () => {
  const cases = {
    name: { name: '' }, email: { email: 'anna@' },
    message: { message: 'hej' }, consent: { consent: false },
  };
  for (const [field, change] of Object.entries(cases)) {
    const r = validateContact({ ...valid, ...change });
    assert.equal(r.valid, false, field);
    assert.ok(r.errors[field], field);
  }
  assert.ok(validateContact({ ...valid, message: 'x'.repeat(2001) }).errors.message);
  assert.ok(validateContact({}).errors.email);
});

test('contact form: honeypot flags bots', () => {
  assert.equal(validateContact({ ...valid, website: 'http://spam' }).spam, true);
});

test('contact form never claims success without a configured endpoint', () => {
  const config = read('public/assets/js/config.js');
  assert.match(config, /formEndpoint: 'https:\/\/formspree\.io\/f\/[a-z0-9]+'/);
  const main = read('public/assets/js/main.js');
  // the success message only exists inside the formEndpoint branch
  const successIdx = main.indexOf('wiadomość została wysłana');
  const endpointIdx = main.indexOf('if (config.formEndpoint)');
  const emailIdx = main.indexOf('if (config.contactEmail)');
  assert.ok(endpointIdx > 0 && successIdx > endpointIdx && successIdx < emailIdx);
  assert.match(main, /nie została wysłana/);
});

// ---------------- Chatbot demo ----------------
test('chatbot demo answers from fictional salon data and keeps its safety rules', () => {
  assert.match(answerQuestion('Ile kosztuje manicure hybrydowy?', salon).reply, /130 zł/);
  assert.match(answerQuestion('Czym się różni henna od laminacji brwi?', salon).reply, /Laminacja brwi – 150 zł/);
  assert.match(answerQuestion('Czy macie wolny termin jutro?', salon).reply, /nie podam wolnych terminów/);
  assert.match(answerQuestion('Czy mogę zrobić peeling w ciąży?', salon).reply, /Nie mogę udzielać porad medycznych/);
  assert.match(answerQuestion('Ile kosztuje mikrodermabrazja?', salon).reply, /skontaktuj się/i);
});

// ---------------- Local preview server & Render config ----------------
test('local preview server serves pages, 404 and blocks path tricks', async (t) => {
  const server = createServer();
  await new Promise((r) => server.listen(0, r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(base + '/')).status, 200);
  assert.equal((await fetch(base + '/polityka-prywatnosci.html')).status, 200);
  assert.equal((await fetch(base + '/demo/engine.js')).status, 200);
  const missing = await fetch(base + '/nie-istnieje');
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /Nie znaleziono/);
  assert.equal((await fetch(base + '/..%2fpackage.json')).status, 403);
});

test('render.yaml describes a free static site publishing ./public', () => {
  const y = read('render.yaml');
  assert.match(y, /runtime: static/);
  assert.match(y, /staticPublishPath: \.\/public/);
  assert.match(y, /buildCommand: npm run build/);
  assert.doesNotMatch(y, /plan:/);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts.build, 'node scripts/check.mjs');
  assert.equal(Object.keys(pkg.dependencies || {}).length, 0, 'no dependencies to install');
});

test('business e-mail is shown and wired into the form', () => {
  const config = read('public/assets/js/config.js');
  assert.match(config, /contactEmail: 'aivelly@outlook\.com'/);
  assert.match(html, /href="mailto:aivelly@outlook\.com"/);
  assert.match(read('public/polityka-prywatnosci.html'), /aivelly@outlook\.com/);
  // the mailto flow must tell the visitor they still need to press "Send"
  assert.match(read('public/assets/js/main.js'), /kliknij w nim „Wyślij”/);
});

test('hero preview only uses real demo prices and is labelled as demo', () => {
  const preview = html.slice(html.indexOf('hero-preview'), html.indexOf('</figure>')).replace(/&nbsp;/g, ' ');
  assert.match(preview, /\(demo\)/);
  const henna = salon.services.find((s) => s.id === 'henna-brwi');
  const lam = salon.services.find((s) => s.id === 'laminacja-brwi');
  assert.ok(preview.includes(henna.price) && preview.includes(lam.price));
  for (const m of preview.matchAll(/(\d+) zł/g)) {
    assert.ok([henna.price, lam.price].includes(m[0]), m[0]);
  }
});

test('SEO: canonical URL and sitemap', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/aivelly\.onrender\.com\/">/);
  assert.match(read('public/robots.txt'), /Sitemap: https:\/\/aivelly\.onrender\.com\/sitemap\.xml/);
  assert.match(read('public/sitemap.xml'), /<loc>https:\/\/aivelly\.onrender\.com\/<\/loc>/);
});

// ---------------- Brief v2 ----------------
test('solutions, brand description and fonts match the brief', () => {
  for (const h of ['Chatboty AI', 'Inteligentna automatyzacja', 'Rozwiązania AI dla biznesu']) {
    assert.ok(html.includes(`<h3>${h}</h3>`), h);
  }
  const desc = 'AIVELLY tworzy nowoczesne rozwiązania oparte na sztucznej inteligencji, które pomagają przedsiębiorstwom automatyzować obsługę klientów, usprawniać procesy i rozwijać biznes.';
  assert.ok(html.includes(`<meta name="description" content="${desc}">`));
  assert.ok(html.includes(`<p class="about-lead">${desc}</p>`));
  assert.match(html, /family=Playfair\+Display/);
  assert.match(html, /family=Inter/);
  assert.match(html, /class="hero-motif"/);
  assert.match(html, /<p class="footer-tag">INTELLIGENCE, REFINED\.<\/p>/);
});

test('contact form has: name, e-mail, company, site, message (+consent, honeypot)', () => {
  const form = html.slice(html.indexOf('data-contact-form'), html.indexOf('</form>', html.indexOf('data-contact-form')));
  const names = [...form.matchAll(/\sname="([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(names, ['company', 'consent', 'email', 'message', 'name', 'site', 'website']);
  assert.match(form, /<label for="name">Imię<\/label>/);
});

test('spam protection: honeypot and too-fast submissions are flagged', () => {
  assert.equal(validateContact({ ...valid, elapsedMs: 800 }).spam, true);
  assert.equal(validateContact({ ...valid, elapsedMs: 15000 }).spam, false);
  const main = read('public/assets/js/main.js');
  assert.match(main, /_gotcha: data\.website/);
});

test('no invented company data anywhere on the AIVELLY pages', () => {
  for (const file of ['public/index.html', 'public/polityka-prywatnosci.html', 'public/404.html']) {
    // strip the clearly labelled demo conversation before checking
    const text = read(file).replace(/<figure class="hero-preview"[\s\S]*?<\/figure>/, '');
    assert.doesNotMatch(text, /\+48|tel:|\b\d{3}[ -]?\d{3}[ -]?\d{3}\b/, `${file}: phone number`);
    assert.doesNotMatch(text, /\b(NIP|REGON|KRS)\b[^<\[]*\d/, `${file}: registration number`);
    assert.doesNotMatch(text, /\b(sp\. z o\.o\.|S\.A\.|ul\. )/, `${file}: legal name or street address`);
    assert.doesNotMatch(text, /\d+\s?%|\d+\s?(klientów|wdrożeń|firm zaufało)/, `${file}: invented statistics`);
  }
});

test('privacy policy is final: names the administrator, retention and rights, no placeholders', () => {
  const policy = read('public/polityka-prywatnosci.html');
  assert.match(policy, /Administratorem Twoich danych osobowych jest Julian Pawliński/);
  assert.match(policy, /przez 6 miesięcy od ostatniego kontaktu/);
  assert.match(policy, /Prezesa Urzędu Ochrony Danych Osobowych/);
  assert.match(policy, /mailto:aivelly@outlook\.com/);
  assert.match(policy, /Formspree/);
  assert.doesNotMatch(policy, /do uzupełnienia|do weryfikacji|class="todo"|Projekt dokumentu|noindex/);
  assert.doesNotMatch(policy, /zgodn[aey] z (RODO|prawem)/i);
});

test('pricing section: three plans, honest labels, buttons lead to the contact form', () => {
  assert.match(html, /id="cennik"/);
  assert.match(html, /1&nbsp;490&nbsp;zł/);
  assert.match(html, /2&nbsp;990&nbsp;zł/);
  assert.match(html, /349&nbsp;zł miesięcznie/);
  assert.match(html, /649&nbsp;zł miesięcznie/);
  assert.equal((html.match(/data-plan="/g) || []).length, 3);
  assert.match(html, /href="\/zamow\.html\?pakiet=Start" data-plan="Start"/);
  assert.match(html, /href="\/zamow\.html\?pakiet=Pro" data-plan="Pro"/);
  assert.match(html, /href="#kontakt" data-plan="Indywidualny"/);
  // no invented popularity claims
  assert.doesNotMatch(html, /najczęściej wybierany|najpopularniejszy|bestseller/i);
});

// ---------------- v7: no-phone sales flow ----------------
const order = read('public/zamow.html');
const { validateOrder } = globalThis.AivellyValidation;
const goodOrder = {
  plan: 'Pro', name: 'Anna Nowak', email: 'anna@firma.pl', company: 'Studio X', site: 'studiox.pl',
  services: 'Manicure 120 zł, pedicure 150 zł', consent: true, website: '', elapsedMs: 20000,
};

test('no phone calls promised anywhere; contact is by e-mail', () => {
  assert.doesNotMatch(html, /rozmow[aęy] telefoniczn|zadzwonimy|Umów rozmowę/i);
  assert.match(html, /bez telefonów i spotkań/);
});

test('contact form: optional website field is validated', () => {
  assert.equal(validateContact({ ...valid, site: 'twojafirma.pl' }).valid, true);
  assert.equal(validateContact({ ...valid, site: 'https://www.salon-x.com.pl/kontakt' }).valid, true);
  assert.ok(validateContact({ ...valid, site: 'to nie jest adres' }).errors.site);
});

test('order form validation', () => {
  assert.equal(validateOrder(goodOrder).valid, true);
  for (const [field, change] of Object.entries({
    plan: { plan: '' }, company: { company: '' }, services: { services: '' }, consent: { consent: false }, email: { email: 'x@' },
  })) {
    assert.ok(validateOrder({ ...goodOrder, ...change }).errors[field], field);
  }
  assert.equal(validateOrder({ ...goodOrder, website: 'spam' }).spam, true);
});

test('order page: honest about commitment, all fields labelled, plan preselect works', () => {
  assert.match(order, /To nie jest jeszcze zamówienie ani zobowiązanie do zapłaty/);
  assert.match(order, /<option value="Start">Start – 1 490 zł wdrożenie \+ 349 zł \/ mies\.<\/option>/);
  assert.match(order, /<option value="Pro">Pro – 2 990 zł wdrożenie \+ 649 zł \/ mies\.<\/option>/);
  for (const m of order.matchAll(/<(input|select|textarea)\b[^>]*\sid="([^"]+)"/g)) {
    assert.ok(order.includes(`for="${m[2]}"`), `label for #${m[2]}`);
  }
  assert.match(read('public/assets/js/order.js'), /searchParams|URLSearchParams/);
  assert.match(read('public/polityka-prywatnosci.html'), /Zamów wdrożenie/);
});

// ---------------- v8: programowanie, realizacje, wersja angielska ----------------
const en = read('public/en/index.html');

test('programming section, portfolio and website care are present and linked', () => {
  for (const id of ['programowanie', 'realizacje']) {
    assert.match(html, new RegExp(`id="${id}"`));
    assert.ok(html.includes(`href="#${id}"`), `link do #${id}`);
  }
  for (const h of ['Strony i sklepy internetowe', 'Skrypty i automatyzacje', 'Aplikacje i integracje AI', 'Stała opieka nad stroną']) {
    assert.ok(html.includes(`<h3>${h}</h3>`), h);
  }
  assert.match(html, /Od 389&nbsp;zł miesięcznie/);
  assert.match(html, /Za AIVELLY odpowiada Julian Pawliński/);
});

test('portfolio shows only own projects, with real image files and alt texts', () => {
  for (const page of [html, en]) {
    const works = [...page.matchAll(/<article class="work">[\s\S]*?<\/article>/g)].map((m) => m[0]);
    assert.equal(works.length, 3);
    for (const w of works) {
      const img = w.match(/<img src="\/(assets\/img\/[^"]+)"[^>]*alt="([^"]{10,})"/);
      assert.ok(img, 'obraz z opisem');
      assert.ok(fs.statSync(path.join(ROOT, 'public', img[1])).size > 10000, img[1]);
    }
  }
  assert.match(html, /Projekty własne/);
  assert.match(en, /Our own projects/);
  assert.doesNotMatch(en, /trusted by|our clients|testimonial|\d+\+?\s*(clients|projects|customers)|award/i);
});

test('English version: own page, language links both ways, sitemap, same form fields', () => {
  assert.match(en, /<html lang="en">/);
  assert.match(en, /<link rel="canonical" href="https:\/\/aivelly\.onrender\.com\/en\/">/);
  assert.equal((en.match(/<h1[\s>]/g) || []).length, 1);
  assert.match(en, /<meta name="description" content="[^"]{50,180}">/);
  for (const page of [html, en]) {
    assert.match(page, /<link rel="alternate" hreflang="pl" href="https:\/\/aivelly\.onrender\.com\/">/);
    assert.match(page, /<link rel="alternate" hreflang="en" href="https:\/\/aivelly\.onrender\.com\/en\/">/);
  }
  assert.match(html, /<a class="nav-lang" href="\/en\/"/);
  assert.match(en, /<a class="nav-lang" href="\/"/);
  assert.match(read('public/sitemap.xml'), /<loc>https:\/\/aivelly\.onrender\.com\/en\/<\/loc>/);
  const form = en.slice(en.indexOf('data-contact-form'), en.indexOf('</form>'));
  const names = [...form.matchAll(/\sname="([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(names, ['company', 'consent', 'email', 'message', 'name', 'site', 'website']);
  for (const m of en.matchAll(/<(input|select|textarea)\b[^>]*\sid="([^"]+)"/g)) {
    assert.ok(en.includes(`for="${m[2]}"`), `label for #${m[2]}`);
  }
  // bez wymyślonych danych firmy i telefonu także po angielsku
  assert.doesNotMatch(en, /\+48|tel:|\b(NIP|VAT ID|Ltd|LLC)\b/);
});

test('contact form speaks English on the English page and Polish elsewhere', () => {
  const bad = { name: '', email: 'x@', message: 'hi', consent: false };
  const pl = validateContact(bad).errors;
  const e = validateContact(bad, 'en').errors;
  assert.equal(pl.name, 'Podaj swoje imię.');
  assert.equal(e.name, 'Please enter your name.');
  for (const f of ['name', 'email', 'message', 'consent']) {
    assert.ok(e[f] && e[f] !== pl[f], f);
    assert.doesNotMatch(e[f], /[ąćęłńóśźż]/);
  }
  assert.equal(validateContact({ ...valid, site: 'yourcompany.com' }, 'en').valid, true);
  const main = read('public/assets/js/main.js');
  assert.match(main, /document\.documentElement\.lang === 'en'/);
  assert.match(main, /validateContact\(data, lang\)/);
});

test('local preview serves the English page and portfolio images', async (t) => {
  const server = createServer();
  await new Promise((r) => server.listen(0, r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(base + '/en/')).status, 200);
  const img = await fetch(base + '/assets/img/realizacja-gra.jpg');
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/jpeg');
});
