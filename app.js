/* ============================================================
   EXPENSE & BUDGET VISUALIZER — app.js
   Vanilla JS | LocalStorage | Chart.js 4
   ============================================================ */

'use strict';

// ── Constants ────────────────────────────────────────────────
const STORAGE_KEY = 'budget_tracker_transactions';

const CATEGORY_META = {
  Food:      { icon: '🍔', color: '#f97316' },
  Transport: { icon: '🚌', color: '#3b82f6' },
  Fun:       { icon: '🎉', color: '#a855f7' },
};

// ── DOM References ───────────────────────────────────────────
const form            = document.getElementById('transactionForm');
const inputName       = document.getElementById('itemName');
const inputAmount     = document.getElementById('amount');
const inputCategory   = document.getElementById('category');
const errorName       = document.getElementById('nameError');
const errorAmount     = document.getElementById('amountError');
const errorCategory   = document.getElementById('categoryError');
const totalBalanceEl  = document.getElementById('totalBalance');
const transactionList = document.getElementById('transactionList');
const listEmpty       = document.getElementById('listEmpty');
const chartEmpty      = document.getElementById('chartEmpty');
const chartCanvas     = document.getElementById('spendingChart');
const sortSelect      = document.getElementById('sortSelect');
const darkModeToggle  = document.getElementById('darkModeToggle');

// ── State ────────────────────────────────────────────────────
let transactions = loadTransactions();
let spendingChart = null;

// ── Dark Mode ────────────────────────────────────────────────
function initDarkMode() {
  if (localStorage.getItem('dark_mode') === 'true') {
    document.body.classList.add('dark');
    darkModeToggle.textContent = '☀️ Light Mode';
  }
}

darkModeToggle.addEventListener('click', () => {
  const isDark = document.body.classList.toggle('dark');
  darkModeToggle.textContent = isDark ? '☀️ Light Mode' : '🌙 Dark Mode';
  localStorage.setItem('dark_mode', isDark);
});

// ── LocalStorage helpers ─────────────────────────────────────

/**
 * Load transactions array from LocalStorage.
 * @returns {Array<{id: string, name: string, amount: number, category: string}>}
 */
function loadTransactions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * Persist current transactions to LocalStorage.
 */
function saveTransactions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

// ── Validation ───────────────────────────────────────────────

/**
 * Validate form inputs. Shows inline error messages.
 * @returns {boolean} true when all fields are valid.
 */
function validateForm() {
  let valid = true;

  const name     = inputName.value.trim();
  const amount   = parseFloat(inputAmount.value);
  const category = inputCategory.value;

  // Name
  if (!name) {
    showError(inputName, errorName);
    valid = false;
  } else {
    clearError(inputName, errorName);
  }

  // Amount
  if (!inputAmount.value.trim() || isNaN(amount) || amount <= 0) {
    showError(inputAmount, errorAmount);
    valid = false;
  } else {
    clearError(inputAmount, errorAmount);
  }

  // Category
  if (!category) {
    showError(inputCategory, errorCategory);
    valid = false;
  } else {
    clearError(inputCategory, errorCategory);
  }

  return valid;
}

function showError(input, msgEl) {
  input.classList.add('is-invalid');
  msgEl.classList.add('visible');
}

function clearError(input, msgEl) {
  input.classList.remove('is-invalid');
  msgEl.classList.remove('visible');
}

// ── CRUD ─────────────────────────────────────────────────────

/**
 * Add a new transaction to state and persist.
 * @param {string} name
 * @param {number} amount
 * @param {string} category
 */
function addTransaction(name, amount, category) {
  const tx = {
    id:       crypto.randomUUID(),
    name,
    amount,
    category,
    date:     new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  };
  transactions.unshift(tx); // newest first
  saveTransactions();
}

/**
 * Delete a transaction by id from state and persist.
 * @param {string} id
 */
function deleteTransaction(id) {
  transactions = transactions.filter(tx => tx.id !== id);
  saveTransactions();
}

// ── Rendering ────────────────────────────────────────────────

/**
 * Re-render the full UI (balance + list + chart).
 */
function render() {
  renderBalance();
  renderList();
  renderChart();
}

/**
 * Calculate and display total balance.
 */
function renderBalance() {
  const total = transactions.reduce((sum, tx) => sum + tx.amount, 0);
  totalBalanceEl.textContent = formatCurrency(total);
}

/**
 * Rebuild the transaction list DOM.
 */
