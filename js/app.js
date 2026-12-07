/* =========================================================
   مولّد الفواتير المجاني — كل شيء يعمل داخل المتصفح
   لا خوادم، لا قواعد بيانات، لا مكتبات خارجية.
   ========================================================= */

/* ---------- 1) الإعدادات: عدّلها بروابطك ---------- */
const CONFIG = {
  // رابط التواصل لطلبات النسخ المخصّصة (بريد، واتساب، حساب مستقل، خمسات...)
  contactUrl: 'mailto:talalalhashash@gmail.com?subject=' + encodeURIComponent('طلب نسخة مخصّصة من مولّد الفواتير'),
  // رابط الدعم (GitHub Sponsors أو Ko-fi). اتركه فارغاً لإخفاء الزر.
  sponsorUrl: '',
  // رابط المستودع على GitHub
  repoUrl: 'https://github.com/talalalhashash/arabic-invoice',
  storageKey: 'arabic-invoice-v1',
  maxLogoBytes: 300 * 1024,
};

/* ---------- 2) الحالة الافتراضية ---------- */
const FIELDS = [
  'docType', 'docNumber', 'docDate', 'dueDate', 'currency', 'accent',
  'sellerName', 'sellerInfo', 'sellerTax', 'clientName', 'clientInfo',
  'taxRate', 'discount', 'notes',
];

const today = () => new Date().toISOString().slice(0, 10);

function defaultState() {
  return {
    docType: 'فاتورة',
    docNumber: 'INV-0001',
    docDate: today(),
    dueDate: '',
    currency: 'SAR',
    accent: '#0f766e',
    sellerName: '',
    sellerInfo: '',
    sellerTax: '',
    clientName: '',
    clientInfo: '',
    taxRate: 15,
    discount: 0,
    notes: '',
    logo: '',
    items: [{ desc: '', qty: 1, price: 0 }],
  };
}

// الخانات العشرية حسب العملة (الافتراضي 2)
const THREE_DECIMALS = ['KWD', 'BHD', 'OMR', 'JOD', 'LYD', 'TND'];
const ZERO_DECIMALS = ['IQD', 'SYP', 'LBP', 'YER', 'SOS', 'DJF', 'KMF'];

/* ---------- 3) التخزين المحلي ---------- */
function load() {
  try {
    const raw = localStorage.getItem(CONFIG.storageKey);
    return raw ? { ...defaultState(), ...JSON.parse(raw) } : defaultState();
  } catch {
    return defaultState();
  }
}

function save() {
  try {
    localStorage.setItem(CONFIG.storageKey, JSON.stringify(state));
  } catch {
    // قد يمتلئ التخزين بسبب شعار كبير — نتجاهل بهدوء
  }
}

let state = load();

/* ---------- 4) أدوات مساعدة ---------- */
const $ = (id) => document.getElementById(id);
// يحوّل المدخل إلى رقم؛ أي قيمة سالبة أو غير صالحة تُعامل كصفر
const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

function money(n) {
  const d = THREE_DECIMALS.includes(state.currency) ? 3
    : ZERO_DECIMALS.includes(state.currency) ? 0 : 2;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  }).format(n);
  return `${formatted} ${state.currency}`;
}

function totals() {
  const subtotal = state.items.reduce((s, it) => s + num(it.qty) * num(it.price), 0);
  const discount = Math.min(num(state.discount), subtotal);
  const taxRate = num(state.taxRate);
  const tax = (subtotal - discount) * (taxRate / 100);
  return { subtotal, discount, taxRate, tax, total: subtotal - discount + tax };
}

// يزيد آخر رقم في النص مع الحفاظ على الأصفار: INV-0009 → INV-0010
function nextNumber(str) {
  const m = String(str).match(/(\d+)(?!.*\d)/);
  if (!m) return `${str}-2`;
  const next = String(parseInt(m[1], 10) + 1).padStart(m[1].length, '0');
  return str.slice(0, m.index) + next + str.slice(m.index + m[1].length);
}

