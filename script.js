let collections = [];
let accountData = new Map(); // accNo -> { partyName, type, lastAmount, totalCount, totalAmount, lastDate }
let withdrawals = {}; // monthKey -> { accNo_type -> boolean }

// DOM Elements
const form = document.getElementById('collectionForm');
const editEntryId = document.getElementById('editEntryId');
const submitBtn = document.getElementById('submitBtn');
const cancelEditBtn = document.getElementById('cancelEditBtn');

const entryType = document.getElementById('entryType');
const entryDate = document.getElementById('entryDate');
const accNo = document.getElementById('accNo');
const partyName = document.getElementById('partyName');
const amount = document.getElementById('amount');
const commissionHint = document.getElementById('commissionHint');

const accSuggestions = document.getElementById('accSuggestions');
const partySuggestions = document.getElementById('partySuggestions');

const recentListBody = document.getElementById('recentListBody');
const historyListBody = document.getElementById('historyListBody');
const searchHistory = document.getElementById('searchHistory');
const emptyHistoryState = document.getElementById('emptyHistoryState');

// Report Elements
const reportPeriod = document.getElementById('reportPeriod');
const partySummaryBody = document.getElementById('partySummaryBody');

// Ledger Elements
const ledgerAccNo = document.getElementById('ledgerAccNo');
const ledgerPartyName = document.getElementById('ledgerPartyName');
const ledgerAccSuggestions = document.getElementById('ledgerAccSuggestions');
const ledgerPartySuggestions = document.getElementById('ledgerPartySuggestions');
const ledgerContent = document.getElementById('ledgerContent');
const ledgerEmptyState = document.getElementById('ledgerEmptyState');
const ledgerTableBody = document.getElementById('ledgerTableBody');
const clearLedgerBtn = document.getElementById('clearLedgerBtn');

// Navigation
const navTabs = document.querySelectorAll('.nav-links li, .bottom-nav .nav-item');
const tabPanes = document.querySelectorAll('.tab-pane');

// Initialization
document.addEventListener('DOMContentLoaded', () => {
    // Set default date
    entryDate.valueAsDate = new Date();
    
    // Load Data
    loadData();
    updateDashboard();
    renderRecentList();
    renderHistoryList();
    if(document.getElementById('reports').classList.contains('active')) {
        updateReports('currentMonth');
    }

    // Event Listeners
    setupNavigation();
    setupLedger();
    setupDatabase();
    setupForm();
    setupSearch();
    setupExport();
    setupAutocomplete();
    setupInputCapitalization();
    
    // Reports listeners
    const now = new Date();
    reportPeriod.addEventListener('change', (e) => updateReports(e.target.value));
    document.getElementById('reportDateFrom').addEventListener('change', () => updateReports('custom'));
    document.getElementById('reportDateTo').addEventListener('change', () => updateReports('custom'));
    document.getElementById('reportMonth').addEventListener('change', () => updateReports('selectMonth'));
    
    // Set custom date defaults (First and Last of current month)
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    document.getElementById('reportDateFrom').value = firstDay.toISOString().split('T')[0];
    document.getElementById('reportDateTo').value = lastDay.toISOString().split('T')[0];
    
    // Set month picker default
    document.getElementById('reportMonth').value = now.toISOString().substring(0, 7);
    
    // Make prominently displayed range interactive
    document.getElementById('reportRangeDisplay').addEventListener('click', () => {
        reportPeriod.value = 'custom';
        reportPeriod.dispatchEvent(new Event('change'));
        
        setTimeout(() => {
            const fromInput = document.getElementById('reportDateFrom');
            fromInput.focus();
            if (typeof fromInput.showPicker === 'function') {
                try { fromInput.showPicker(); } catch(e) { console.error(e); }
            }
        }, 100);
    });
    
    // Update hint on load
    updateCommissionHint();
});

// Commission calculation removed from entry form as per user request
function updateCommissionHint() {
    commissionHint.innerHTML = '';
}

// --- Data Management ---
function loadData() {
    const storedData = localStorage.getItem('dailyCollections');
    const storedWithdrawals = localStorage.getItem('dailyWithdrawals');
    
    accountData.clear();
    withdrawals = storedWithdrawals ? JSON.parse(storedWithdrawals) : {};
    
    if (storedData) {
        const rawCollections = JSON.parse(storedData);
        collections = rawCollections.map(item => {
            if (!item.id) item.id = Date.now() + Math.random();
            item.amount = parseFloat(item.amount) || 0;
            return item;
        });

        const reversed = [...collections].reverse(); 
        reversed.forEach(item => {
            if (item.accNo && item.party) {
                const existing = accountData.get(item.accNo) || { totalCount: 0, totalAmount: 0 };
                accountData.set(item.accNo, {
                    partyName: item.party,
                    type: item.type || 'daily', 
                    lastAmount: item.amount,
                    lastDate: item.date,
                    totalCount: existing.totalCount + 1,
                    totalAmount: existing.totalAmount + item.amount
                });
            }
        });
    }
}

