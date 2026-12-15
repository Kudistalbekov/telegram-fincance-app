const DEFAULT_CATEGORIES = {
  food: { name: 'Еда', icon: '🥗', color: '#75e7b2', subcategories: ['Продукты', 'Кафе', 'Доставка'] },
  transport: { name: 'Транспорт', icon: '🚕', color: '#6aa7ff', subcategories: ['Такси', 'Автобус', 'Метро', 'Топливо'] },
  home: { name: 'Дом', icon: '⌂', color: '#bd8cff', subcategories: ['Аренда', 'Коммунальные услуги', 'Ремонт'] },
  health: { name: 'Здоровье', icon: '✚', color: '#ff7c83', subcategories: ['Аптека', 'Врач', 'Спорт'] },
  fun: { name: 'Развлечения', icon: '✦', color: '#ffc96b', subcategories: ['Кино', 'Игры', 'Подписки'] },
  other: { name: 'Другое', icon: '•••', color: '#94a3b8', subcategories: [] },
};
const CATEGORY_COLORS = ['#75e7b2', '#6aa7ff', '#bd8cff', '#ff7c83', '#ffc96b', '#5dd4d8', '#f59eaa'];
const STORAGE_KEY = 'my-finance-miniapp-v1';
const money = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const monthLabel = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });
const shortDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
const FREQUENCIES = { weekly: 'Каждую неделю', monthly: 'Каждый месяц', quarterly: 'Каждые 3 месяца', yearly: 'Каждый год' };

let selectedPeriod = new Date();
let periodMode = 'month';
let showAllTransactions = false;
let amountFilter = { category: '', subcategory: '' };
let groupMode = 'none';
let editingExpenseId = null;
let categoryEdit = null;
let state = loadState();

function loadState() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    return {
      budgets: stored.budgets || {},
      dayBudgets: stored.dayBudgets || {},
      yearBudgets: stored.yearBudgets || {},
      expenses: stored.expenses || [],
      categories: stored.categories || structuredClone(DEFAULT_CATEGORIES),
      subcategoryBudgets: stored.subcategoryBudgets || {},
      recurring: stored.recurring || [],
    };
  } catch {
    return { budgets: {}, dayBudgets: {}, yearBudgets: {}, expenses: [], categories: structuredClone(DEFAULT_CATEGORIES), subcategoryBudgets: {}, recurring: [] };
  }
}

function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function formatMoney(value) { return `${money.format(Math.round(Number(value) || 0))} сом`; }
function monthKey(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`; }
function yearKey(date) { return String(date.getFullYear()); }
function localISO(date = new Date()) { const offset = date.getTimezoneOffset() * 60000; return new Date(date.getTime() - offset).toISOString().slice(0, 10); }
function parseDate(value) { return new Date(`${value}T12:00:00`); }
function uid() { return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`; }
function escapeHTML(value) { const node = document.createElement('div'); node.textContent = value ?? ''; return node.innerHTML; }
function subcategoryBudgetKey(categoryKey, subcategory) { return JSON.stringify([categoryKey, subcategory]); }

function enhanceSelect(select) {
  if (select.closest('.custom-select')) return syncCustomSelect(select);
  const wrapper = document.createElement('div');
  wrapper.className = 'custom-select';
  select.parentNode.insertBefore(wrapper, select);
  wrapper.appendChild(select);
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'custom-select-trigger';
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('div');
  menu.className = 'custom-select-menu';
  menu.setAttribute('role', 'listbox');
  const supportsPopover = typeof menu.showPopover === 'function';
  const dialog = select.closest('dialog');
  if (supportsPopover) menu.setAttribute('popover', 'manual');
  wrapper.append(trigger);
  (dialog || document.body).append(menu);
  wrapper.customSelectMenu = menu;
  wrapper.customSelectDialog = dialog;
  trigger.addEventListener('click', () => {
    const shouldOpen = !wrapper.classList.contains('open');
    closeCustomSelects();
    if (shouldOpen) {
      wrapper.classList.add('open');
      menu.classList.add('open');
      if (supportsPopover) {
        try { menu.showPopover(); } catch { /* popup is already open */ }
      } else {
        dialog?.classList.add('select-popup-open');
      }
      trigger.setAttribute('aria-expanded', 'true');
      positionCustomSelect(wrapper);
    }
  });
  syncCustomSelect(select);
}

function closeCustomSelects() {
  document.querySelectorAll('.custom-select.open').forEach((wrapper) => {
    wrapper.classList.remove('open');
    const menu = wrapper.customSelectMenu;
    menu?.classList.remove('open');
    if (typeof menu?.hidePopover === 'function') {
      try { menu.hidePopover(); } catch { /* popup is already closed */ }
    }
    wrapper.customSelectDialog?.classList.remove('select-popup-open');
    wrapper.querySelector('.custom-select-trigger')?.setAttribute('aria-expanded', 'false');
  });
}

