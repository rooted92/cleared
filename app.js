// ─── Constants ───────────────────────────────────────────
const GOAL_COLORS = ['#8b7fff','#5fffc8','#ffe066','#ff9966','#ff7eb3','#66ccff','#aaffaa'];
const MONTHS_LONG = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// ─── State ───────────────────────────────────────────────
let goals = [
  { id:1, name:"Mother-in-Law",  amount:6000,  type:"debt",    priority:1 },
  { id:2, name:"Tenant Deposit", amount:4000,  type:"debt",    priority:2 },
  { id:3, name:"Emergency Fund", amount:15000, type:"savings", priority:1 },
];
let nextId = 4;
let plan = [];
let completed = {};
let modalType = 'debt';

// ─── Navigation ──────────────────────────────────────────
function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-pill').forEach(p => p.classList.remove('active'));
  document.getElementById('page-' + name).classList.add('active');
  document.querySelectorAll('.nav-pill').forEach(p => {
    if (p.textContent.toLowerCase().replace(/[^a-z]/g,'').includes(name.replace('-',''))) {
      p.classList.add('active');
    }
  });
  if (name === 'dashboard') renderDashboard();
}

// ─── Month Range ─────────────────────────────────────────
function getMonthRange() {
  const sv = document.getElementById('startMonthInput').value;
  const ev = document.getElementById('endMonthInput').value;
  if (!sv || !ev) return [];
  const [sy,sm] = sv.split('-').map(Number);
  const [ey,em] = ev.split('-').map(Number);
  const out = [];
  let y=sy, m=sm;
  while (y < ey || (y===ey && m<=em)) {
    out.push({ year:y, month:m, key:`${y}-${String(m).padStart(2,'0')}` });
    m++; if (m>12){m=1;y++;}
  }
  return out;
}

// ─── Core Calculation ────────────────────────────────────
function recalculate() {
  const budget = Math.max(1, +document.getElementById('budgetInput').value || 2500);
  const months = getMonthRange();

  if (!months.length) {
    document.getElementById('planAlert').innerHTML = '<div class="alert alert-warn">⚠️ Please set a valid start and end month.</div>';
    return;
  }
  document.getElementById('planAlert').innerHTML = '';

  const debtGoals    = goals.filter(g=>g.type==='debt').sort((a,b)=>a.priority-b.priority);
  const savingsGoals = goals.filter(g=>g.type==='savings');

  let rem = {};
  goals.forEach(g => { rem[g.id] = g.amount; });

  plan = [];

  months.forEach(({year, month, key}) => {
    const alloc = {};
    goals.forEach(g => alloc[g.id] = 0);

    let leftover = budget;

    // Active debt: first unpaid debt by priority
    const activeDebt = debtGoals.find(g => rem[g.id] > 0);

    // Split: if active debt exists, give it 60% of budget; rest to savings
    let debtBudget = 0, savBudget = 0;
    if (activeDebt) {
      debtBudget = Math.floor(leftover * 0.60);
      savBudget  = leftover - debtBudget;
    } else {
      savBudget = leftover;
    }

    // Pay active debt
    if (activeDebt) {
      const pay = Math.min(rem[activeDebt.id], debtBudget);
      alloc[activeDebt.id] = pay;
      savBudget += (debtBudget - pay); // surplus to savings
    }

    // Distribute savings evenly
    const activeSav = savingsGoals.filter(g => rem[g.id] > 0);
    if (activeSav.length > 0) {
      const share = Math.floor(savBudget / activeSav.length);
      let extra   = savBudget - share * activeSav.length;
      activeSav.forEach(g => {
        const give = Math.min(rem[g.id], share + extra);
        alloc[g.id] = give;
        extra = 0;
      });
    }

    // Update remaining
    goals.forEach(g => { rem[g.id] = Math.max(0, rem[g.id] - alloc[g.id]); });
    plan.push({ key, year, month, alloc, remSnap:{...rem} });
  });

  // Feasibility check
  const totalGoal   = goals.reduce((a,g)=>a+g.amount,0);
  const totalBudget = budget * months.length;
  const alertEl = document.getElementById('alertArea');
  if (alertEl) {
    if (totalBudget < totalGoal) {
      const shortfall = (totalGoal - totalBudget).toLocaleString();
      alertEl.innerHTML = `<div class="alert alert-warn">⚠️ Your budget is $${shortfall} short of your total goals within this timeframe. Try increasing your monthly budget or extending the end date.</div>`;
    } else {
      alertEl.innerHTML = '';
    }
  }

  renderGoalsList();
  renderPlanTable();
  renderDashboard();
}