function renderList() {
  transactionList.innerHTML = '';

  if (transactions.length === 0) {
    listEmpty.style.display = 'block';
    return;
  }

  listEmpty.style.display = 'none';

  // Sort
  const sort = sortSelect.value;
  const sorted = [...transactions];
  if (sort === 'highest') sorted.sort((a, b) => b.amount - a.amount);
  else if (sort === 'lowest') sorted.sort((a, b) => a.amount - b.amount);
  // 'newest' = default insertion order (unshift keeps newest first)

  sorted.forEach(tx => {
    const meta = CATEGORY_META[tx.category] || { icon: '💸', color: '#64748b' };
    const isOver = tx.amount > 100;
    const li = document.createElement('li');
    li.className = 'transaction-item';
    li.dataset.category = tx.category;
    li.innerHTML = `
      <span class="item-icon" aria-hidden="true">${meta.icon}</span>
      <div class="item-info">
        <p class="item-name" title="${escapeHtml(tx.name)}">${escapeHtml(tx.name)}</p>
        <p class="item-category">${escapeHtml(tx.category)} · ${tx.date}</p>
      </div>
      <span class="item-amount${isOver ? ' over-limit' : ''}">${formatCurrency(tx.amount)}</span>
      <button
        class="btn-delete"
        aria-label="Delete ${escapeHtml(tx.name)}"
        data-id="${tx.id}"
      >✕</button>
    `;
    transactionList.appendChild(li);
  });
}

/**
 * Build or update the Chart.js pie chart.
 */
function renderChart() {
  // Tally amounts per category
  const totals = { Food: 0, Transport: 0, Fun: 0 };
  transactions.forEach(tx => {
    if (totals[tx.category] !== undefined) {
      totals[tx.category] += tx.amount;
    }
  });

  const labels  = Object.keys(totals).filter(k => totals[k] > 0);
  const data    = labels.map(k => totals[k]);
  const colors  = labels.map(k => CATEGORY_META[k].color);

  const hasData = data.length > 0;
  chartEmpty.style.display = hasData ? 'none' : 'block';

  if (!hasData) {
    if (spendingChart) {
      spendingChart.destroy();
      spendingChart = null;
    }
    return;
  }

  if (spendingChart) {
    // Update existing chart data
    spendingChart.data.labels           = labels;
    spendingChart.data.datasets[0].data = data;
    spendingChart.data.datasets[0].backgroundColor = colors;
    spendingChart.update();
  } else {
    // Create fresh chart
    spendingChart = new Chart(chartCanvas, {
      type: 'pie',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor:   colors,
          borderColor:       '#ffffff',
          borderWidth:       3,
          hoverOffset:       10,
        }],
      },
      options: {
        responsive: true,
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              padding:   16,
              font:      { size: 13, weight: '600' },
              color:     '#1e293b',
              usePointStyle: true,
              pointStyleWidth: 10,
            },
          },
          tooltip: {
            callbacks: {
              label: ctx => {
                const val   = ctx.parsed;
                const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                const pct   = ((val / total) * 100).toFixed(1);
                return `  ${formatCurrency(val)} (${pct}%)`;
              },
            },
          },
        },
      },
    });
  }
}

// ── Utilities ────────────────────────────────────────────────

/**
 * Format a number as USD currency string.
 * @param {number} value
 * @returns {string}
 */
function formatCurrency(value) {
  return new Intl.NumberFormat('en-US', {
    style:    'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(value);
}

/**
 * Escape HTML special characters to prevent XSS.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ── Event Listeners ──────────────────────────────────────────

// Form submit — add transaction
form.addEventListener('submit', e => {
  e.preventDefault();

  if (!validateForm()) return;

  const name     = inputName.value.trim();
  const amount   = parseFloat(parseFloat(inputAmount.value).toFixed(2));
  const category = inputCategory.value;

  addTransaction(name, amount, category);
  render();

  // Reset form
  form.reset();
  clearError(inputName,     errorName);
  clearError(inputAmount,   errorAmount);
  clearError(inputCategory, errorCategory);

  // Scroll list into view on mobile after adding
  transactionList.scrollTo({ top: 0, behavior: 'smooth' });
});

// Clear field errors on input so user gets instant feedback
inputName.addEventListener('input',   () => clearError(inputName,     errorName));
inputAmount.addEventListener('input', () => clearError(inputAmount,   errorAmount));
inputCategory.addEventListener('change', () => clearError(inputCategory, errorCategory));

// Delete via event delegation on the list
transactionList.addEventListener('click', e => {
  const btn = e.target.closest('.btn-delete');
  if (!btn) return;
  const id = btn.dataset.id;
  deleteTransaction(id);
  render();
});

// Sort dropdown re-renders list
sortSelect.addEventListener('change', renderList);

// ── Init ─────────────────────────────────────────────────────
initDarkMode();
render();