function positionCustomSelect(wrapper) {
  const trigger = wrapper.querySelector('.custom-select-trigger');
  const menu = wrapper.customSelectMenu;
  if (!trigger || !menu || !wrapper.classList.contains('open')) return;
  const rect = trigger.getBoundingClientRect();
  const viewportHeight = window.visualViewport?.height || window.innerHeight;
  const viewportWidth = window.visualViewport?.width || window.innerWidth;
  const below = viewportHeight - rect.bottom - 10;
  const above = rect.top - 10;
  const openAbove = below < 150 && above > below;
  const available = Math.max(90, openAbove ? above : below);
  const width = Math.min(Math.max(rect.width, 220), viewportWidth - 16);
  const left = Math.max(8, Math.min(rect.left, viewportWidth - width - 8));
  menu.style.width = `${width}px`;
  menu.style.left = `${left}px`;
  menu.style.maxHeight = `${Math.min(220, available)}px`;
  if (openAbove) {
    menu.style.top = 'auto';
    menu.style.bottom = `${viewportHeight - rect.top + 6}px`;
  } else {
    menu.style.top = `${rect.bottom + 6}px`;
    menu.style.bottom = 'auto';
  }
}

function syncCustomSelect(select) {
  const wrapper = select.closest('.custom-select');
  if (!wrapper) return;
  const trigger = wrapper.querySelector('.custom-select-trigger');
  const menu = wrapper.customSelectMenu;
  const selected = select.options[select.selectedIndex] || select.options[0];
  trigger.textContent = selected?.textContent || 'Выберите значение';
  trigger.disabled = select.disabled;
  menu.innerHTML = Array.from(select.options).map((option) => `<button type="button" role="option" data-select-value="${escapeHTML(option.value)}" aria-selected="${option.selected}" ${option.disabled ? 'disabled' : ''}>${escapeHTML(option.textContent)}</button>`).join('');
  menu.querySelectorAll('[data-select-value]').forEach((button) => button.addEventListener('click', () => {
    select.value = button.dataset.selectValue;
    wrapper.classList.remove('open');
    menu.classList.remove('open');
    if (typeof menu.hidePopover === 'function') {
      try { menu.hidePopover(); } catch { /* popup is already closed */ }
    }
    wrapper.customSelectDialog?.classList.remove('select-popup-open');
    trigger.setAttribute('aria-expanded', 'false');
    syncCustomSelect(select);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }));
}

function enhanceSelects(scope = document) { scope.querySelectorAll('select').forEach(enhanceSelect); }

function getPeriodExpenses(date = selectedPeriod, mode = periodMode) {
  const prefix = mode === 'day' ? localISO(date) : mode === 'month' ? monthKey(date) : yearKey(date);
  return state.expenses.filter((item) => mode === 'day' ? item.date === prefix : item.date.startsWith(prefix)).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
}

function getPeriodBudget() {
  if (periodMode === 'day') return Number(state.dayBudgets[localISO(selectedPeriod)] || 0);
  if (periodMode === 'month') return Number(state.budgets[monthKey(selectedPeriod)] || 0);
  const explicit = Number(state.yearBudgets[yearKey(selectedPeriod)] || 0);
  if (explicit) return explicit;
  return Array.from({ length: 12 }, (_, month) => Number(state.budgets[`${yearKey(selectedPeriod)}-${String(month + 1).padStart(2, '0')}`] || 0)).reduce((a, b) => a + b, 0);
}

function selectRelevantDay(sourceMode) {
  const today = new Date();
  const sameCurrentMonth = selectedPeriod.getFullYear() === today.getFullYear() && selectedPeriod.getMonth() === today.getMonth();
  const sameCurrentYear = selectedPeriod.getFullYear() === today.getFullYear();
  if ((sourceMode === 'month' && sameCurrentMonth) || (sourceMode === 'year' && sameCurrentYear)) {
    selectedPeriod = today;
    return;
  }
  const candidates = getPeriodExpenses(selectedPeriod, sourceMode === 'day' ? 'month' : sourceMode);
  if (candidates.length) selectedPeriod = parseDate(candidates[0].date);
}

function render() {
  const expenses = getPeriodExpenses();
  const total = expenses.reduce((sum, item) => sum + Number(item.amount), 0);
  const budget = getPeriodBudget();
  const previous = new Date(selectedPeriod);
  if (periodMode === 'day') previous.setDate(previous.getDate() - 1);
  else if (periodMode === 'month') previous.setMonth(previous.getMonth() - 1);
  else previous.setFullYear(previous.getFullYear() - 1);
  const previousTotal = getPeriodExpenses(previous, periodMode).reduce((sum, item) => sum + Number(item.amount), 0);

  document.querySelector('#periodPicker').textContent = periodMode === 'day' ? shortDate.format(selectedPeriod) : periodMode === 'month' ? monthLabel.format(selectedPeriod) : selectedPeriod.getFullYear();
  document.querySelector('#totalSpentLabel').textContent = periodMode === 'day' ? 'Расходы за день' : periodMode === 'month' ? 'Расходы за месяц' : 'Расходы за год';
  document.querySelector('#totalSpent').textContent = formatMoney(total);
  document.querySelector('#budgetValue').textContent = budget ? formatMoney(budget) : 'Установить';
  document.querySelector('#budgetRemaining').textContent = budget ? (total <= budget ? `Осталось ${formatMoney(budget - total)}` : `Перерасход ${formatMoney(total - budget)}`) : 'Бюджет не задан';
  const progress = document.querySelector('#budgetProgress');
  progress.style.width = `${budget ? Math.min(total / budget * 100, 100) : 0}%`;
  progress.classList.toggle('over', budget > 0 && total > budget);
  const divisor = periodMode === 'day' ? 1 : periodMode === 'month' ? Math.max(isCurrentMonth(selectedPeriod) ? new Date().getDate() : new Date(selectedPeriod.getFullYear(), selectedPeriod.getMonth() + 1, 0).getDate(), 1) : 12;
  document.querySelector('#averageLabel').textContent = periodMode === 'day' ? 'За день' : periodMode === 'month' ? 'В день' : 'В месяц';
  document.querySelector('#dailyAverage').textContent = formatMoney(total / divisor);
  document.querySelector('#transactionCount').textContent = expenses.length;
  document.querySelector('#largestExpense').textContent = formatMoney(Math.max(0, ...expenses.map((item) => Number(item.amount))));
  const trend = document.querySelector('#trendBadge');
  if (!previousTotal) { trend.textContent = '—'; trend.classList.remove('negative'); }
  else { const change = Math.round((total - previousTotal) / previousTotal * 100); trend.textContent = `${change > 0 ? '+' : ''}${change}%`; trend.classList.toggle('negative', change > 0); }
  renderCategories(expenses, total);
  renderYearChart();
  renderProjectBudgets();
  renderRecurring();
  renderOperationFilters();
  renderTransactions(expenses);
}