// ─── Render: Plan Table ──────────────────────────────────
function renderPlanTable() {
  const head = document.getElementById('planHead');
  const body = document.getElementById('planBody');
  if (!head || !body) return;

  head.innerHTML = '<th>Month</th>' +
    goals.map(g => `<th style="color:${goalColor(g.id)}">${g.name}</th>`).join('') +
    '<th>Total</th><th>Paid?</th>';

  body.innerHTML = plan.map(row => {
    const isDone  = !!completed[row.key];
    const total   = goals.reduce((a,g)=>a+(row.alloc[g.id]||0),0);
    const mName   = MONTHS_LONG[row.month-1];
    const cells   = goals.map(g => {
      const v = row.alloc[g.id]||0;
      return v>0 ? `<td class="amt" style="color:${goalColor(g.id)}">$${v.toLocaleString()}</td>`
                 : `<td class="amt zero">—</td>`;
    }).join('');
    return `<tr class="${isDone?'is-done':''}" id="tr-${row.key}">
      <td><span class="month-name">${mName} ${row.year}</span></td>
      ${cells}
      <td><span class="total-amt">$${total.toLocaleString()}</span></td>
      <td><div class="check-cell">
        <input type="checkbox" ${isDone?'checked':''} onchange="togglePaid('${row.key}',this.checked)"/>
        <span>${isDone?'✓ Done':'Mark paid'}</span>
      </div></td>
    </tr>`;
  }).join('');
}

function togglePaid(key, val) {
  completed[key] = val;
  const tr = document.getElementById('tr-'+key);
  if (tr) tr.classList.toggle('is-done', val);
  renderDashboard();
}

// ─── Render: Goals List ──────────────────────────────────
function renderGoalsList() {
  const list = document.getElementById('goalsList');
  if (!list) return;
  if (!goals.length) {
    list.innerHTML = '<div style="color:var(--muted);font-size:14px;text-align:center;padding:24px">No goals yet — click "+ Add New" to start.</div>';
    return;
  }
  const sorted = [...goals].sort((a,b)=>{
    if (a.type!==b.type) return a.type==='debt'?-1:1;
    return a.priority-b.priority;
  });
  list.innerHTML = sorted.map((g,i) => {
    const ci = goals.indexOf(g) % GOAL_COLORS.length;
    return `<div class="goal-row color-${ci}">
      <div class="input-group">
        <div class="input-label">Name</div>
        <input class="styled-input" value="${g.name}" oninput="updateGoal(${g.id},'name',this.value)"/>
      </div>
      <div class="input-group">
        <div class="input-label">Amount ($)</div>
        <input class="styled-input" type="number" value="${g.amount}" oninput="updateGoal(${g.id},'amount',+this.value)"/>
      </div>
      <div class="input-group">
        <div class="input-label">Type</div>
        <div class="type-badge ${g.type}" onclick="toggleType(${g.id})">
          ${g.type==='debt'?'💳 Debt':'🏦 Savings'}
        </div>
      </div>
      <button class="btn-icon" title="Remove goal" onclick="removeGoal(${g.id})">🗑</button>
    </div>`;
  }).join('');
}

function updateGoal(id, field, val) {
  const g = goals.find(g=>g.id===id);
  if (g) { g[field]=val; recalculate(); }
}
function toggleType(id) {
  const g = goals.find(g=>g.id===id);
  if (g) { g.type = g.type==='debt'?'savings':'debt'; recalculate(); }
}
function removeGoal(id) {
  if (!confirm('Remove this goal from your plan?')) return;
  goals = goals.filter(g=>g.id!==id);
  recalculate();
  showToast('Goal removed.');
}