function saveData() {
    localStorage.setItem('dailyCollections', JSON.stringify(collections));
    localStorage.setItem('dailyWithdrawals', JSON.stringify(withdrawals));
}

function addCollection(data) {
    if (data.id && data.isEdit) {
        // Update existing (loose comparison for ID)
        const index = collections.findIndex(item => item.id == data.id);
        if (index !== -1) {
            delete data.isEdit;
            collections[index] = data;
        }
    } else {
        // Add new (with first-letter capitalization)
        collections.unshift({
            id: Date.now(),
            ...data,
            party: capitalizeFirst(data.party),
            remarks: capitalizeFirst(data.remarks)
        });
    }
    
    saveData();
    loadData(); 
    updateDashboard();
    renderRecentList();
    renderHistoryList();
    
    if(document.getElementById('reports').classList.contains('active')) {
        updateReports(reportPeriod.value);
    }
}

function editEntry(id) {
    const entry = collections.find(item => item.id === id);
    if (!entry) return;

    // Populate form
    editEntryId.value = entry.id;
    entryType.value = entry.type || 'daily';
    entryDate.value = entry.date;
    accNo.value = entry.accNo;
    partyName.value = entry.party;
    amount.value = entry.amount;

    // Update UI
    submitBtn.innerHTML = '<i class="fa-solid fa-save"></i> Update Collection';
    cancelEditBtn.classList.remove('hidden');
    updateCommissionHint();

    // Switch to Add Tab
    switchTab('add');
    accNo.focus();
}

function cancelEdit() {
    editEntryId.value = '';
    
    const currentDate = entryDate.value;
    const currentType = entryType.value;
    form.reset();
    entryDate.value = currentDate;
    entryType.value = currentType;
    
    submitBtn.innerHTML = '<i class="fa-solid fa-check"></i> Save Collection';
    cancelEditBtn.classList.add('hidden');
    updateCommissionHint();
}

function deleteCollection(id) {
    if (confirm('Are you sure you want to delete this entry?')) {
        collections = collections.filter(item => item.id != id);
        
        // If we are currently editing the deleted item, cancel the edit
        if (editEntryId.value == id) {
            cancelEdit();
        }

        saveData();
        loadData();
        updateDashboard();
        renderRecentList();
        renderHistoryList();
        
        if(document.getElementById('reports').classList.contains('active')) {
            updateReports(reportPeriod.value);
        }
        
        showToast('Entry deleted.');
    }
}

// --- Navigation ---
function setupNavigation() {
    // Re-select to ensure dynamic/late-loaded nav-items are captured
    const allNavItems = document.querySelectorAll('.nav-links li, .bottom-nav .nav-item');
    allNavItems.forEach(tab => {
        tab.addEventListener('click', (e) => {
            const target = tab.getAttribute('data-tab');
            if (target) {
                switchTab(target);
            }
        });
    });
}

function setupLedger() {
    clearLedgerBtn.addEventListener('click', () => {
        ledgerAccNo.value = '';
        ledgerPartyName.value = '';
        ledgerContent.classList.add('hidden');
        ledgerEmptyState.classList.remove('hidden');
    });

    ledgerAccNo.addEventListener('input', () => {
        const val = ledgerAccNo.value.trim().toLowerCase();
        ledgerAccSuggestions.innerHTML = '';
        if (!val) return ledgerAccSuggestions.classList.add('hidden');

        const matches = Array.from(accountData.keys()).filter(key => key.toLowerCase().includes(val));
        if (matches.length > 0) {
            matches.forEach(match => {
                const li = document.createElement('li');
                li.textContent = `${match} - ${accountData.get(match).partyName}`;
                li.addEventListener('click', () => {
                    ledgerAccNo.value = match;
                    ledgerAccSuggestions.classList.add('hidden');
                    renderLedger(match);
                });
                ledgerAccSuggestions.appendChild(li);
            });
            ledgerAccSuggestions.classList.remove('hidden');
        } else {
            ledgerAccSuggestions.classList.add('hidden');
        }
    });

    ledgerPartyName.addEventListener('input', () => {
        const val = ledgerPartyName.value.trim().toLowerCase();
        ledgerPartySuggestions.innerHTML = '';
        if (!val) return ledgerPartySuggestions.classList.add('hidden');

        const uniqueParties = Array.from(accountData.entries())
            .filter(([acc, data]) => data.partyName.toLowerCase().includes(val));

        if (uniqueParties.length > 0) {
            uniqueParties.forEach(([acc, data]) => {
                const li = document.createElement('li');
                li.textContent = `${data.partyName} (#${acc})`;
                li.addEventListener('click', () => {
                    ledgerPartyName.value = data.partyName;
                    ledgerAccNo.value = acc;
                    ledgerPartySuggestions.classList.add('hidden');
                    renderLedger(acc);
                });
                ledgerPartySuggestions.appendChild(li);
            });
            ledgerPartySuggestions.classList.remove('hidden');
        } else {
            ledgerPartySuggestions.classList.add('hidden');
        }
    });
}