function renderCategories(expenses, total) {
  const sums = expenses.reduce((acc, item) => { acc[item.category] = (acc[item.category] || 0) + Number(item.amount); return acc; }, {});
  const sorted = Object.entries(sums).sort((a, b) => b[1] - a[1]);
  let cursor = 0;
  const segments = sorted.map(([key, amount]) => { const start = cursor; cursor += total ? amount / total * 100 : 0; return `${state.categories[key]?.color || DEFAULT_CATEGORIES.other.color} ${start}% ${cursor}%`; });
  document.querySelector('#categoryDonut').style.background = segments.length ? `conic-gradient(${segments.join(',')})` : 'conic-gradient(#223149 0 100%)';
  document.querySelector('#donutTotal').textContent = formatMoney(total);
  document.querySelector('#categoryLegend').innerHTML = sorted.length ? sorted.slice(0, 6).map(([key, amount]) => { const category = state.categories[key] || DEFAULT_CATEGORIES.other; return `<div class="legend-item"><i style="background:${category.color}"></i><span>${escapeHTML(category.name)} · ${Math.round(amount / total * 100)}%</span><b>${formatMoney(amount)}</b></div>`; }).join('') : '<p class="empty-copy">Нет расходов за период.</p>';
}

function renderYearChart() {
  const chart = document.querySelector('#yearChart');
  chart.hidden = periodMode !== 'year';
  if (chart.hidden) return;
  const totals = Array.from({ length: 12 }, (_, index) => getPeriodExpenses(new Date(selectedPeriod.getFullYear(), index, 1), 'month').reduce((sum, item) => sum + Number(item.amount), 0));
  const max = Math.max(...totals, 1);
  chart.innerHTML = totals.map((amount, index) => `<div class="year-bar"><span style="height:${Math.max(amount / max * 100, amount ? 5 : 0)}%"></span><small>${new Intl.DateTimeFormat('ru-RU', { month: 'short' }).format(new Date(2020, index, 1)).replace('.', '')}</small></div>`).join('');
}

function operationFiltersActive() {
  return Boolean(amountFilter.category || amountFilter.subcategory);
}

function renderOperationFilters() {
  const categorySelect = document.querySelector('#filterCategory');
  categorySelect.innerHTML = '<option value="">Все категории</option>' + Object.entries(state.categories)
    .map(([key, category]) => `<option value="${escapeHTML(key)}">${category.icon} ${escapeHTML(category.name)}</option>`).join('');
  if (amountFilter.category && state.categories[amountFilter.category]) categorySelect.value = amountFilter.category;
  else amountFilter.category = '';
  syncCustomSelect(categorySelect);

  const subcategorySelect = document.querySelector('#filterSubcategory');
  const subcategories = amountFilter.category
    ? state.categories[amountFilter.category]?.subcategories || []
    : [...new Set(Object.values(state.categories).flatMap((category) => category.subcategories))].sort((a, b) => a.localeCompare(b, 'ru'));
  if (!subcategories.includes(amountFilter.subcategory)) amountFilter.subcategory = '';
  subcategorySelect.innerHTML = '<option value="">Все подкатегории</option>' + subcategories
    .map((name) => `<option value="${escapeHTML(name)}">${escapeHTML(name)}</option>`).join('');
  subcategorySelect.value = amountFilter.subcategory;
  subcategorySelect.disabled = subcategories.length === 0;
  syncCustomSelect(subcategorySelect);
  document.querySelector('#clearAmountFilter').hidden = !operationFiltersActive();
}