// ─── Render: Dashboard ───────────────────────────────────
function renderDashboard() {
  const budget = +document.getElementById('budgetInput').value || 2500;
  const months = getMonthRange();
  const totalGoal = goals.reduce((a,g)=>a+g.amount,0);
  const paidMonths = Object.values(completed).filter(Boolean).length;

  const paidPer = {};
  goals.forEach(g=>{ paidPer[g.id]=0; });
  plan.forEach(row => {
    if (completed[row.key]) goals.forEach(g=>{ paidPer[g.id]+=(row.alloc[g.id]||0); });
  });
  const totalPaid = Object.values(paidPer).reduce((a,b)=>a+b,0);
  const pct = totalGoal ? Math.round(totalPaid/totalGoal*100) : 0;

  const statsEl = document.getElementById('dashStats');
  const progEl  = document.getElementById('dashProgress');
  if (!statsEl || !progEl) return;

  statsEl.innerHTML = `
    <div class="summary-card c1">
      <div class="summary-label">Total Goal</div>
      <div class="summary-val">$${totalGoal.toLocaleString()}</div>
      <div class="summary-sub">${goals.length} goal${goals.length!==1?'s':''}</div>
    </div>
    <div class="summary-card c2">
      <div class="summary-label">Total Paid</div>
      <div class="summary-val" style="color:var(--c3)">$${totalPaid.toLocaleString()}</div>
      <div class="summary-sub">${pct}% complete</div>
    </div>
    <div class="summary-card c3">
      <div class="summary-label">Remaining</div>
      <div class="summary-val">$${(totalGoal-totalPaid).toLocaleString()}</div>
      <div class="summary-sub">${months.length-paidMonths} months left</div>
    </div>
    <div class="summary-card c4">
      <div class="summary-label">Monthly Budget</div>
      <div class="summary-val" style="color:var(--c4)">$${budget.toLocaleString()}</div>
      <div class="summary-sub">${months.length} month plan</div>
    </div>`;

  progEl.innerHTML = goals.map(g => {
    const paid = paidPer[g.id]||0;
    const p    = g.amount ? Math.min(100,Math.round(paid/g.amount*100)) : 0;
    const col  = goalColor(g.id);
    return `<div>
      <div class="prog-header">
        <span class="prog-name" style="color:${col}">${g.name}</span>
        <span class="prog-nums">$${paid.toLocaleString()} / $${g.amount.toLocaleString()}</span>
      </div>
      <div class="prog-bar-bg"><div class="prog-bar-fill" style="width:${p}%;background:${col}"></div></div>
      <div class="prog-pct">${p}%</div>
    </div>`;
  }).join('');
}

// ─── Modal ───────────────────────────────────────────────
function openAddModal() {
  modalType = 'debt';
  document.getElementById('modalTitle').textContent = 'Add New Debt or Goal';
  document.getElementById('modalName').value   = '';
  document.getElementById('modalAmount').value = '';
  document.getElementById('modalPriority').value = goals.filter(g=>g.type==='debt').length+1;
  setModalType('debt');
  document.getElementById('modalBackdrop').classList.add('open');
  setTimeout(()=>document.getElementById('modalName').focus(), 200);
}
function closeModal(e) {
  if (!e || e.target===document.getElementById('modalBackdrop'))
    document.getElementById('modalBackdrop').classList.remove('open');
}
function setModalType(t) {
  modalType = t;
  document.getElementById('typeDebt').className    = 'toggle-opt'+(t==='debt'?' sel-debt':'');
  document.getElementById('typeSavings').className = 'toggle-opt'+(t==='savings'?' sel-savings':'');
}
function saveModal() {
  const name   = document.getElementById('modalName').value.trim();
  const amount = +document.getElementById('modalAmount').value;
  const pri    = +document.getElementById('modalPriority').value || 99;
  if (!name || !amount || amount<=0) { showToast('⚠️ Please fill in name and a valid amount.'); return; }
  goals.push({ id:nextId++, name, amount, type:modalType, priority:pri });
  document.getElementById('modalBackdrop').classList.remove('open');
  recalculate();
  showToast('✓ Goal added & plan updated!');
}

// ─── Helpers ─────────────────────────────────────────────
function goalColor(id) {
  const idx = goals.findIndex(g=>g.id===id);
  return GOAL_COLORS[idx % GOAL_COLORS.length];
}
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'), 2800);
}

// ─── Boot ────────────────────────────────────────────────
recalculate();