function renderLedger(acc) {
    let ledgerEntries = collections.filter(item => item.accNo === acc).map(item => ({
        ...item,
        isDebit: false,
        displayName: item.type === 'loan' ? 'Loan Collection' : 'Daily Collection'
    }));

    const data = accountData.get(acc);
    if (!data) {
        ledgerContent.classList.add('hidden');
        ledgerEmptyState.classList.remove('hidden');
        return;
    }

    // Add Withdrawals as Debits
    Object.keys(withdrawals).forEach(monthKey => {
        const key = `${acc}_${data.type}`;
        if (withdrawals[monthKey] && withdrawals[monthKey][key]) {
            // Find total for that month to create debit
            const monthTotal = collections
                .filter(i => i.accNo === acc && i.date.startsWith(monthKey))
                .reduce((sum, i) => sum + i.amount, 0);

            if (monthTotal > 0) {
                ledgerEntries.push({
                    date: `${monthKey}-28`, // Approximate end of month
                    amount: -monthTotal,
                    type: data.type,
                    isDebit: true,
                    displayName: 'Party Withdrawal (Debit)',
                    remarks: `Monthly settlement for ${monthKey}`
                });
            }
        }
    });

    if (ledgerEntries.length === 0) {
        ledgerContent.classList.add('hidden');
        ledgerEmptyState.classList.remove('hidden');
        return;
    }

    ledgerEmptyState.classList.add('hidden');
    ledgerContent.classList.remove('hidden');

    document.getElementById('ledgerDisplayName').textContent = data.partyName;
    document.getElementById('ledgerDisplayType').textContent = data.type === 'loan' ? 'Loan Account' : 'Daily Box Account';
    
    let total = 0;
    ledgerTableBody.innerHTML = '';
    
    ledgerEntries.sort((a,b) => b.date.localeCompare(a.date)).forEach(item => {
        total += item.amount;
        const tr = document.createElement('tr');
        if (item.isDebit) tr.style.background = 'rgba(239, 68, 68, 0.05)';

        tr.innerHTML = `
            <td>${formatDate(item.date)}</td>
            <td>
                <span class="badge badge-${item.type === 'loan' ? 'loan' : 'daily'}">${item.type === 'loan' ? 'Loan' : 'Daily'}</span>
                ${item.isDebit ? '<span class="badge badge-danger" style="margin-left: 5px;">Debit</span>' : ''}
            </td>
            <td class="amount-cell" style="color: ${item.isDebit ? 'var(--danger)' : 'var(--secondary)'}">
                ${item.isDebit ? '-' : ''}${formatCurrency(Math.abs(item.amount))}
            </td>
            <td class="text-muted">${item.remarks || '-'}</td>
        `;
        ledgerTableBody.appendChild(tr);
    });

    document.getElementById('ledgerTotalAmount').textContent = formatCurrency(total);
}

function switchTab(targetId) {
    navTabs.forEach(t => {
        t.classList.remove('active');
        if(t.getAttribute('data-tab') === targetId) {
             t.classList.add('active');
        }
    });

    tabPanes.forEach(pane => {
        pane.classList.remove('active', 'fade-in');
        if (pane.id === targetId) {
            pane.classList.add('active');
            void pane.offsetWidth; 
            pane.classList.add('fade-in');
            
            if (targetId === 'reports') {
                setTimeout(() => updateReports(reportPeriod.value), 100);
            }
        }
    });
}