function renderTransactions(expenses) {
  const filtered = expenses.filter((item) => {
    if (amountFilter.category && item.category !== amountFilter.category) return false;
    if (amountFilter.subcategory && item.subcategory !== amountFilter.subcategory) return false;
    return true;
  });
  const visible = showAllTransactions || groupMode !== 'none' ? filtered : filtered.slice(0, 5);
  const transactionHTML = (item) => {
    const category = state.categories[item.category] || DEFAULT_CATEGORIES.other;
    const detail = [category.name, item.subcategory].filter(Boolean).join(' · ');
    return `<button class="transaction transaction-button" type="button" data-expense-id="${item.id}"><span class="transaction-icon">${category.icon}</span><div><h3>${escapeHTML(item.title || item.subcategory || category.name)}</h3><p>${escapeHTML(detail)} · ${shortDate.format(parseDate(item.date))}</p></div><strong>−${formatMoney(item.amount)}</strong></button>`;
  };
  let content = visible.map(transactionHTML).join('');
  if (groupMode === 'both') {
    const categories = new Map();
    visible.forEach((item) => {
      const category = state.categories[item.category] || DEFAULT_CATEGORIES.other;
      if (!categories.has(item.category)) categories.set(item.category, { label: `${category.icon} ${category.name}`, total: 0, subcategories: new Map() });
      const categoryGroup = categories.get(item.category);
      categoryGroup.total += Number(item.amount);
      const subcategoryKey = item.subcategory || '__none';
      const subcategoryLabel = item.subcategory || 'Без подкатегории';
      if (!categoryGroup.subcategories.has(subcategoryKey)) categoryGroup.subcategories.set(subcategoryKey, { label: subcategoryLabel, total: 0, items: [] });
      const subcategoryGroup = categoryGroup.subcategories.get(subcategoryKey);
      subcategoryGroup.total += Number(item.amount);
      subcategoryGroup.items.push(item);
    });
    content = [...categories.values()].sort((a, b) => b.total - a.total).map((category) => {
      const subcategories = [...category.subcategories.values()].sort((a, b) => b.total - a.total).map((subcategory) => `<div class="transaction-subgroup"><div class="transaction-subgroup-head"><span>${escapeHTML(subcategory.label)}</span><b>${formatMoney(subcategory.total)}</b></div>${subcategory.items.map(transactionHTML).join('')}</div>`).join('');
      return `<section class="transaction-group hierarchical"><div class="transaction-group-head"><span>${escapeHTML(category.label)}</span><b>${formatMoney(category.total)}</b></div>${subcategories}</section>`;
    }).join('');
  } else if (groupMode !== 'none') {
    const groups = new Map();
    visible.forEach((item) => {
      const category = state.categories[item.category] || DEFAULT_CATEGORIES.other;
      const key = groupMode === 'category' ? item.category : `${item.category}::${item.subcategory || '__none'}`;
      const label = groupMode === 'category' ? `${category.icon} ${category.name}` : item.subcategory ? `${category.icon} ${item.subcategory}` : `${category.icon} Без подкатегории`;
      if (!groups.has(key)) groups.set(key, { label, items: [], total: 0 });
      const group = groups.get(key); group.items.push(item); group.total += Number(item.amount);
    });
    content = [...groups.values()].sort((a, b) => b.total - a.total).map((group) => `<section class="transaction-group"><div class="transaction-group-head"><span>${escapeHTML(group.label)}</span><b>${formatMoney(group.total)}</b></div>${group.items.map(transactionHTML).join('')}</section>`).join('');
  }
  document.querySelector('#transactionList').innerHTML = content;
  const filteredTotal = filtered.reduce((sum, item) => sum + Number(item.amount), 0);
  document.querySelector('#operationsSummary').textContent = `${filtered.length} из ${expenses.length} операций · ${formatMoney(filteredTotal)}`;
  const empty = document.querySelector('#emptyState');
  empty.hidden = filtered.length > 0;
  empty.querySelector('h3').textContent = expenses.length && !filtered.length ? 'Ничего не найдено' : 'Пока нет расходов';
  empty.querySelector('p').textContent = expenses.length && !filtered.length ? 'Измените или сбросьте фильтры.' : 'Добавьте первую трату.';
  document.querySelector('#showAll').hidden = filtered.length <= 5 || groupMode !== 'none';
  document.querySelector('#showAll').textContent = showAllTransactions ? 'Скрыть' : 'Все';
}

function renderProjectBudgets() {
  const projects = [];
  Object.entries(state.categories).forEach(([categoryKey, category]) => category.subcategories.forEach((subcategory) => {
    const budget = Number(state.subcategoryBudgets[subcategoryBudgetKey(categoryKey, subcategory)] || 0);
    if (!budget) return;
    const spent = state.expenses.filter((expense) => expense.category === categoryKey && expense.subcategory === subcategory).reduce((sum, expense) => sum + Number(expense.amount), 0);
    projects.push({ category, subcategory, budget, spent });
  }));
  document.querySelector('#projectBudgetList').innerHTML = projects.map((item) => progressCard(item.subcategory, item.category.name, item.spent, item.budget)).join('');
  document.querySelector('#projectBudgetEmpty').hidden = projects.length > 0;
}

function progressCard(title, subtitle, spent, total, extra = '') {
  const remaining = total - spent;
  const percent = total ? spent / total * 100 : 0;
  return `<article class="project-card"><div class="project-card-head"><div><h3>${escapeHTML(title)}</h3><p>${escapeHTML(subtitle)}</p></div><strong>${formatMoney(spent)} / ${formatMoney(total)}</strong></div><div class="project-card-meta"><span>Закрыто ${Math.round(percent)}%</span><span class="${remaining < 0 ? 'over-budget' : ''}">${remaining >= 0 ? `Осталось ${formatMoney(remaining)}` : `Перерасход ${formatMoney(-remaining)}`}</span></div><div class="progress"><span class="${remaining < 0 ? 'over' : ''}" style="width:${Math.min(percent, 100)}%"></span></div>${extra}</article>`;
}

function renderRecurring() {
  document.querySelector('#recurringEmpty').hidden = state.recurring.length > 0;
  document.querySelector('#recurringList').innerHTML = state.recurring.map((item) => `<article class="recurring-item"><div><h3>${escapeHTML(item.name)}</h3><p>${formatMoney(item.amount)} · ${FREQUENCIES[item.frequency]} · след. ${shortDate.format(parseDate(item.nextDate))}</p></div><div class="card-actions"><button type="button" data-toggle-recurring="${item.id}">${item.active ? 'Пауза' : 'Включить'}</button><button class="danger-link" type="button" data-delete-recurring="${item.id}">Удалить</button></div></article>`).join('');
}