/* ---------- 5) رسم المعاينة ---------- */
function renderPreview() {
  document.documentElement.style.setProperty('--accent', state.accent || '#0f766e');

  // الحقول النصية (textContent يمنع أي حقن HTML)
  document.querySelectorAll('[data-bind]').forEach((el) => {
    el.textContent = state[el.dataset.bind] || '';
  });
  if (!state.sellerName) document.querySelector('[data-bind="sellerName"]').textContent = 'اسم منشأتك';
  if (!state.clientName) document.querySelector('[data-bind="clientName"]').textContent = 'اسم العميل';

  $('taxWarning').hidden = state.docType !== 'فاتورة ضريبية';
  $('sellerTaxLine').hidden = !state.sellerTax;
  $('dueRow').hidden = !state.dueDate;
  $('notesBox').hidden = !state.notes;

  const logo = $('logoPreview');
  logo.hidden = !state.logo;
  if (state.logo) logo.src = state.logo;
  else logo.removeAttribute('src');

  // البنود
  const tbody = $('itemsPreview');
  tbody.replaceChildren();
  const rows = state.items.filter((it) => it.desc || num(it.price));
  if (rows.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.className = 'empty';
    td.textContent = 'أضف بنداً من القائمة لتظهر هنا';
    tr.append(td);
    tbody.append(tr);
  }
  rows.forEach((it, i) => {
    const tr = document.createElement('tr');
    const cells = [
      [String(i + 1), ''],
      [it.desc, ''],
      [String(num(it.qty)), 'num'],
      [money(num(it.price)), 'num'],
      [money(num(it.qty) * num(it.price)), 'num'],
    ];
    cells.forEach(([text, cls]) => {
      const td = document.createElement('td');
      td.textContent = text;
      if (cls) td.className = cls;
      tr.append(td);
    });
    tbody.append(tr);
  });

  // الإجماليات
  const t = totals();
  $('tSubtotal').textContent = money(t.subtotal);
  $('tDiscount').textContent = '- ' + money(t.discount);
  $('discountRow').hidden = t.discount <= 0;
  $('tTaxRate').textContent = String(t.taxRate);
  $('tTax').textContent = money(t.tax);
  $('taxRow').hidden = t.taxRate <= 0;
  $('tTotal').textContent = money(t.total);

  document.title = `${state.docType} ${state.docNumber} | مولّد الفواتير المجاني`;
}

/* ---------- 6) محرّر البنود ---------- */
function renderItemsEditor() {
  const box = $('itemsEditor');
  box.replaceChildren();

  state.items.forEach((it, i) => {
    const row = document.createElement('div');
    row.className = 'item-row';

    const mk = (key, type, placeholder) => {
      const input = document.createElement('input');
      input.type = type;
      input.placeholder = placeholder;
      input.value = it[key];
      input.setAttribute('aria-label', placeholder);
      if (type === 'number') { input.min = '0'; input.step = 'any'; }
      input.addEventListener('input', () => {
        state.items[i][key] = input.value;
        update(false);
      });
      return input;
    };

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn icon';
    del.textContent = '✕';
    del.title = 'حذف البند';
    del.addEventListener('click', () => {
      state.items.splice(i, 1);
      if (state.items.length === 0) state.items.push({ desc: '', qty: 1, price: 0 });
      update(true);
    });

    row.append(mk('desc', 'text', 'وصف الخدمة أو المنتج'), mk('qty', 'number', 'الكمية'), mk('price', 'number', 'السعر'), del);
    box.append(row);
  });
}

/* ---------- 7) ربط الحقول ---------- */
function fillForm() {
  FIELDS.forEach((f) => { $(f).value = state[f] ?? ''; });
}

function update(rebuildItems) {
  if (rebuildItems) renderItemsEditor();
  renderPreview();
  save();
}

FIELDS.forEach((f) => {
  $(f).addEventListener('input', (e) => {
    state[f] = e.target.value;
    update(false);
  });
});

$('btnAddItem').addEventListener('click', () => {
  state.items.push({ desc: '', qty: 1, price: 0 });
  update(true);
  const inputs = $('itemsEditor').querySelectorAll('.item-row:last-child input');
  if (inputs[0]) inputs[0].focus();
});

$('btnPrint').addEventListener('click', () => window.print());

$('btnNew').addEventListener('click', () => {
  if (!confirm('بدء فاتورة جديدة؟ ستبقى بياناتك (المُصدِر) ويُمسح العميل والبنود.')) return;
  state = {
    ...state,
    docNumber: nextNumber(state.docNumber),
    docDate: today(),
    dueDate: '',
    clientName: '',
    clientInfo: '',
    discount: 0,
    items: [{ desc: '', qty: 1, price: 0 }],
  };
  fillForm();
  update(true);
});

$('btnReset').addEventListener('click', () => {
  if (!confirm('مسح كل البيانات المحفوظة في هذا المتصفح؟')) return;
  state = defaultState();
  fillForm();
  update(true);
});

// الشعار: يُقرأ محلياً كـ Data URL ولا يُرفع لأي مكان
$('logoInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > CONFIG.maxLogoBytes) {
    alert('حجم الشعار كبير. استخدم صورة أقل من 300KB.');
    e.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    state.logo = reader.result;
    update(false);
  };
  reader.readAsDataURL(file);
});

$('btnRemoveLogo').addEventListener('click', () => {
  state.logo = '';
  $('logoInput').value = '';
  update(false);
});

/* ---------- 8) روابط الدخل ---------- */
$('contactLink').href = CONFIG.contactUrl;
$('repoLink').href = CONFIG.repoUrl;
if (CONFIG.sponsorUrl) {
  $('sponsorLink').href = CONFIG.sponsorUrl;
  $('sponsorLink').hidden = false;
}

/* ---------- 9) تشغيل ---------- */
fillForm();
update(true);