// --- Form Handling & Autocomplete ---
function setupForm() {
    amount.addEventListener('input', updateCommissionHint);
    entryType.addEventListener('change', updateCommissionHint);
    cancelEditBtn.addEventListener('click', cancelEdit);

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        
        const amt = parseFloat(amount.value);
        const type = entryType.value;
        const editId = editEntryId.value;

        const entryData = {
            type: type,
            date: entryDate.value,
            accNo: accNo.value.trim(),
            party: partyName.value.trim(),
            amount: amt
        };

        if (editId) {
            entryData.id = parseInt(editId);
            entryData.isEdit = true;
        }

        addCollection(entryData);
        
        if (editId) {
            cancelEdit(); // resets form and buttons
        } else {
            const currentDate = entryDate.value;
            const preserveType = entryType.value;
            form.reset();
            entryDate.value = currentDate;
            entryType.value = preserveType;
        }
        
        accNo.focus();
        hideAllSuggestions();
        showToast('Saved.');
    });

    document.addEventListener('click', (e) => {
        if (!accNo.contains(e.target) && !accSuggestions.contains(e.target)) {
            accSuggestions.classList.add('hidden');
        }
        if (!partyName.contains(e.target) && !partySuggestions.contains(e.target)) {
            partySuggestions.classList.add('hidden');
        }
    });
}

function hideAllSuggestions() {
    accSuggestions.classList.add('hidden');
    partySuggestions.classList.add('hidden');
}

function setupAutocomplete() {
    accNo.addEventListener('input', () => {
        const val = accNo.value.trim().toLowerCase();
        accSuggestions.innerHTML = '';
        if (!val) return accSuggestions.classList.add('hidden');

        const matches = Array.from(accountData.keys()).filter(key => key.toLowerCase().includes(val));
        if (matches.length > 0) {
            matches.forEach(match => {
                const data = accountData.get(match);
                const li = document.createElement('li');
                li.textContent = `#${match} - ${data.partyName} (${data.type})`;
                li.addEventListener('click', () => {
                    accNo.value = match;
                    accSuggestions.classList.add('hidden');
                    fillPartyData(match);
                    amount.focus();
                });
                accSuggestions.appendChild(li);
            });
            accSuggestions.classList.remove('hidden');
        } else {
            accSuggestions.classList.add('hidden');
        }
    });

    accNo.addEventListener('blur', () => {
        setTimeout(() => {
            const val = accNo.value.trim();
            if (val && accountData.has(val) && partyName.value === '') {
                fillPartyData(val);
            }
        }, 150);
    });

    partyName.addEventListener('input', () => {
        const val = partyName.value.trim().toLowerCase();
        partySuggestions.innerHTML = '';
        if (!val) {
            accNo.value = ''; // Clear account if party name is cleared
            return partySuggestions.classList.add('hidden');
        }

        // Search for matches
        const matches = Array.from(accountData.entries())
            .filter(([acc, data]) => data.partyName.toLowerCase().includes(val));

        // If there is an exact unique name match, auto-fill the accNo immediately
        const exactMatches = matches.filter(([acc, data]) => data.partyName.toLowerCase() === val);
        if (exactMatches.length === 1) {
            const [matchedAcc, matchedData] = exactMatches[0];
            accNo.value = matchedAcc;
            fillPartyData(matchedAcc);
        }

        if (matches.length > 0) {
            matches.forEach(([acc, data]) => {
                const li = document.createElement('li');
                li.textContent = `#${acc} - ${data.partyName} (${data.type})`;
                li.addEventListener('click', () => {
                    partyName.value = data.partyName;
                    accNo.value = acc;
                    partySuggestions.classList.add('hidden');
                    fillPartyData(acc);
                    amount.focus();
                });
                partySuggestions.appendChild(li);
            });
            partySuggestions.classList.remove('hidden');
        } else {
            partySuggestions.classList.add('hidden');
        }
    });
}

function fillPartyData(accKey) {
    const data = accountData.get(accKey);
    if (data) {
        partyName.value = data.partyName;
        entryType.value = data.type; // Auto select type based on history
        if (amount.value === '') {
            amount.value = data.lastAmount;
            updateCommissionHint();
        }
    }
}

// --- Dashboard & Rendering ---
function updateDashboard() {
    const today = new Date().toISOString().split('T')[0];
    const currentMonth = today.substring(0, 7);
    
    let todayCount = 0;
    let todayTotal = 0;
    let monthTotal = 0;

    collections.forEach(item => {
        const amt = parseFloat(item.amount) || 0;
        
        if (item.date === today) {
            todayCount++;
            todayTotal += amt;
        }
        
        if (item.date.startsWith(currentMonth)) {
            monthTotal += amt;
        }
    });

    document.getElementById('todayTotal').textContent = formatCurrency(todayTotal);
    document.getElementById('monthTotal').textContent = formatCurrency(monthTotal);
    document.getElementById('todayCount').textContent = todayCount;
}