function processRecurring() {
  const today = localISO();
  let changed = false;
  state.recurring.forEach((item) => {
    let guard = 0;
    while (item.active && item.nextDate <= today && guard < 120) {
      const generatedKey = `${item.id}:${item.nextDate}`;
      if (!state.expenses.some((expense) => expense.recurringKey === generatedKey)) state.expenses.push({ id: uid(), amount: Number(item.amount), category: item.category, subcategory: item.subcategory || '', title: item.name, date: item.nextDate, createdAt: Date.now(), recurringKey: generatedKey });
      item.nextDate = advanceRecurringDate(item.nextDate, item.frequency);
      guard += 1; changed = true;
    }
  });
  if (changed) saveState();
}

function advanceRecurringDate(value, frequency) {
  const date = parseDate(value);
  if (frequency === 'weekly') date.setDate(date.getDate() + 7);
  else {
    const day = date.getDate();
    const months = frequency === 'quarterly' ? 3 : frequency === 'yearly' ? 12 : 1;
    date.setDate(1);
    date.setMonth(date.getMonth() + months);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(day, lastDay));
  }
  return localISO(date);
}

function fillCategorySelect(select, selected = '') {
  select.innerHTML = Object.entries(state.categories).map(([key, item]) => `<option value="${escapeHTML(key)}">${item.icon} ${escapeHTML(item.name)}</option>`).join('');
  if (selected && state.categories[selected]) select.value = selected;
  syncCustomSelect(select);
}
function fillSubcategorySelect(form, selected = '') {
  const options = state.categories[form.elements.category.value]?.subcategories || [];
  form.elements.subcategory.innerHTML = '<option value="">Без подкатегории</option>' + options.map((name) => `<option value="${escapeHTML(name)}">${escapeHTML(name)}</option>`).join('');
  form.elements.subcategory.disabled = !options.length;
  if (options.includes(selected)) form.elements.subcategory.value = selected;
  syncCustomSelect(form.elements.subcategory);
}
function openExpenseDialog(expense = null) {
  const form = document.querySelector('#expenseForm'); form.reset(); editingExpenseId = expense?.id || null;
  fillCategorySelect(form.elements.category, expense?.category); fillSubcategorySelect(form, expense?.subcategory);
  form.elements.amount.value = expense?.amount || '';
  form.elements.title.value = expense?.title || '';
  form.elements.date.value = expense?.date || (periodMode === 'month' && !isCurrentMonth(selectedPeriod) ? localISO(new Date(selectedPeriod.getFullYear(), selectedPeriod.getMonth(), 1)) : localISO());
  document.querySelector('#expenseDialogTitle').textContent = expense ? 'Редактировать расход' : 'Добавить расход';
  document.querySelector('#deleteExpense').hidden = !expense;
  document.querySelector('#expenseDialog').showModal();
}

function renderCategoryManager() {
  const entries = Object.entries(state.categories);
  document.querySelector('#categoryTree').innerHTML = entries.map(([key, category]) => `<div class="category-tree-item"><div class="category-tree-title"><i style="background:${category.color}"></i><span>${category.icon}</span><strong>${escapeHTML(category.name)}</strong><button class="mini-edit" data-edit-category="${key}" type="button">✎</button>${key !== 'other' ? `<button class="mini-delete" data-delete-category="${key}" type="button">×</button>` : ''}</div><div class="subcategory-chips">${category.subcategories.length ? category.subcategories.map((name, index) => `<span>${escapeHTML(name)}${state.subcategoryBudgets[subcategoryBudgetKey(key, name)] ? ` · ${formatMoney(state.subcategoryBudgets[subcategoryBudgetKey(key, name)])}` : ''}<button class="mini-edit" data-edit-category="${key}" data-edit-subcategory="${index}" type="button">✎</button><button class="mini-delete" data-delete-category="${key}" data-delete-subcategory="${index}" type="button">×</button></span>`).join('') : '<span>Нет подкатегорий</span>'}</div><button class="add-subcategory" data-add-subcategory="${key}" type="button">＋ Добавить подкатегорию</button></div>`).join('');
  document.querySelector('#categoryForm [name="parent"]').innerHTML = '<option value="">Нет — основная категория</option>' + entries.map(([key, item]) => `<option value="${key}">${item.icon} ${escapeHTML(item.name)}</option>`).join('');
  syncCustomSelect(document.querySelector('#categoryForm [name="parent"]'));
}

function resetCategoryForm() { const form = document.querySelector('#categoryForm'); categoryEdit = null; form.reset(); form.elements.parent.disabled = false; syncCustomSelect(form.elements.parent); document.querySelector('#subcategoryBudgetLabel').hidden = true; document.querySelector('#categoryFormTitle').textContent = 'Добавить категорию'; document.querySelector('#saveCategoryButton').textContent = 'Добавить'; document.querySelector('#cancelCategoryEdit').hidden = true; }
function startCategoryEdit(key, index = null) { const form = document.querySelector('#categoryForm'); const category = state.categories[key]; categoryEdit = { key, index }; form.elements.name.value = index === null ? category.name : category.subcategories[index]; form.elements.parent.value = index === null ? '' : key; form.elements.parent.disabled = true; syncCustomSelect(form.elements.parent); form.elements.subcategoryBudget.value = index === null ? '' : state.subcategoryBudgets[subcategoryBudgetKey(key, category.subcategories[index])] || ''; document.querySelector('#subcategoryBudgetLabel').hidden = index === null; document.querySelector('#categoryFormTitle').textContent = index === null ? 'Редактировать категорию' : 'Редактировать подкатегорию'; document.querySelector('#saveCategoryButton').textContent = 'Сохранить'; document.querySelector('#cancelCategoryEdit').hidden = false; form.elements.name.focus(); }
function startSubcategoryCreate(key) { resetCategoryForm(); const form = document.querySelector('#categoryForm'); form.elements.parent.value = key; syncCustomSelect(form.elements.parent); document.querySelector('#subcategoryBudgetLabel').hidden = false; document.querySelector('#categoryFormTitle').textContent = `Новая подкатегория для «${state.categories[key].name}»`; form.elements.name.focus(); }
function categoryId(name) { return `${name.toLocaleLowerCase('ru-RU').replace(/[^a-zа-яё0-9]+/gi, '-').replace(/^-|-$/g, '') || 'category'}-${Date.now().toString(36)}`; }

function deleteCategory(key) {
  if (key === 'other' || !confirm(`Удалить категорию «${state.categories[key].name}»? Расходы будут перенесены в «Другое».`)) return;
  state.expenses.forEach((item) => { if (item.category === key) { item.category = 'other'; item.subcategory = ''; } });
  state.recurring.forEach((item) => { if (item.category === key) { item.category = 'other'; item.subcategory = ''; } });
  state.categories[key].subcategories.forEach((name) => delete state.subcategoryBudgets[subcategoryBudgetKey(key, name)]);
  delete state.categories[key]; saveState(); renderCategoryManager(); render();
}
function deleteSubcategory(key, index) {
  const name = state.categories[key].subcategories[index];
  if (!confirm(`Удалить подкатегорию «${name}»? Связанные расходы останутся без подкатегории.`)) return;
  state.expenses.forEach((item) => { if (item.category === key && item.subcategory === name) item.subcategory = ''; });
  state.recurring.forEach((item) => { if (item.category === key && item.subcategory === name) item.subcategory = ''; });
  delete state.subcategoryBudgets[subcategoryBudgetKey(key, name)]; state.categories[key].subcategories.splice(index, 1); saveState(); renderCategoryManager(); render();
}

function exportExcel() {
  if (!window.XLSX) return toast('Модуль Excel не загрузился');
  const expenses = getPeriodExpenses();
  const operations = expenses.map((item) => ({ Дата: item.date, Сумма: Number(item.amount), Категория: state.categories[item.category]?.name || 'Другое', Подкатегория: item.subcategory || '', Описание: item.title || '' }));
  const total = expenses.reduce((sum, item) => sum + Number(item.amount), 0);
  const summary = [{ Период: periodMode === 'day' ? localISO(selectedPeriod) : periodMode === 'month' ? monthLabel.format(selectedPeriod) : yearKey(selectedPeriod), 'Общие расходы': total, Операций: expenses.length, Бюджет: getPeriodBudget(), Остаток: getPeriodBudget() - total }];
  const projects = []; Object.entries(state.categories).forEach(([key, category]) => category.subcategories.forEach((name) => { const budget = Number(state.subcategoryBudgets[subcategoryBudgetKey(key, name)] || 0); if (budget) { const spent = state.expenses.filter((item) => item.category === key && item.subcategory === name).reduce((sum, item) => sum + Number(item.amount), 0); projects.push({ Категория: category.name, Проект: name, Бюджет: budget, Потрачено: spent, Осталось: budget - spent }); } }));
  const recurring = state.recurring.map((item) => ({ Название: item.name, Сумма: Number(item.amount), Периодичность: FREQUENCIES[item.frequency], 'Следующая дата': item.nextDate, Статус: item.active ? 'Активен' : 'Приостановлен' }));
  const book = XLSX.utils.book_new();
  [['Операции', operations], ['Итоги', summary], ['Целевые бюджеты', projects], ['Регулярные платежи', recurring]].forEach(([name, rows]) => { const sheet = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Информация: 'Нет данных' }]); sheet['!autofilter'] = { ref: sheet['!ref'] }; XLSX.utils.book_append_sheet(book, sheet, name); });
  const suffix = periodMode === 'day' ? localISO(selectedPeriod) : periodMode === 'month' ? monthKey(selectedPeriod) : yearKey(selectedPeriod); XLSX.writeFile(book, `Мои_финансы_${suffix}.xlsx`); toast('Excel-файл сформирован');
}

function toast(message) { const element = document.querySelector('#toast'); element.textContent = message; element.classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => element.classList.remove('show'), 2200); }
function isCurrentMonth(date) { const now = new Date(); return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth(); }
function setupTelegram() { const tg = window.Telegram?.WebApp; if (!tg) return; tg.ready(); tg.expand(); const user = tg.initDataUnsafe?.user; if (user?.first_name) document.querySelector('#greeting').textContent = `Привет, ${user.first_name}`; }