function showTodayDetails() {
    const today = new Date().toISOString().split('T')[0];
    const todayDetailsBody = document.getElementById('todayDetailsBody');
    const modal = document.getElementById('todayDetailsModal');
    
    todayDetailsBody.innerHTML = '';
    const todayItems = collections.filter(item => item.date === today);
    
    if (todayItems.length === 0) {
        todayDetailsBody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 2rem;">No entries for today.</td></tr>';
    } else {
        todayItems.forEach(item => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${item.accNo}</td>
                <td>${item.party}</td>
                <td><span class="badge ${item.type === 'loan' ? 'badge-loan' : 'badge-daily'}">${item.type === 'loan' ? 'Loan' : 'Daily'}</span></td>
                <td>${formatCurrency(item.amount)}</td>
            `;
            todayDetailsBody.appendChild(tr);
        });
    }
    
    modal.classList.remove('hidden');
}

function closeTodayDetails() {
    const modal = document.getElementById('todayDetailsModal');
    modal.classList.add('hidden');
}

function renderRow(item, isHistory = false) {
    const tr = document.createElement('tr');
    
    const isLoan = item.type === 'loan';
    const typeBadge = isLoan 
        ? `<span class="badge badge-loan">Loan</span>` 
        : `<span class="badge badge-daily">Daily</span>`;

    let html = `
        ${isHistory ? `<td>${typeBadge}</td>` : ''}
        <td>${formatDate(item.date)}</td>
        <td><span style="color: var(--text-muted)">#${item.accNo}</span></td>
        <td><strong>${item.party}</strong></td>
        <td class="amount-cell">${formatCurrency(item.amount)}</td>
        <td class="text-muted" style="max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${item.remarks || '-'}">${item.remarks || '-'}</td>
    `;
    
    if (isHistory) {
        html += `
            <td>
                <div style="display: flex; gap: 0.5rem; justify-content: center;">
                    <button class="btn btn-primary btn-sm" onclick="editEntry(${item.id})" title="Edit" style="padding: 0.25rem 0.5rem;">
                        <i class="fa-solid fa-pen"></i>
                    </button>
                    <button class="btn btn-danger btn-sm" onclick="deleteCollection(${item.id})" title="Delete" style="padding: 0.25rem 0.5rem;">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            </td>
        `;
    }

    tr.innerHTML = html;
    return tr;
}

function renderRecentList() {
    recentListBody.innerHTML = '';
    const recentItems = collections.slice(0, 5);
    
    if (recentItems.length === 0) {
        recentListBody.innerHTML = `<tr><td colspan="5" style="text-align:center; color: var(--text-muted); padding: 2rem;">No entries yet.</td></tr>`;
        return;
    }
    recentItems.forEach(item => recentListBody.appendChild(renderRow(item, false)));
}

function renderHistoryList(filterText = '') {
    historyListBody.innerHTML = '';
    
    const filtered = collections.filter(item => {
        const s = filterText.toLowerCase();
        return (
            item.party.toLowerCase().includes(s) ||
            item.accNo.toLowerCase().includes(s) ||
            (item.type && item.type.toLowerCase().includes(s)) ||
            (item.remarks && item.remarks.toLowerCase().includes(s)) ||
            item.date.includes(s)
        );
    });

    if (filtered.length === 0) {
        emptyHistoryState.classList.remove('hidden');
        document.getElementById('historyTable').style.display = 'none';
    } else {
        emptyHistoryState.classList.add('hidden');
        document.getElementById('historyTable').style.display = 'table';
        filtered.forEach(item => historyListBody.appendChild(renderRow(item, true)));
    }
}

function setupSearch() {
    searchHistory.addEventListener('input', (e) => renderHistoryList(e.target.value));
}

// --- Reports & Analytics ---
function updateReports(period) {
    if(!document.getElementById('reports').classList.contains('active')) return;
    
    const now = new Date();
    let filteredCollections = [];
    
    const fromDateInput = document.getElementById('reportDateFrom');
    const toDateInput = document.getElementById('reportDateTo');
    const reportMonthInput = document.getElementById('reportMonth');
    const customRangeDiv = document.getElementById('customDateRange');
    const monthPickerDiv = document.getElementById('monthPickerContainer');

    if (period === 'custom') {
        customRangeDiv.classList.remove('hidden');
        monthPickerDiv.classList.add('hidden');
        filteredCollections = collections.filter(i => i.date >= fromDateInput.value && i.date <= toDateInput.value);
    } else if (period === 'selectMonth') {
        customRangeDiv.classList.add('hidden');
        monthPickerDiv.classList.remove('hidden');
        const [year, month] = reportMonthInput.value.split('-');
        const daysInMonth = new Date(year, month, 0).getDate();
        const start = `${year}-${month}-01`;
        const end = `${year}-${month}-${daysInMonth}`;
        filteredCollections = collections.filter(i => i.date >= start && i.date <= end);
    } else {
        customRangeDiv.classList.add('hidden');
        monthPickerDiv.classList.add('hidden');
        const currentMonthPrefix = now.toISOString().substring(0, 7); 
        let lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const lastMonthPrefix = lastMonthDate.toISOString().substring(0, 7);
        const currentYearPrefix = now.getFullYear().toString();

        if (period === 'currentMonth') {
            filteredCollections = collections.filter(i => i.date.startsWith(currentMonthPrefix));
        } else if (period === 'lastMonth') {
            filteredCollections = collections.filter(i => i.date.startsWith(lastMonthPrefix));
        } else if (period === 'yearToDate') {
            filteredCollections = collections.filter(i => i.date.startsWith(currentYearPrefix));
        } else {
            filteredCollections = [...collections]; // All time
        }
    }

    renderPartySummary(filteredCollections);
}

function renderPartySummary(dataList) {
    const tableHead = document.getElementById('partySummaryHead');
    const tableBody = document.getElementById('partySummaryBody');
    const tableFooter = document.getElementById('partySummaryFooter');
    
    tableHead.innerHTML = '';
    tableBody.innerHTML = '';
    tableFooter.innerHTML = '';

    const period = reportPeriod.value;
    const now = new Date();
    let monthKey = now.toISOString().substring(0, 7);
    
    if (period === 'lastMonth') {
        const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        monthKey = lastMonth.toISOString().substring(0, 7);
    } else if (period === 'allTime' || period === 'yearToDate') {
        monthKey = now.toISOString().substring(0, 7);
    } else if (period === 'custom') {
        const fromDate = document.getElementById('reportDateFrom').value;
        if (fromDate) monthKey = fromDate.substring(0, 7);
    }

    const year = parseInt(monthKey.split('-')[0]);
    const month = parseInt(monthKey.split('-')[1]);
    const daysInMonth = new Date(year, month, 0).getDate();

    const summaryMap = new Map();
    dataList.forEach(item => {
        const key = `${item.accNo}_${item.type}`;
        const day = parseInt(item.date.split('-')[2]);
        
        if (!summaryMap.has(key)) {
            summaryMap.set(key, { 
                name: item.party, 
                accNo: item.accNo, 
                type: item.type,
                days: {} 
            });
        }
        const data = summaryMap.get(key);
        data.days[day] = (data.days[day] || 0) + item.amount;
    });

    document.getElementById('pdfDateFrom').textContent = dataList.length > 0 ? formatDateNumeric(dataList[dataList.length-1].date) : '-';
    document.getElementById('pdfDateTo').textContent = dataList.length > 0 ? formatDateNumeric(dataList[0].date) : '-';

    const headRow = document.createElement('tr');
    headRow.innerHTML = `
        <th class="text-center">खाते क्र.</th>
        <th style="min-width: 150px;">Customer Name</th>
        <th>Balance</th>
        <th>Amt</th>
    `;
    for (let i = 1; i <= daysInMonth; i++) {
        const dayStr = i.toString().padStart(2, '0');
        headRow.innerHTML += `<th class="day-header text-center"><div>${dayStr}</div></th>`;
    }
    headRow.innerHTML += `
        <th class="total-col text-right">Total</th>
        <th class="comm-col text-center">%</th>
        <th class="comm-col text-right">Total</th>
        <th class="action-col">Action</th>
    `;
    tableHead.appendChild(headRow);

    const sortedKeys = Array.from(summaryMap.keys()).sort((a, b) => {
        const accA = parseInt(summaryMap.get(a).accNo) || 999;
        const accB = parseInt(summaryMap.get(b).accNo) || 999;
        return accA - accB;
    });

    let grandTotal = 0;
    let grandComm = 0;
    const dayTotals = {};

    sortedKeys.forEach(key => {
        const data = summaryMap.get(key);
        const tr = document.createElement('tr');
        const isWithdrawn = withdrawals[monthKey] && withdrawals[monthKey][key];
        
        let rowTotal = 0;
        let daysHtml = '';
        for (let i = 1; i <= daysInMonth; i++) {
            const amt = data.days[i] || 0;
            rowTotal += amt;
            dayTotals[i] = (dayTotals[i] || 0) + amt;
            daysHtml += `<td class="text-right">${amt > 0 ? amt : ''}</td>`;
        }

        const commRate = data.type === 'loan' ? 1 : (rowTotal >= 9000 && isWithdrawn ? 1 : 2.5);
        const commAmt = rowTotal * (commRate / 100);
        
        grandTotal += rowTotal;
        grandComm += commAmt;

        let actionBtn = '-';
        if (data.type === 'daily' && rowTotal >= 9000) {
            actionBtn = isWithdrawn 
                ? `<button class="btn btn-sm btn-withdrawn" onclick="toggleWithdrawal('${monthKey}', '${key}', false)">Withdrawn</button>`
                : `<button class="btn btn-primary btn-sm" onclick="toggleWithdrawal('${monthKey}', '${key}', true)">Withdraw</button>`;
        } else if (data.type === 'loan') {
            actionBtn = `<span class="badge badge-loan">Loan</span>`;
        }

        tr.innerHTML = `
            <td class="text-center">${data.accNo}</td>
            <td><strong>${data.name}</strong></td>
            <td class="text-right">0.00</td>
            <td class="text-right">0</td>
            ${daysHtml}
            <td class="total-col text-right">${rowTotal > 0 ? rowTotal : ''}</td>
            <td class="comm-col">${commRate}%</td>
            <td class="comm-col text-right">${formatCurrency(commAmt)}</td>
            <td class="action-col">${actionBtn}</td>
        `;
        tableBody.appendChild(tr);
    });

    const footerRow = document.createElement('tr');
    footerRow.classList.add('total-col');
    let footerDaysHtml = '';
    for (let i = 1; i <= daysInMonth; i++) {
        footerDaysHtml += `<td class="text-right">${dayTotals[i] || ''}</td>`;
    }
    
    footerRow.innerHTML = `
        <td colspan="4" class="text-right"><strong>Total Daily:</strong></td>
        ${footerDaysHtml}
        <td class="text-right"><strong>${grandTotal}</strong></td>
        <td colspan="2" class="text-right comm-col" style="color: #f59e0b;">${formatCurrency(grandComm)}</td>
        <td class="action-col"></td>
    `;
    tableFooter.appendChild(footerRow);

    const periodValue = reportPeriod.value;
    let fromDisplay = '-';
    let toDisplay = '-';

    if (periodValue === 'selectMonth') {
        const monthVal = document.getElementById('reportMonth').value;
        if (monthVal) {
            const [y, m] = monthVal.split('-');
            const lastDay = new Date(y, m, 0).getDate();
            fromDisplay = `1.${parseInt(m)}.${y}`;
            toDisplay = `${lastDay}.${parseInt(m)}.${y}`;
        }
    } else if (periodValue === 'custom') {
        fromDisplay = formatDateNumeric(document.getElementById('reportDateFrom').value);
        toDisplay = formatDateNumeric(document.getElementById('reportDateTo').value);
    } else if (dataList.length > 0) {
        fromDisplay = formatDateNumeric(dataList[dataList.length-1].date);
        toDisplay = formatDateNumeric(dataList[0].date);
    }
    
    document.getElementById('reportTabPeriod').textContent = `Report Period: ${fromDisplay} to ${toDisplay}`;
    document.getElementById('displayDateFrom').textContent = fromDisplay;
    document.getElementById('displayDateTo').textContent = toDisplay;
    
    document.getElementById('reportPeriodTotal').textContent = formatCurrency(grandTotal);
    document.getElementById('reportPeriodCommission').textContent = formatCurrency(grandComm);
}

function toggleWithdrawal(monthKey, entryKey, status) {
    if (!withdrawals[monthKey]) withdrawals[monthKey] = {};
    if (status) {
        withdrawals[monthKey][entryKey] = true;
    } else {
        delete withdrawals[monthKey][entryKey];
    }
    saveData();
    updateReports(reportPeriod.value);
    showToast(status ? 'Withdrawal recorded' : 'Withdrawal removed');
}

// --- Export Functionality ---
function setupExport() {
    document.getElementById('exportExcelBtn').addEventListener('click', () => {
        const table = document.querySelector('.spreadsheet-table');
        if (!table || table.rows.length <= 1) {
            showToast('No report data to export.');
            return;
        }

        const wb = XLSX.utils.table_to_book(table, { sheet: "Monthly Report" });
        const periodStr = reportPeriod.options[reportPeriod.selectedIndex].text;
        XLSX.writeFile(wb, `Daily_Collection_Report_${periodStr.replace(/ /g, '_')}.xlsx`);
    });

    document.getElementById('exportPdfBtn').addEventListener('click', () => {
        const container = document.getElementById('pdfReportContainer');
        const periodStr = reportPeriod.options[reportPeriod.selectedIndex].text;
        
        document.body.classList.add('pdf-export-mode');

        const opt = {
            margin:       0,
            filename:     `Collection_Report_${periodStr.replace(/ /g, '_')}.pdf`,
            image:        { type: 'jpeg', quality: 1.0 },
            html2canvas:  { 
                scale: 1, 
                useCORS: true,
                logging: false,
                letterRendering: true,
                width: 2780, 
                windowWidth: 2800,
                x: 0,
                y: 0
            },
            jsPDF:        { unit: 'in', format: 'a4', orientation: 'landscape', compress: true }
        };

        setTimeout(() => {
            html2pdf().set(opt).from(container).save().then(() => {
                document.body.classList.remove('pdf-export-mode');
                showToast('PDF Exported Successfully');
            }).catch(err => {
                console.error('PDF Export Error:', err);
                document.body.classList.remove('pdf-export-mode');
                showToast('Error generating PDF');
            });
        }, 1000);
    });
}

// --- Backup & Restore ---
function exportDatabase() {
    const data = {
        collections: collections,
        withdrawals: withdrawals,
        version: '1.0',
        exportDate: new Date().toISOString()
    };
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DailyCollect_Backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Backup downloaded');
}

function setupDatabase() {
    const restoreFile = document.getElementById('restoreFile');
    if (!restoreFile) return;

    restoreFile.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = JSON.parse(event.target.result);
                if (!data.collections || !Array.isArray(data.collections)) {
                    throw new Error('Invalid backup format');
                }

                if (confirm('Are you sure you want to restore this backup? Current data will be replaced.')) {
                    collections = data.collections;
                    withdrawals = data.withdrawals || {};
                    saveData();
                    location.reload(); 
                }
            } catch (err) {
                console.error('Restore Error:', err);
                showToast('Error: Invalid backup file');
            }
        };
        reader.readAsText(file);
    });
}

function clearAllData() {
    const password = prompt('Please enter the Master Password to reset all data:');
    if (password === null) return; 
    
    const MASTER_PASSWORD = '1234'; 
    
    if (password === MASTER_PASSWORD) {
        if (confirm('CRITICAL: This will delete ALL entries and settings. Continue?')) {
            if (confirm('Final Warning: This action is irreversible. Confirm delete?')) {
                localStorage.removeItem('dailyCollections');
                localStorage.removeItem('dailyWithdrawals');
                location.reload();
            }
        }
    } else {
        alert('Incorrect password. Access denied.');
    }
}

function setupInputCapitalization() {
    [partyName].forEach(input => {
        if (!input) return;
        input.addEventListener('input', (e) => {
            const val = e.target.value;
            if (val.length > 0) {
                const capitalized = val.charAt(0).toUpperCase() + val.slice(1);
                if (val !== capitalized) {
                    const cursor = e.target.selectionStart;
                    e.target.value = capitalized;
                    e.target.setSelectionRange(cursor, cursor);
                }
            }
        });
    });
}

// --- Utilities ---
function capitalizeFirst(str) {
    if (!str) return "";
    return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatCurrency(amount) {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0
    }).format(Math.round(amount));
}

function formatDateNumeric(dateString) {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return '-';
    return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
}

function formatDate(dateString) {
    const options = { year: 'numeric', month: 'short', day: 'numeric' };
    return new Date(dateString).toLocaleDateString('en-IN', options);
}

function formatDateShort(dateString) {
    const options = { month: 'short', day: 'numeric' };
    return new Date(dateString).toLocaleDateString('en-IN', options);
}

function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    document.getElementById('toastMessage').textContent = message;
    
    toast.style.animation = 'none';
    toast.offsetHeight; 
    toast.style.animation = null;
    
    toast.classList.add('show');
    toast.classList.remove('hidden');
    setTimeout(() => { 
        toast.classList.remove('show'); 
        toast.classList.add('hidden');
    }, 3000);
}

// Update window object for HTML onclick calls
window.showTodayDetails = showTodayDetails;
window.closeTodayDetails = closeTodayDetails;
window.switchTab = switchTab;
window.deleteCollection = deleteCollection;
window.editEntry = editEntry;
window.toggleWithdrawal = toggleWithdrawal;
window.exportDatabase = exportDatabase;
window.clearAllData = clearAllData;