document.querySelectorAll('[data-period-mode]').forEach((button) => button.addEventListener('click', () => {
  const nextMode = button.dataset.periodMode;
  const previousMode = periodMode;
  if (nextMode === 'day' && previousMode !== 'day') selectRelevantDay(previousMode);
  periodMode = nextMode;
  document.querySelectorAll('[data-period-mode]').forEach((item) => item.classList.toggle('active', item === button));
  render();
}));
document.querySelector('#prevPeriod').addEventListener('click', () => { if (periodMode === 'day') selectedPeriod.setDate(selectedPeriod.getDate() - 1); else if (periodMode === 'month') selectedPeriod.setMonth(selectedPeriod.getMonth() - 1); else selectedPeriod.setFullYear(selectedPeriod.getFullYear() - 1); render(); });
document.querySelector('#nextPeriod').addEventListener('click', () => { if (periodMode === 'day') selectedPeriod.setDate(selectedPeriod.getDate() + 1); else if (periodMode === 'month') selectedPeriod.setMonth(selectedPeriod.getMonth() + 1); else selectedPeriod.setFullYear(selectedPeriod.getFullYear() + 1); render(); });
document.querySelector('#currentPeriod').addEventListener('click', () => { selectedPeriod = new Date(); render(); });
document.querySelector('#periodPicker').addEventListener('click', () => {
  const form = document.querySelector('#periodForm');
  form.elements.day.value = localISO(selectedPeriod);
  form.elements.month.value = monthKey(selectedPeriod);
  form.elements.year.value = selectedPeriod.getFullYear();
  document.querySelector('#periodDayLabel').hidden = periodMode !== 'day';
  document.querySelector('#periodMonthLabel').hidden = periodMode !== 'month';
  document.querySelector('#periodYearLabel').hidden = periodMode !== 'year';
  document.querySelector('#periodDialog').showModal();
});
document.querySelector('#periodForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (periodMode === 'day' && form.elements.day.value) selectedPeriod = parseDate(form.elements.day.value);
  if (periodMode === 'month' && form.elements.month.value) selectedPeriod = new Date(`${form.elements.month.value}-01T12:00:00`);
  if (periodMode === 'year' && form.elements.year.value) selectedPeriod = new Date(Number(form.elements.year.value), 0, 1);
  document.querySelector('#periodDialog').close();
  render();
});
document.querySelector('#addExpense').addEventListener('click', () => openExpenseDialog());
document.querySelector('#expenseForm [name="category"]').addEventListener('change', (event) => fillSubcategorySelect(event.currentTarget.form));
document.querySelector('#expenseForm').addEventListener('submit', (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); const values = { amount: Number(data.get('amount')), category: data.get('category'), subcategory: data.get('subcategory') || '', title: String(data.get('title')).trim(), date: data.get('date') }; if (editingExpenseId) Object.assign(state.expenses.find((item) => item.id === editingExpenseId), values); else state.expenses.push({ id: uid(), ...values, createdAt: Date.now() }); saveState(); document.querySelector('#expenseDialog').close(); selectedPeriod = parseDate(values.date); if (periodMode !== 'day') selectedPeriod.setDate(1); render(); toast(editingExpenseId ? 'Расход обновлён' : 'Расход добавлен'); editingExpenseId = null; });
document.querySelector('#transactionList').addEventListener('click', (event) => { const button = event.target.closest('[data-expense-id]'); if (button) openExpenseDialog(state.expenses.find((item) => item.id === button.dataset.expenseId)); });
document.querySelector('#deleteExpense').addEventListener('click', () => { const item = state.expenses.find((entry) => entry.id === editingExpenseId); if (!item || !confirm(`Удалить расход на ${formatMoney(item.amount)}?`)) return; state.expenses = state.expenses.filter((entry) => entry.id !== editingExpenseId); saveState(); document.querySelector('#expenseDialog').close(); editingExpenseId = null; render(); toast('Расход удалён'); });

document.querySelector('#editBudget').addEventListener('click', () => { document.querySelector('#budgetDialogTitle').textContent = periodMode === 'day' ? 'Дневной бюджет' : periodMode === 'month' ? 'Месячный бюджет' : 'Годовой бюджет'; document.querySelector('#budgetForm').elements.budget.value = getPeriodBudget() || ''; document.querySelector('#budgetDialog').showModal(); });
document.querySelector('#budgetForm').addEventListener('submit', (event) => { event.preventDefault(); const value = Number(new FormData(event.currentTarget).get('budget')); if (periodMode === 'day') state.dayBudgets[localISO(selectedPeriod)] = value; else if (periodMode === 'month') state.budgets[monthKey(selectedPeriod)] = value; else state.yearBudgets[yearKey(selectedPeriod)] = value; saveState(); document.querySelector('#budgetDialog').close(); render(); toast('Бюджет сохранён'); });

function openCategoryDialog() { resetCategoryForm(); renderCategoryManager(); document.querySelector('#categoryDialog').showModal(); }
document.querySelector('#manageCategories').addEventListener('click', openCategoryDialog);
document.querySelector('#categoryTree').addEventListener('click', (event) => { const add = event.target.closest('[data-add-subcategory]'); if (add) return startSubcategoryCreate(add.dataset.addSubcategory); const removeSub = event.target.closest('[data-delete-subcategory]'); if (removeSub) return deleteSubcategory(removeSub.dataset.deleteCategory, Number(removeSub.dataset.deleteSubcategory)); const remove = event.target.closest('[data-delete-category]'); if (remove) return deleteCategory(remove.dataset.deleteCategory); const edit = event.target.closest('[data-edit-category]'); if (edit) startCategoryEdit(edit.dataset.editCategory, edit.hasAttribute('data-edit-subcategory') ? Number(edit.dataset.editSubcategory) : null); });
document.querySelector('#categoryForm [name="parent"]').addEventListener('change', (event) => { document.querySelector('#subcategoryBudgetLabel').hidden = !event.target.value; });
document.querySelector('#cancelCategoryEdit').addEventListener('click', resetCategoryForm);
document.querySelector('#categoryForm').addEventListener('submit', (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); const name = String(data.get('name')).trim(); const budget = Number(data.get('subcategoryBudget') || 0); if (!name) return; if (categoryEdit) { const { key, index } = categoryEdit; if (index === null) state.categories[key].name = name; else { const old = state.categories[key].subcategories[index]; state.categories[key].subcategories[index] = name; const oldKey = subcategoryBudgetKey(key, old); delete state.subcategoryBudgets[oldKey]; if (budget) state.subcategoryBudgets[subcategoryBudgetKey(key, name)] = budget; state.expenses.forEach((item) => { if (item.category === key && item.subcategory === old) item.subcategory = name; }); state.recurring.forEach((item) => { if (item.category === key && item.subcategory === old) item.subcategory = name; }); } } else { const parent = data.get('parent'); if (parent) { if (state.categories[parent].subcategories.some((item) => item.toLowerCase() === name.toLowerCase())) return toast('Такая подкатегория уже есть'); state.categories[parent].subcategories.push(name); if (budget) state.subcategoryBudgets[subcategoryBudgetKey(parent, name)] = budget; } else { const key = categoryId(name); state.categories[key] = { name, icon: '●', color: CATEGORY_COLORS[Object.keys(state.categories).length % CATEGORY_COLORS.length], subcategories: [] }; } } saveState(); resetCategoryForm(); renderCategoryManager(); render(); toast('Категории обновлены'); });

document.querySelector('#addRecurring').addEventListener('click', () => { const form = document.querySelector('#recurringForm'); form.reset(); fillCategorySelect(form.elements.category); fillSubcategorySelect(form); syncCustomSelect(form.elements.frequency); form.elements.nextDate.value = localISO(); document.querySelector('#recurringDialog').showModal(); });
document.querySelector('#recurringForm [name="category"]').addEventListener('change', (event) => fillSubcategorySelect(event.currentTarget.form));
document.querySelector('#recurringForm').addEventListener('submit', (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); state.recurring.push({ id: uid(), name: String(data.get('name')).trim(), amount: Number(data.get('amount')), category: data.get('category'), subcategory: data.get('subcategory') || '', frequency: data.get('frequency'), nextDate: data.get('nextDate'), active: true }); processRecurring(); saveState(); document.querySelector('#recurringDialog').close(); render(); toast('Регулярный платёж создан'); });
document.querySelector('#recurringList').addEventListener('click', (event) => { const toggle = event.target.closest('[data-toggle-recurring]'); if (toggle) { const item = state.recurring.find((entry) => entry.id === toggle.dataset.toggleRecurring); item.active = !item.active; processRecurring(); saveState(); render(); return; } const remove = event.target.closest('[data-delete-recurring]'); if (remove && confirm('Удалить шаблон регулярного платежа? Созданные расходы сохранятся.')) { state.recurring = state.recurring.filter((item) => item.id !== remove.dataset.deleteRecurring); saveState(); render(); } });

document.querySelector('#filterCategory').addEventListener('change', (event) => {
  amountFilter.category = event.target.value;
  amountFilter.subcategory = '';
  showAllTransactions = false;
  renderOperationFilters();
  renderTransactions(getPeriodExpenses());
});
document.querySelector('#filterSubcategory').addEventListener('change', (event) => {
  amountFilter.subcategory = event.target.value;
  showAllTransactions = false;
  document.querySelector('#clearAmountFilter').hidden = !operationFiltersActive();
  renderTransactions(getPeriodExpenses());
});
document.querySelector('#clearAmountFilter').addEventListener('click', () => { amountFilter = { category: '', subcategory: '' }; renderOperationFilters(); renderTransactions(getPeriodExpenses()); });
document.querySelectorAll('[data-group-mode]').forEach((button) => button.addEventListener('click', () => {
  groupMode = button.dataset.groupMode;
  document.querySelectorAll('[data-group-mode]').forEach((item) => item.classList.toggle('active', item === button));
  renderTransactions(getPeriodExpenses());
}));
document.querySelector('#showAll').addEventListener('click', () => { showAllTransactions = !showAllTransactions; renderTransactions(getPeriodExpenses()); });
document.querySelector('#exportExcel').addEventListener('click', exportExcel);
document.querySelectorAll('[data-nav-page]').forEach((button) => button.addEventListener('click', () => {
  const page = button.dataset.navPage;
  document.querySelectorAll('[data-nav-page]').forEach((item) => item.classList.toggle('active', item === button));
  document.querySelectorAll('[data-page]').forEach((item) => item.classList.toggle('active', item.dataset.page === page));
}));
document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => button.closest('dialog').close()));
document.addEventListener('click', (event) => {
  if (event.target.closest('.custom-select') || event.target.closest('.custom-select-menu')) return;
  closeCustomSelects();
});
window.addEventListener('resize', () => document.querySelectorAll('.custom-select.open').forEach(positionCustomSelect));
document.addEventListener('scroll', () => document.querySelectorAll('.custom-select.open').forEach(positionCustomSelect), true);

enhanceSelects(); processRecurring(); setupTelegram(); render();
