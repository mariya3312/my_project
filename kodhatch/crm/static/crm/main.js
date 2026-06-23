/* ── Sidebar ── */
function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
    document.getElementById('sidebar-overlay').classList.toggle('show');
}

/* ── State ── */
let currentView = 'dashboard';
let isCheckedIn = false;
let checkInTime = null;
let timerInterval = null;
let allProjects = [];
let activeTaskId = null;
let activeTaskTitle = null;
let shownEightHourReminder = false;
let todayStatsSeconds = 0;
let lastHourlyAlert = 0;
let selectedCheckInTaskId = null;

/* ── Notification Sound ── */
const notifySound = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
function playNotify() { notifySound.play().catch(() => {}); }
function showPopup(id) {
    const el = document.getElementById(id);
    if (el) {
        el.style.display = 'block';
        playNotify();
        setTimeout(() => el.style.display = 'none', 10000);
    }
}

/**
 * Show a toast notification message for task completion
 * @param {string} taskTitle - Title of the completed task
 * @param {string} type - 'success', 'error', 'info' (default: 'success')
 * @param {string} status - Task status 'Completed' or 'Pending'
 * @param {number} duration - Duration in ms (default: 4000)
 */
function showTaskMessage(taskTitle, type = 'success', status = 'Completed', duration = 4000) {
    console.log('showTaskMessage called:', { taskTitle, type, status, duration });

    const messageContainer = document.getElementById('task-message-container') || createMessageContainer();
    console.log('messageContainer:', messageContainer);

    const messageEl = document.createElement('div');
    messageEl.className = `task-message task-message-${type}`;

    let message = '';

    if (type === 'success') {
        if (status === 'Completed') {
            message = `✓ Task is Completed<br><strong>"${taskTitle}"</strong>`;
        } else {
            message = `↻ Task is Not Completed<br><strong>"${taskTitle}"</strong>`;
        }
    } else if (type === 'error') {
        message = `✕ Error with task: <strong>"${taskTitle}"</strong>`;
    } else {
        message = `ℹ Task Updated: <strong>"${taskTitle}"</strong>`;
    }

    messageEl.innerHTML = message;
    messageEl.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 16px 22px;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 500;
        z-index: 10000;
        animation: slideIn 0.3s ease-out;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        line-height: 1.6;
        text-align: center;
        min-width: 250px;
        max-width: 350px;
    `;

    if (type === 'success') {
        if (status === 'Completed') {
            messageEl.style.cssText += `
                background: linear-gradient(135deg, #10b981 0%, #059669 100%);
                color: white;
                border-left: 4px solid #047857;
            `;
        } else {
            messageEl.style.cssText += `
                background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
                color: white;
                border-left: 4px solid #b45309;
            `;
        }
    } else if (type === 'error') {
        messageEl.style.cssText += `
            background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
            color: white;
            border-left: 4px solid #991b1b;
        `;
    } else {
        messageEl.style.cssText += `
            background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
            color: white;
            border-left: 4px solid #1e40af;
        `;
    }

    messageContainer.appendChild(messageEl);
    console.log('messageEl added to container');
    playNotify();

    // Auto-remove after duration
    setTimeout(() => {
        console.log('Removing message after', duration, 'ms');
        messageEl.style.animation = `slideOut 0.3s ease-out forwards`;
        setTimeout(() => {
            messageEl.remove();
            console.log('Message removed from DOM');
        }, 300);
    }, duration);
}

/**
 * Create message container if it doesn't exist
 */
function createMessageContainer() {
    let container = document.getElementById('task-message-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'task-message-container';
        container.style.cssText = `
            position: fixed;
            top: 0;
            right: 0;
            z-index: 9999;
            pointer-events: none;
        `;
        document.body.appendChild(container);
        console.log('Created task-message-container at top-right');

        // Add animation styles
        const style = document.createElement('style');
        style.id = 'task-message-animation-styles';
        style.textContent = `
            @keyframes slideIn {
                from {
                    transform: translateX(400px);
                    opacity: 0;
                }
                to {
                    transform: translateX(0);
                    opacity: 1;
                }
            }
            @keyframes slideOut {
                from {
                    transform: translateX(0);
                    opacity: 1;
                }
                to {
                    transform: translateX(400px);
                    opacity: 0;
                }
            }
            .task-message {
                pointer-events: all;
            }
        `;
        document.head.appendChild(style);
        console.log('Added animation styles');
    }
    return container;
}

/**
 * Show confirmation dialog for task completion
 * @param {string} taskTitle - Title of the task
 * @param {Function} onYes - Callback when user clicks Yes
 * @param {Function} onNo - Callback when user clicks No
 */
function showTaskConfirmation(taskTitle, onYes, onNo) {
    console.log('showTaskConfirmation called with:', taskTitle);

    // Create overlay
    const overlay = document.createElement('div');
    overlay.className = 'task-confirmation-overlay';
    overlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.5);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 10000;
    `;

    // Create modal
    const modal = document.createElement('div');
    modal.className = 'task-confirmation-modal';
    modal.style.cssText = `
        background: linear-gradient(135deg, #1f2937 0%, #111827 100%);
        border: 2px solid #3b82f6;
        border-radius: 12px;
        padding: 28px;
        max-width: 400px;
        width: 90%;
        box-shadow: 0 20px 25px rgba(0, 0, 0, 0.3);
        color: white;
    `;

    // Title
    const titleEl = document.createElement('div');
    titleEl.style.cssText = `
        font-size: 18px;
        font-weight: 700;
        margin-bottom: 12px;
        color: #f0f9ff;
    `;
    titleEl.textContent = '✓ Confirm Task Completion';

    // Task name
    const taskNameEl = document.createElement('div');
    taskNameEl.style.cssText = `
        font-size: 14px;
        margin-bottom: 20px;
        padding: 12px;
        background: rgba(59, 130, 246, 0.1);
        border-left: 4px solid #3b82f6;
        border-radius: 4px;
        color: #dbeafe;
    `;
    taskNameEl.innerHTML = `<strong>Task:</strong> "${taskTitle}"`;

    // Question
    const questionEl = document.createElement('div');
    questionEl.style.cssText = `
        font-size: 14px;
        margin-bottom: 24px;
        color: #e5e7eb;
        line-height: 1.6;
    `;
    questionEl.textContent = 'Do you want to mark this task as completed?';

    // Buttons container
    const buttonsContainer = document.createElement('div');
    buttonsContainer.style.cssText = `
        display: flex;
        gap: 12px;
        justify-content: flex-end;
    `;

    // Yes button
    const yesBtn = document.createElement('button');
    yesBtn.textContent = 'Yes, Complete';
    yesBtn.style.cssText = `
        flex: 1;
        padding: 10px 16px;
        background: linear-gradient(135deg, #10b981 0%, #059669 100%);
        color: white;
        border: none;
        border-radius: 6px;
        font-weight: 600;
        cursor: pointer;
        font-size: 14px;
        transition: all 0.2s ease;
    `;
    yesBtn.onmouseover = () => {
        yesBtn.style.transform = 'translateY(-2px)';
        yesBtn.style.boxShadow = '0 4px 12px rgba(16, 185, 129, 0.4)';
    };
    yesBtn.onmouseout = () => {
        yesBtn.style.transform = 'translateY(0)';
        yesBtn.style.boxShadow = 'none';
    };
    yesBtn.onclick = () => {
        console.log('Yes button clicked');
        overlay.remove();
        onYes();
    };

    // No button
    const noBtn = document.createElement('button');
    noBtn.textContent = 'No, Cancel';
    noBtn.style.cssText = `
        flex: 1;
        padding: 10px 16px;
        background: linear-gradient(135deg, #6b7280 0%, #4b5563 100%);
        color: white;
        border: none;
        border-radius: 6px;
        font-weight: 600;
        cursor: pointer;
        font-size: 14px;
        transition: all 0.2s ease;
    `;
    noBtn.onmouseover = () => {
        noBtn.style.transform = 'translateY(-2px)';
        noBtn.style.boxShadow = '0 4px 12px rgba(107, 114, 128, 0.4)';
    };
    noBtn.onmouseout = () => {
        noBtn.style.transform = 'translateY(0)';
        noBtn.style.boxShadow = 'none';
    };
    noBtn.onclick = () => {
        console.log('No button clicked');
        overlay.remove();
        onNo();
    };

    buttonsContainer.appendChild(yesBtn);
    buttonsContainer.appendChild(noBtn);

    modal.appendChild(titleEl);
    modal.appendChild(taskNameEl);
    modal.appendChild(questionEl);
    modal.appendChild(buttonsContainer);

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    console.log('Confirmation dialog appended to body');
    playNotify();
}

/* ── Data Helpers ── */
async function fetchData(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
}

async function postData(url, data) {
    console.log("REQUEST URL:", url);
    console.log("REQUEST DATA:", data);

    const r = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': getCookie('csrftoken')
        },
        body: JSON.stringify(data)
    });

    console.log("STATUS:", r.status);

    const text = await r.text();
    console.log("RESPONSE:", text);

    if (!r.ok) {
        let parsed;
        try { parsed = JSON.parse(text); } catch { parsed = { error: text }; }
        throw parsed;
    }

    try {
        return JSON.parse(text);
    } catch {
        return { error: text };
    }
}

function getCookie(name) {
    let val = null;
    if (document.cookie) {
        for (const c of document.cookie.split(';')) {
            const t = c.trim();
            if (t.startsWith(name + '=')) {
                val = decodeURIComponent(t.slice(name.length + 1));
                break;
            }
        }
    }
    return val;
}

function formatTime(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return [h, m, s].map(v => String(v).padStart(2, '0')).join(':');
}

/* ── Project Details View ── */
views.projectDetails = async (id) => {
    const [details, notes] = await Promise.all([
        fetchData(`/crm/api/projects/${id}/detail/`),
        fetchData(`/crm/api/projects/${id}/notes/`)
    ]);
    window.currentProjectDetails = details;
    window.currentProjectNotes = notes;
    window.currentProjectId = id;
    setTimeout(() => switchProjectTab('notes'), 50);

    return `
        <div class="card-header" style="margin-bottom:2rem;">
            <div style="display:flex;align-items:center;gap:1rem;">
                <button class="btn btn-outline" style="padding:0.4rem;border-radius:8px" onclick="switchView('projects')"><i data-lucide="arrow-left"></i></button>
                <div>
                    <h4 style="margin-bottom:0.25rem">${details.name}</h4>
                    <p style="font-size:0.75rem;color:var(--secondary)">${details.start_date || 'No Start'} to ${details.end_date || 'No End'}</p>
                </div>
            </div>
        </div>
        <div class="project-stats-grid">
            ${[
                { tab: 'notes', icon: 'file-text', label: 'Notes', val: notes.length, color: 'rgba(139,92,246,0.1)', txt: '#8b5cf6' },
                { tab: 'tasks', icon: 'check-square', label: 'Tasks (P/C)', val: `${details.pending_tasks}/${details.completed_tasks}`, color: 'rgba(16,185,129,0.1)', txt: 'var(--success)' },
                { tab: 'logs', icon: 'clock', label: 'Total Hours', val: `${details.worked_hours}h`, color: 'rgba(99,102,241,0.1)', txt: 'var(--primary)' },
                { tab: 'meetings', icon: 'users', label: 'Meetings', val: details.meetings.length, color: 'rgba(236,72,153,0.1)', txt: '#ec4899' },
                { tab: 'files', icon: 'file', label: 'Files', val: details.files.length, color: 'rgba(245,158,11,0.1)', txt: 'var(--warning)' }
            ].map(({ tab, icon, label, val, color, txt }) => `
                <div class="stat-card" id="tab-${tab}" style="cursor:pointer" onclick="switchProjectTab('${tab}')">
                    <div class="stat-icon" style="background:${color};color:${txt}"><i data-lucide="${icon}"></i></div>
                    <div class="stat-info"><span>${label}</span><h3 style="font-size:1.2rem">${val}</h3></div>
                </div>`).join('')}
        </div>
        <div id="project-tab-content"></div>`;
};

/* ── Timer ── */
function startTimer() {
    if (!checkInTime) return;
    if (timerInterval) clearInterval(timerInterval);
    const startTime = new Date(checkInTime).getTime();
    const timerEl = document.getElementById('active-timer');
    const initialDiff = Math.floor((Date.now() - startTime) / 1000);
    lastHourlyAlert = Math.floor(initialDiff / 3600);

    timerInterval = setInterval(() => {
        const diff = Math.floor((Date.now() - startTime) / 1000);
        if (timerEl) timerEl.innerText = formatTime(diff);
        const currentHour = Math.floor(diff / 3600);
        if (currentHour > 0 && currentHour > lastHourlyAlert) {
            const descEl = document.getElementById('rest-reminder-text');
            if (descEl) descEl.innerText = `You've been working hard for ${currentHour} hour${currentHour > 1 ? 's' : ''}. Stretch your legs and grab some water.`;
            showPopup('rest-reminder');
            lastHourlyAlert = currentHour;
        }
        if (todayStatsSeconds + diff >= 8 * 3600 && !shownEightHourReminder) {
            showPopup('goal-notification');
            shownEightHourReminder = true;
        }
    }, 1000);
}

/* ── Account Number Toggle ── */
let empAccVisible = false;
function toggleEmpAcc(fullAccNo) {
    const display = document.getElementById('emp-acc-display');
    const btn = document.getElementById('emp-acc-btn');
    if (!display || !btn) return;
    empAccVisible = !empAccVisible;
    display.innerText = empAccVisible
        ? fullAccNo
        : '•'.repeat(Math.max(0, fullAccNo.length - 4)) + fullAccNo.slice(-4);
    btn.innerHTML = empAccVisible
        ? '<i data-lucide="eye-off" style="width:14px;height:14px;"></i>'
        : '<i data-lucide="eye" style="width:14px;height:14px;"></i>';
    lucide.createIcons();
}

/* ── View Employee Profile (modal) ── */
async function viewEmployeeProfile(id) {
    try {
        const emp = await fetchData(`/crm/api/employees/${id}/`);
        const initials = (emp.name || '??').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
        document.getElementById('emp-view-content').innerHTML = `
            <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1.5rem;">
                <div style="width:52px;height:52px;border-radius:50%;background:rgba(99,102,241,0.12);color:var(--primary);display:flex;align-items:center;justify-content:center;font-size:1.1rem;font-weight:700;flex-shrink:0;">${initials}</div>
                <div>
                    <h3 style="font-size:1.1rem;font-weight:700;color:var(--text-heading);margin:0 0 2px">${emp.name || 'N/A'}</h3>
                    <span class="project-tag">${emp.role || 'Employee'}</span>
                </div>
            </div>
            <table class="data-table">
                <tbody>
                    <tr><td style="color:var(--secondary);width:40%">Email</td><td>${emp.email || '—'}</td></tr>
                    <tr><td style="color:var(--secondary)">Phone</td><td>${emp.phone || '—'}</td></tr>
                    <tr><td style="color:var(--secondary)">Date of Birth</td><td>${emp.date_of_birth || '—'}</td></tr>
                    <tr><td style="color:var(--secondary)">Address</td><td>${emp.address || '—'}</td></tr>
                    <tr><td style="color:var(--secondary)">Bank</td><td>${emp.bank_name || '—'}</td></tr>
                    <tr><td style="color:var(--secondary)">Branch</td><td>${emp.branch || '—'}</td></tr>
                    <tr><td style="color:var(--secondary)">IFSC</td><td style="font-family:monospace">${emp.ifsc_code || '—'}</td></tr>
                </tbody>
            </table>`;
        openModal('emp-view-modal');
        lucide.createIcons();
    } catch (error) {
        console.error('Failed to fetch employee:', error);
        alert('Could not load employee profile.');
    }
}

/* ── Edit Employee (from list) ── */
window.editEmployee = async (id) => {
    try {
        const emp = await fetchData(`/crm/api/employees/${id}/`);
        document.getElementById('new-emp-name').value      = emp.name || '';
        document.getElementById('new-emp-email').value     = emp.email || '';
        document.getElementById('new-emp-role').value      = emp.role || '';
        document.getElementById('new-emp-address').value   = emp.address || '';
        document.getElementById('new-emp-phone').value     = emp.phone || '';
        document.getElementById('new-emp-dob').value       = emp.date_of_birth || '';
        document.getElementById('new-emp-bank-name').value = emp.bank_name || '';
        document.getElementById('new-emp-acc-no').value    = emp.bank_acc_no || '';
        document.getElementById('new-emp-ifsc').value      = emp.ifsc_code || '';
        const form = document.getElementById('add-employee-form');
        form.dataset.editId = id;
        document.getElementById('add-employee-modal-title').innerText = 'Edit Employee';
        document.getElementById('add-employee-submit-btn').innerText  = 'Save Changes';
        openModal('add-employee-modal');
    } catch (err) {
        console.error('Edit error:', err);
        alert('Could not load employee details.');
    }
};

/* ── Open Add Employee Modal ── */
window.openAddEmployeeModal = function () {
    const form = document.getElementById('add-employee-form');
    if (form) {
        form.reset();
        form.dataset.editId = '';
    }
    document.getElementById('add-employee-modal-title').innerText = 'Add New Employee';
    document.getElementById('add-employee-submit-btn').innerText  = 'Add Employee';
    openModal('add-employee-modal');
};

/* ── Add/Edit Employee Form Submit ── */
const addEmpForm = document.getElementById('add-employee-form');
if (addEmpForm) {
    addEmpForm.onsubmit = async (e) => {
        e.preventDefault();
        const editId = addEmpForm.dataset.editId;
        const url    = editId ? `/crm/api/employees/${editId}/` : '/crm/api/employee/add/';
        const method = editId ? 'PUT' : 'POST';

        const csrfEl = document.querySelector('[name=csrfmiddlewaretoken]');
        const csrf   = csrfEl ? csrfEl.value : getCookie('csrftoken');

        const data = {
            name:        document.getElementById('new-emp-name').value,
            email:       document.getElementById('new-emp-email').value,
            role:        document.getElementById('new-emp-role').value,
            address:     document.getElementById('new-emp-address').value,
            phone:       document.getElementById('new-emp-phone').value,
            dob:         document.getElementById('new-emp-dob').value,
            bank_name:   document.getElementById('new-emp-bank-name').value,
            bank_acc_no: document.getElementById('new-emp-acc-no').value,
            ifsc_code:   document.getElementById('new-emp-ifsc').value
        };

        try {
            const response = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrf },
                body: JSON.stringify(data)
            });
            const res = await response.json();
            if (response.ok) {
                closeModal('add-employee-modal');
                if (currentView === 'employee-list') switchView('employee-list');
                else window.location.reload();
            } else {
                alert('Error: ' + (res.error || 'Failed to save employee'));
            }
        } catch (err) {
            console.error('Save employee error:', err);
            alert('Server connection error.');
        }
    };
}

/* ═══════════════════ SWITCH VIEW ═══════════════════ */
async function switchView(view, arg = null) {
    currentView = view;

    const titles = {
        dashboard:       ['Dashboard',          `Welcome back, ${currentUsername}`],
        projects:        ['Projects',           'Manage your projects'],
        tasks:           ['Tasks',              'Track your work'],
        meetings:        ['Meetings',           'Schedule and manage meetings'],
        reminders:       ['Reminders',          'Stay on top of deadlines'],
        calendar:        ['Calendar',           'View your schedule'],
        timeline:        ['Timeline',           'Track your productivity'],
        projectDetails:  ['Project Details',    'View project information'],
        employee:        ['My Profile',         'Manage your profile'],
        'employee-list': ['Employee Directory', 'All team members']
    };

    if (titles[view]) {
        const titleEl    = document.getElementById('view-title');
        const subtitleEl = document.getElementById('view-subtitle');
        if (titleEl)    titleEl.innerText    = titles[view][0];
        if (subtitleEl) subtitleEl.innerText = titles[view][1];
    }

    document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
    const navItem = document.querySelector(
        `.nav-item[href*="/crm/${
            view === 'employee-list' ? 'employees/list-view/' :
            view === 'employee'      ? 'employee/' :
            view === 'dashboard'     ? '' :
            view + '/'
        }"]`
    );
    if (navItem) navItem.classList.add('active');

    const container = document.getElementById('view-container');
    if (!container) return;
    container.innerHTML = '<p style="text-align:center;padding:5rem;color:var(--primary)"><i data-lucide="loader-2" style="width:32px;height:32px;"></i></p>';
    lucide.createIcons();

    try {
        const viewFn = views[view];
        if (!viewFn) throw new Error(`View "${view}" not found.`);
        container.innerHTML = await viewFn(arg);
        lucide.createIcons();
    } catch (err) {
        console.error(err);
        container.innerHTML = `
            <div class="card" style="text-align:center;padding:3rem;">
                <i data-lucide="alert-triangle" style="width:48px;height:48px;color:var(--danger);margin-bottom:1rem"></i>
                <h3 style="margin-bottom:0.5rem;color:var(--text-heading)">Error Loading View</h3>
                <p style="color:var(--secondary)">${err.message}</p>
                <a class="btn btn-primary" style="margin-top:1rem;text-decoration:none;" href="/crm/">Go to Dashboard</a>
            </div>`;
        lucide.createIcons();
    }
}

/* ── Theme ── */
function toggleTheme() {
    const target = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', target);
    localStorage.setItem('crm-theme', target);
    updateThemeIcon();
}

function updateThemeIcon() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const icon   = document.getElementById('theme-icon');
    if (icon) { icon.setAttribute('data-lucide', isDark ? 'sun' : 'moon'); lucide.createIcons(); }
}

const savedTheme = localStorage.getItem('crm-theme') || 'light';
document.documentElement.setAttribute('data-theme', savedTheme);
setTimeout(updateThemeIcon, 100);

/* ── Picker ── */
function filterPicker(val, id) {
    const list = document.querySelector(`#${id} .picker-options-list`);
    if (!list) return;
    list.querySelectorAll('.picker-option').forEach(opt => {
        opt.style.display = (opt.getAttribute('data-name') || '').includes(val.toLowerCase()) ? 'flex' : 'none';
    });
}

function togglePicker(id) {
    const menu = document.getElementById(id);
    if (!menu) return;
    const wasShown = menu.classList.contains('show');
    document.querySelectorAll('.picker-menu').forEach(m => m.classList.remove('show'));
    if (!wasShown) menu.classList.add('show');
}

function selectProject(id, name) {
    document.getElementById('dash-project-select').value = id || '';
    document.getElementById('selected-project-name').innerText = name;
    document.getElementById('dash-picker-menu').classList.remove('show');
}

/* ── selectTaskProject ── */
function selectTaskProject(id, name) {
    console.log('selectTaskProject fired:', id, name);
    const hiddenInput = document.getElementById('task-project');
    if (hiddenInput) {
        hiddenInput.value = String(id);
        console.log('task-project hidden input set to:', hiddenInput.value);
    } else {
        console.error('task-project hidden input NOT FOUND in DOM');
    }
    const label = document.getElementById('task-selected-project-name');
    if (label) label.innerText = name;
    const menu = document.getElementById('task-picker-menu');
    if (menu) menu.classList.remove('show');
}

window.addEventListener('click', (e) => {
    if (!e.target.closest('.project-picker')) {
        document.querySelectorAll('.picker-menu').forEach(m => m.classList.remove('show'));
    }
});

/* ── Attendance ── */
async function handleAttendance() {
    if (!isCheckedIn) {
        const projId = document.getElementById('dash-project-select').value;
        if (!projId) { alert('Please select a project first!'); return; }
        const tasks   = await fetchData('/crm/api/tasks/');
        const pending = tasks.filter(t => t.project_id == projId && t.status === 'Pending');
        const list    = document.getElementById('checkin-task-list');
        list.innerHTML = pending.length
            ? pending.map(t => `<div class="task-option" onclick="selectCheckInTask(this,${t.id})"><div style="font-weight:700">${t.title}</div><div style="font-size:0.75rem;color:var(--secondary)">${t.priority} Priority</div></div>`).join('')
            : '<p style="text-align:center;padding:1rem;font-size:0.875rem;color:var(--secondary)">No pending tasks for this project.</p>';
        openModal('checkin-modal');
        document.getElementById('checkin-task-manual').value = '';
        selectedCheckInTaskId = null;
        lucide.createIcons();
    } else {
        if (activeTaskId || activeTaskTitle) {
            document.getElementById('checkout-active-task').style.display = 'block';
            document.getElementById('checkout-task-title').innerText = activeTaskTitle || 'Manual task';
        } else {
            document.getElementById('checkout-active-task').style.display = 'none';
        }
        document.getElementById('checkout-task-entry').style.display = 'block';
        document.getElementById('checkout-task-title-input').value   = '';
        document.getElementById('task-is-completed').checked         = false;
        document.getElementById('new-task-is-completed').checked     = false;
        openModal('checkout-modal');
        lucide.createIcons();
    }
}

function selectCheckInTask(el, id) {
    if (selectedCheckInTaskId === id) {
        el.classList.remove('selected');
        selectedCheckInTaskId = null;
    } else {
        document.querySelectorAll('.task-option').forEach(o => o.classList.remove('selected'));
        el.classList.add('selected');
        selectedCheckInTaskId = id;
    }
}

async function submitCheckIn() {
    const projId = document.getElementById('dash-project-select').value;
    const manual = document.getElementById('checkin-task-manual').value;
    try {
        await postData('/crm/api/attendance/toggle/', {
            project_id:     projId,
            task_id:        selectedCheckInTaskId,
            new_task_title: manual
        });
        closeModal('checkin-modal');
        if (currentView === 'dashboard') switchView('dashboard');
        else window.location.reload();
    } catch (err) {
        console.error('Check-in error:', err);
        alert('Error: ' + (err.error || JSON.stringify(err)));
    }
}

async function submitCheckOut() {
    try {
        await postData('/crm/api/attendance/toggle/', {
            task_completed:     document.getElementById('task-is-completed').checked,
            new_task_completed: document.getElementById('new-task-is-completed').checked,
            new_task_title:     document.getElementById('checkout-task-title-input').value
        });
        closeModal('checkout-modal');
        if (currentView === 'dashboard') switchView('dashboard');
        else window.location.reload();
    } catch (err) {
        console.error('Check-out error:', err);
        alert('Error: ' + (err.error || JSON.stringify(err)));
    }
}

/* ── Tasks ── */

/**
 * Validates if a task can be marked as completed
 * @param {Object} task - Task data object
 * @returns {Object} {valid: boolean, errors: string[]}
 */
function validateTaskCompletion(task) {
    const errors = [];

    if (!task) {
        errors.push('Task not found');
        return { valid: false, errors };
    }

    if (!task.title || task.title.trim().length === 0) {
        errors.push('Task title is required');
    }

    if (!task.project_id) {
        errors.push('Task must belong to a project');
    }

    if (!task.status || !['Pending', 'Completed'].includes(task.status)) {
        errors.push('Invalid task status');
    }

    return {
        valid: errors.length === 0,
        errors: errors
    };
}

/**
 * Handles task checkbox toggle with validation
 * @param {number} id - Task ID
 * @param {Event} event - Click event
 */
async function handleTaskToggle(id, event) {
    try {
        const container = event.target.closest('.task-checkbox-container');
        const taskItem = event.target.closest('.task-item');

        if (!container || !taskItem) {
            console.error('Task container not found');
            return;
        }

        // Get task data from the task item
        const taskTitle = taskItem.getAttribute('data-task-title') || taskItem.querySelector('.task-title')?.textContent || 'Unknown Task';
        const projectId = taskItem.getAttribute('data-project-id') || document.getElementById('dash-project-select')?.value;
        const isCurrentlyDone = container.classList.contains('done');
        const currentStatus = isCurrentlyDone ? 'Completed' : 'Pending';

        // Validate task before toggling
        const taskData = {
            id: id,
            title: taskTitle,
            project_id: projectId,
            status: currentStatus
        };

        const validation = validateTaskCompletion(taskData);
        if (!validation.valid) {
            const errorMsg = validation.errors.join('\n');
            console.error('Task validation failed:', errorMsg);
            alert('Cannot complete task:\n' + errorMsg);
            return;
        }

        // If marking as completed, show confirmation dialog
        if (!isCurrentlyDone) {
            // Revert checkbox first (UI will show it unchecked until confirmed)
            container.classList.remove('done');
            taskItem.classList.remove('is-done');

            // Show confirmation dialog
            showTaskConfirmation(taskTitle,
                // OnYes callback - mark as completed
                async () => {
                    container.classList.add('done');
                    createConfetti(event.clientX, event.clientY);
                    taskItem.classList.add('is-done');

                    setTimeout(async () => {
                        try {
                            const response = await postData(`/crm/api/tasks/toggle/${id}/`, {});

                            if (response.status === 'success') {
                                console.log(`Task completed: ${response.message}`);
                                showTaskMessage(taskTitle, 'success', 'Completed', 5000);
                                switchView(currentView);
                            } else if (response.error) {
                                throw new Error(response.error);
                            }
                        } catch (err) {
                            console.error('Error completing task:', err);
                            container.classList.remove('done');
                            taskItem.classList.remove('is-done');
                            showTaskMessage(taskTitle, 'error', 'Completed', 4000);
                            alert('Error completing task: ' + (err.message || err.error || 'Unknown error'));
                        }
                    }, 600);
                },
                // OnNo callback - cancel
                () => {
                    console.log('Task completion cancelled');
                    showTaskMessage(taskTitle, 'info', 'Pending', 3000);
                }
            );
        } else {
            // Reopen task (toggle back to Pending) - no confirmation needed
            try {
                const response = await postData(`/crm/api/tasks/toggle/${id}/`, {});

                if (response.status === 'success') {
                    console.log(`Task reopened: ${response.message}`);
                    showTaskMessage(taskTitle, 'success', 'Pending', 4000);
                    switchView(currentView);
                } else if (response.error) {
                    throw new Error(response.error);
                }
            } catch (err) {
                console.error('Error reopening task:', err);
                showTaskMessage(taskTitle, 'error', 'Pending', 4000);
                alert('Error reopening task: ' + (err.message || err.error || 'Unknown error'));
            }
        }
    } catch (err) {
        console.error('Unexpected error in handleTaskToggle:', err);
        alert('Unexpected error: ' + err.message);
    }
}

function createConfetti(x, y) {
    const colors = ['#6366f1', '#10b981', '#f59e0b', '#ef4444'];
    for (let i = 0; i < 15; i++) {
        const el = document.createElement('div');
        el.className  = 'confetti';
        el.style.cssText = `left:${x - 10 + Math.random() * 20}px;top:${y - 10 + Math.random() * 20}px;background:${colors[Math.floor(Math.random() * colors.length)]};position:fixed`;
        document.body.appendChild(el);
        const angle = Math.random() * Math.PI * 2;
        const dist  = 50 + Math.random() * 50;
        el.animate(
            [
                { transform: 'translate(0,0) scale(1)', opacity: 1 },
                { transform: `translate(${Math.cos(angle) * dist}px,${Math.sin(angle) * dist}px) scale(0)`, opacity: 0 }
            ],
            { duration: 600, easing: 'cubic-bezier(0,0,0.2,1)' }
        );
        setTimeout(() => el.remove(), 600);
    }
}

/* ── Load all projects into allProjects ── */
async function loadAllProjects() {
    try {
        allProjects = await fetchData('/crm/api/projects/');
        console.log('allProjects loaded:', allProjects.length);
    } catch (err) {
        console.error('Failed to load projects:', err);
        allProjects = [];
    }
}

/* ── Build picker HTML from allProjects ── */
function buildTaskPickerHTML() {
    if (!allProjects.length) {
        return '<div style="padding:1rem;text-align:center;color:var(--secondary);font-size:0.875rem;">No projects found. Create a project first.</div>';
    }
    return allProjects.map(p =>
        `<div class="picker-option" onclick="selectTaskProject(${p.id}, '${p.name.replace(/'/g, "\\'")}')">
            <div class="proj-icon">${p.name[0].toUpperCase()}</div>
            <span>${p.name}</span>
        </div>`
    ).join('');
}

/* ── editTask ── now accepts assigneeId as 8th argument ── */
function editTask(id, title, desc, prio, pid, pname, link, assigneeId) {
    document.getElementById('task-id').value                        = id;
    document.getElementById('task-title').value                     = title;
    document.getElementById('task-desc').value                      = desc;
    document.getElementById('task-priority').value                  = prio;
    document.getElementById('task-project').value                   = pid;
    document.getElementById('task-selected-project-name').innerText = pname;
    document.getElementById('task-link').value                      = link || '';

    const creatorDisplayEl = document.getElementById('task-creator-display');
    if (creatorDisplayEl) creatorDisplayEl.value = currentUsername;

    document.getElementById('task-modal-title').innerText = 'Edit Task';
    document.getElementById('task-picker-menu').innerHTML = buildTaskPickerHTML();

    document.getElementById('assignee-container').style.display = 'block';
    populateAssigneeDropdown(assigneeId);

    openModal('task-modal');
}

/* ── openTaskModal ── */
async function openTaskModal() {
    if (!allProjects.length) await loadAllProjects();

    const form = document.getElementById('task-form');
    if (form) form.reset();

    document.getElementById('task-id').value                        = '';
    document.getElementById('task-project').value                   = '';
    document.getElementById('task-selected-project-name').innerText = 'Select Project';
    document.getElementById('task-modal-title').innerText           = 'Add New Task';
    document.getElementById('task-picker-menu').innerHTML           = buildTaskPickerHTML();

    const creatorDisplayEl = document.getElementById('task-creator-display');
    if (creatorDisplayEl) creatorDisplayEl.value = currentUsername;

    document.getElementById('assignee-container').style.display = 'block';
    populateAssigneeDropdown(null);

    openModal('task-modal');
}

/* ── Populate Assignee Dropdown ── pre-selects selectedId if provided ── */
async function populateAssigneeDropdown(selectedId = null) {
    try {
        const data   = await fetchData('/crm/api/employees/list/');
        const select = document.getElementById('task-assignee');
        if (!select) return;

        select.innerHTML = '<option value="">Self (Assign to me)</option>';
        (data.employees || []).forEach(emp => {
            const option       = document.createElement('option');
            const empUserId = emp.user_id || emp.id;
            option.value       = empUserId;
            option.textContent = emp.name;
            /* Pre-select the current assignee when editing */
            if (selectedId && String(empUserId) === String(selectedId)) {
                option.selected = true;
            }
            select.appendChild(option);
        });
    } catch (err) {
        console.error('Could not load employees for assignee dropdown:', err);
    }
}

/* ── taskForm.onsubmit ── */
document.addEventListener('DOMContentLoaded', () => {

    /* Load projects immediately on page load */
    loadAllProjects();

    const taskForm = document.getElementById('task-form');
    if (taskForm) {
        taskForm.onsubmit = async (e) => {
            e.preventDefault();

            const id         = document.getElementById('task-id').value;
            const project_id = document.getElementById('task-project').value;
            const title      = document.getElementById('task-title').value.trim();

            console.log('Submitting task — project_id:', project_id, '| title:', title);

            if (!project_id) {
                alert('Please select a project from the picker before saving.');
                return;
            }
            if (!title) {
                alert('Please enter a task title.');
                return;
            }

            const assigneeEl = document.getElementById('task-assignee');

            const data = {
                project_id:  project_id,
                title:       title,
                description: document.getElementById('task-desc').value,
                link:        document.getElementById('task-link').value,
                priority:    document.getElementById('task-priority').value,
                /* KEY FIX: use assignee_id to match Django view's data.get('assignee_id') */
                assignee_id: assigneeEl ? (assigneeEl.value || null) : null
            };

            try {
                await postData(
                    id ? `/crm/api/tasks/update/${id}/` : '/crm/api/tasks/add/',
                    data
                );
                closeModal('task-modal');
                switchView(currentView);
            } catch (err) {
                console.error('Task save error:', err);
                alert('Error saving task: ' + (err.error || JSON.stringify(err)));
            }
        };
    }
});

/* ── Projects ── */
async function openProjectModal(id) {
    const form = document.getElementById('project-form');
    if (form) form.reset();
    document.getElementById('project-id').value              = id || '';
    document.getElementById('project-modal-title').innerText = id ? 'Edit Project' : 'New Project';
    if (id) {
        const p = allProjects.find(px => px.id == id);
        if (p) {
            document.getElementById('project-name').value  = p.name;
            document.getElementById('project-start').value = p.start_date ? p.start_date.split('T')[0] : '';
            document.getElementById('project-end').value   = p.end_date   ? p.end_date.split('T')[0]   : '';
            document.getElementById('project-desc').value  = p.description   || '';
            document.getElementById('project-url').value   = p.bug_sheet_url || '';
        }
    }
    openModal('project-modal');
}

const projForm = document.getElementById('project-form');
if (projForm) {
    projForm.onsubmit = async (e) => {
        e.preventDefault();
        const id   = document.getElementById('project-id').value;
        const data = {
            name:          document.getElementById('project-name').value,
            start_date:    document.getElementById('project-start').value,
            end_date:      document.getElementById('project-end').value,
            description:   document.getElementById('project-desc').value,
            bug_sheet_url: document.getElementById('project-url').value
        };
        try {
            await postData(id ? `/crm/api/projects/update/${id}/` : '/crm/api/projects/add/', data);
            closeModal('project-modal');
            await loadAllProjects();
            if (currentView === 'projects') switchView('projects');
            else window.location.href = '/crm/projects/';
        } catch (err) {
            console.error('Project save error:', err);
            alert('Error: ' + (err.error || JSON.stringify(err)));
        }
    };
}

async function deleteProject(id) {
    if (confirm('Delete this project?')) {
        try {
            await postData(`/crm/api/projects/delete/${id}/`, {});
            await loadAllProjects();
            if (currentView === 'projects') switchView('projects');
            else window.location.href = '/crm/projects/';
        } catch (err) {
            console.error('Delete project error:', err);
            alert('Error: ' + (err.error || JSON.stringify(err)));
        }
    }
}

/* ── Meetings ── */
function openMeetingModal(id, title, dt, pid) {
    const form = document.getElementById('meeting-form');
    if (form) form.reset();
    document.getElementById('meeting-id').value              = id || '';
    document.getElementById('meeting-modal-title').innerText = id ? 'Edit Meeting' : 'Schedule Meeting';
    document.getElementById('meeting-project').innerHTML =
        '<option value="">Select Project (Optional)</option>' +
        allProjects.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
    if (id) {
        document.getElementById('meeting-title').value    = title;
        document.getElementById('meeting-datetime').value = dt.slice(0, 16);
        document.getElementById('meeting-project').value  = pid || '';
    }
    openModal('meeting-modal');
}

const meetingForm = document.getElementById('meeting-form');
if (meetingForm) {
    meetingForm.onsubmit = async (e) => {
        e.preventDefault();
        const id   = document.getElementById('meeting-id').value;
        const data = {
            title:      document.getElementById('meeting-title').value,
            datetime:   document.getElementById('meeting-datetime').value,
            project_id: document.getElementById('meeting-project').value
        };
        try {
            await postData(id ? `/crm/api/meetings/update/${id}/` : '/crm/api/meetings/add/', data);
            closeModal('meeting-modal');
            switchView(currentView);
        } catch (err) {
            console.error('Meeting save error:', err);
            alert('Error: ' + (err.error || JSON.stringify(err)));
        }
    };
}

function openMeetingNoteModal(id, notes) {
    document.getElementById('meeting-note-id').value        = id;
    document.getElementById('meeting-note-editor').innerHTML = notes || '';
    openModal('meeting-note-modal');
}

async function submitMeetingNote() {
    const id    = document.getElementById('meeting-note-id').value;
    const notes = document.getElementById('meeting-note-editor').innerHTML;
    try {
        await postData(`/crm/api/meetings/notes/${id}/update/`, { notes });
        closeModal('meeting-note-modal');
        switchView(currentView);
    } catch (err) {
        console.error('Meeting note error:', err);
        alert('Error: ' + (err.error || JSON.stringify(err)));
    }
}

async function deleteMeeting(id) {
    if (confirm('Delete meeting?')) {
        try {
            await postData(`/crm/api/meetings/delete/${id}/`, {});
            switchView(currentView);
        } catch (err) {
            console.error('Delete meeting error:', err);
            alert('Error: ' + (err.error || JSON.stringify(err)));
        }
    }
}

/* ── Reminders ── */
function openReminderModal(id, title, dt, pid, desc) {
    const form = document.getElementById('reminder-form');
    if (form) form.reset();
    document.getElementById('reminder-id').value              = id || '';
    document.getElementById('reminder-modal-title').innerText = id ? 'Edit Reminder' : 'Schedule Reminder';
    document.getElementById('reminder-project').innerHTML =
        '<option value="">Select Project (Optional)</option>' +
        allProjects.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
    if (id) {
        document.getElementById('reminder-title').value       = title;
        document.getElementById('reminder-datetime').value    = dt.slice(0, 16);
        document.getElementById('reminder-project').value     = pid || '';
        document.getElementById('reminder-description').value = desc || '';
    }
    openModal('reminder-modal');
}

const reminderForm = document.getElementById('reminder-form');
if (reminderForm) {
    reminderForm.onsubmit = async (e) => {
        e.preventDefault();
        const id   = document.getElementById('reminder-id').value;
        const data = {
            title:       document.getElementById('reminder-title').value,
            datetime:    document.getElementById('reminder-datetime').value,
            project_id:  document.getElementById('reminder-project').value,
            description: document.getElementById('reminder-description').value
        };
        try {
            await postData(id ? `/crm/api/reminders/update/${id}/` : '/crm/api/reminders/add/', data);
            closeModal('reminder-modal');
            switchView(currentView);
        } catch (err) {
            console.error('Reminder save error:', err);
            alert('Error: ' + (err.error || JSON.stringify(err)));
        }
    };
}

async function toggleReminder(id) {
    try {
        await postData(`/crm/api/reminders/toggle/${id}/`, {});
        switchView(currentView);
    } catch (err) {
        console.error('Toggle reminder error:', err);
        alert('Error: ' + (err.error || JSON.stringify(err)));
    }
}

async function deleteReminder(id) {
    if (confirm('Delete reminder?')) {
        try {
            await postData(`/crm/api/reminders/delete/${id}/`, {});
            switchView(currentView);
        } catch (err) {
            console.error('Delete reminder error:', err);
            alert('Error: ' + (err.error || JSON.stringify(err)));
        }
    }
}

/* ── Attendance Edit ── */
function openAttendanceModal(log) {
    document.getElementById('edit-attendance-id').value  = log.id;
    document.getElementById('edit-check-in').value       = log.check_in_raw;
    document.getElementById('edit-check-out-date').value = log.check_out_date_raw || log.date;
    document.getElementById('edit-check-out').value      = log.check_out_raw || '';
    openModal('attendance-modal');
}

const attendanceForm = document.getElementById('attendance-form');
if (attendanceForm) {
    attendanceForm.onsubmit = async (e) => {
        e.preventDefault();
        const id   = document.getElementById('edit-attendance-id').value;
        const data = {
            check_in:       document.getElementById('edit-check-in').value,
            check_out:      document.getElementById('edit-check-out').value || 'Active',
            check_out_date: document.getElementById('edit-check-out-date').value
        };
        try {
            await postData(`/crm/api/attendance/update/${id}/`, data);
            closeModal('attendance-modal');
            switchView(currentView);
        } catch (err) {
            console.error('Attendance update error:', err);
            alert('Error: ' + (err.error || JSON.stringify(err)));
        }
    };
}

/* ── Leave ── */
async function openLeaveModal() {
    const form = document.getElementById('leave-form');
    if (form) form.reset();

    const employeeSelect = document.getElementById('leave-employee');
    if (employeeSelect) {
        employeeSelect.innerHTML = '<option value="">Select employee</option>';
        try {
            const data = await fetchData('/crm/api/employees/list/');
            (data.employees || []).forEach(emp => {
                const option = document.createElement('option');
                option.value = emp.user_id || emp.id;
                option.textContent = emp.name || emp.email || `Employee ${option.value}`;
                employeeSelect.appendChild(option);
            });
        } catch (err) {
            console.error('Could not load employees for leave form:', err);
        }
    }

    openModal('leave-modal');
}

const leaveForm = document.getElementById('leave-form');
if (leaveForm) {
    leaveForm.onsubmit = async (e) => {
        e.preventDefault();
        const employeeSelect = document.getElementById('leave-employee');
        const data = {
            date:   document.getElementById('leave-date').value,
            reason: document.getElementById('leave-reason').value
        };

        if (employeeSelect) {
            if (!employeeSelect.value) {
                alert('Please select an employee.');
                return;
            }
            data.user_id = employeeSelect.value;
        }

        try {
            await postData('/crm/api/leaves/apply/', data);
            closeModal('leave-modal');
            switchView(currentView);
        } catch (err) {
            console.error('Leave apply error:', err);
            alert('Error: ' + (err.error || JSON.stringify(err)));
        }
    };
}

/* ── Chart ── */
function renderWorkChart(data) {
    const ctx = document.getElementById('workChart');
    if (!ctx) return;
    new Chart(ctx.getContext('2d'), {
        type: 'bar',
        data: {
            labels: data.map(d => d.label),
            datasets: [{
                label:           'Hours Worked',
                data:            data.map(d => d.hours),
                backgroundColor: 'rgba(99,102,241,0.5)',
                borderColor:     '#6366f1',
                borderWidth:     2,
                borderRadius:    8,
                barThickness:    30
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, grid: { display: false }, ticks: { color: '#64748b' } },
                x: { grid: { display: false },                    ticks: { color: '#64748b' } }
            }
        }
    });
}

/* ── Project Tabs ── */
function switchProjectTab(tab) {
    document.querySelectorAll('.stat-card').forEach(c => c.style.border = '1px solid var(--border)');
    const card = document.getElementById(`tab-${tab}`);
    if (card) card.style.border = '2px solid var(--primary)';

    const c   = document.getElementById('project-tab-content');
    const d   = window.currentProjectDetails;
    const n   = window.currentProjectNotes;
    const pid = window.currentProjectId;
    if (!c) return;

    if (tab === 'logs') {
        c.innerHTML = `
        <div class="card">
            <div class="card-header"><h4>Timeline & Attendance Logs</h4></div>
            <div style="overflow-x:auto;">
                <table class="data-table">
                    <thead><tr><th>Date</th><th>Check In</th><th>Check Out</th><th>Duration</th><th>Notes</th></tr></thead>
                    <tbody>
                        ${d.logs.length
                            ? d.logs.map(l => `<tr><td>${l.date}</td><td>${l.check_in}</td><td>${l.check_out}</td><td>${l.duration}h</td><td>${l.notes}</td></tr>`).join('')
                            : '<tr><td colspan="5" style="text-align:center">No logs found.</td></tr>'}
                    </tbody>
                </table>
            </div>
        </div>`;

    } else if (tab === 'tasks') {
        window.renderProjectTasks = function (filter) {
            let tasks = window.currentProjectDetails.tasks;
            if (filter !== 'All') tasks = tasks.filter(t => t.status === filter);
            document.getElementById('project-task-list-container').innerHTML = tasks.length
                ? tasks.map(t => {
                    const done = t.status === 'Completed';
                    return `
                    <div class="task-item ${done ? 'is-done' : ''}" id="task-${t.id}">
                        <div class="task-checkbox-container ${done ? 'done' : ''}" onclick="handleTaskToggle(${t.id},event)">
                            <i data-lucide="check" style="width:16px;height:16px;"></i>
                        </div>
                        <div class="task-body" style="flex:1">
                            <div class="task-title" style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                                ${t.title} <span class="priority-badge priority-${t.priority.toLowerCase()}">${t.priority}</span>
                            </div>
                            <div style="font-size:0.8rem;color:var(--secondary);margin-top:0.4rem">${t.description || ''}</div>
                            <div style="font-size:0.75rem;color:var(--secondary);margin-top:0.4rem">${done ? 'Done: ' + (t.completed_at || '') : 'Created: ' + t.created_at}</div>
                            <div style="font-size:0.75rem;color:var(--secondary);margin-top:0.25rem;display:flex;gap:0.5rem;flex-wrap:wrap;">
                                <span class="user-badge">Created by: ${t.creator_name || '—'}</span>
                                <span class="user-badge">Assigned to: ${t.assignee_name || 'Self'}</span>
                            </div>
                            <div style="margin-top:0.5rem;display:flex;gap:0.5rem;">
                                <button class="btn btn-outline btn-sm"
                                    onclick="editTask(
                                        ${t.id},
                                        '${(t.title || '').replace(/'/g, "\\'")}',
                                        '${(t.description || '').replace(/'/g, "\\'")}',
                                        '${t.priority}',
                                        ${t.project_id},
                                        '${(t.project_name || '').replace(/'/g, "\\'")}',
                                        '${(t.link || '').replace(/'/g, "\\'")}',
                                        '${t.assignee_id || ''}'
                                    )">
                                    <i data-lucide="edit-3" style="width:14px;height:14px;"></i> Edit
                                </button>
                            </div>
                        </div>
                    </div>`;
                }).join('')
                : '<p style="text-align:center;color:var(--secondary);padding:2rem">No tasks found.</p>';

            document.querySelectorAll('.task-filter-btn').forEach(b => {
                b.style.border = '1px solid var(--border)';
                b.style.color  = 'var(--text-heading)';
            });
            const ab = document.getElementById('filter-' + filter);
            if (ab) { ab.style.border = '2px solid var(--primary)'; ab.style.color = 'var(--primary)'; }
            lucide.createIcons();
        };

        c.innerHTML = `
        <div class="card">
            <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;">
                <h4 style="margin:0">Tasks</h4>
                <div style="display:flex;gap:0.5rem;">
                    <button id="filter-All"       class="btn btn-outline btn-sm task-filter-btn" onclick="renderProjectTasks('All')">All</button>
                    <button id="filter-Pending"   class="btn btn-outline btn-sm task-filter-btn" onclick="renderProjectTasks('Pending')">Pending</button>
                    <button id="filter-Completed" class="btn btn-outline btn-sm task-filter-btn" onclick="renderProjectTasks('Completed')">Completed</button>
                </div>
            </div>
            <div class="task-list" id="project-task-list-container"></div>
        </div>`;
        setTimeout(() => renderProjectTasks('All'), 0);

    } else if (tab === 'notes') {
        window.editProjectNote = function (noteId) {
            const note = window.currentProjectNotes.find(x => x.id === noteId);
            if (note) {
                document.getElementById('note-id').value          = note.id;
                document.getElementById('note-title').value       = note.title;
                document.getElementById('note-content').innerHTML = note.content;
                document.getElementById('note-submit-btn').innerText              = 'Update Note';
                document.getElementById('note-form-container').style.display     = 'block';
            }
        };
        window.viewProjectNote = function (noteId) {
            const note = window.currentProjectNotes.find(x => x.id === noteId);
            if (note) {
                document.getElementById('note-view-title').innerText   = note.title;
                document.getElementById('note-view-content').innerHTML = note.content;
                openModal('note-view-modal');
            }
        };
        c.innerHTML = `
        <div class="card">
            <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;">
                <h4 style="margin:0">Project Notes & Credentials</h4>
                <button class="btn btn-primary btn-sm" onclick="
                    document.getElementById('note-form-container').style.display='block';
                    document.getElementById('note-submit-btn').innerText='Save Note';
                    document.getElementById('note-id').value='';
                    document.getElementById('note-title').value='';
                    document.getElementById('note-content').innerHTML='';
                ">Add Note</button>
            </div>
            <div id="note-form-container" style="display:none;margin-bottom:1.5rem;border:1px solid var(--border);border-radius:12px;padding:1rem;">
                <input type="hidden" id="note-id" value="">
                <input type="text"   id="note-title" class="form-control" placeholder="Note Title" style="margin-bottom:1rem">
                <div id="note-content" contenteditable="true"
                    style="min-height:150px;border:1px solid var(--border);border-radius:8px;padding:0.75rem;font-size:0.875rem;outline:none;background:var(--card);color:var(--text-body);"></div>
                <div style="margin-top:1rem;display:flex;gap:1rem;">
                    <button class="btn btn-outline" style="flex:1" onclick="document.getElementById('note-form-container').style.display='none'">Cancel</button>
                    <button id="note-submit-btn" class="btn btn-primary" style="flex:1" onclick="saveProjectNote(${pid})">Save Note</button>
                </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:1rem;">
                ${n.length ? n.map(note => `
                    <div style="background:var(--bg);border:1px solid var(--border);border-radius:12px;padding:1.25rem;display:flex;flex-direction:column;">
                        <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:0.75rem">
                            <h5 style="font-size:1rem;font-weight:700;color:var(--text-heading);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${note.title}">${note.title}</h5>
                            <div style="display:flex;gap:0.25rem;flex-shrink:0;">
                                <button class="btn-outline" style="padding:0.25rem;border:none;color:var(--text-heading)" onclick="viewProjectNote(${note.id})"><i data-lucide="maximize" style="width:16px;height:16px"></i></button>
                                <button class="btn-outline" style="padding:0.25rem;border:none;color:var(--primary)"      onclick="editProjectNote(${note.id})"><i data-lucide="edit-3"   style="width:16px;height:16px"></i></button>
                                <button class="btn-outline" style="padding:0.25rem;border:none;color:var(--danger)"       onclick="deleteProjectNote(${pid},${note.id})"><i data-lucide="trash-2" style="width:16px;height:16px"></i></button>
                            </div>
                        </div>
                        <div style="font-size:0.875rem;color:var(--text-body);line-height:1.6;flex:1;overflow-y:auto;max-height:200px;">${note.content}</div>
                        <div style="font-size:0.65rem;color:var(--secondary);margin-top:1rem;text-transform:uppercase;font-weight:700">Added: ${note.created_at.split('T')[0]}</div>
                    </div>`).join('')
                : '<div style="grid-column:1/-1;text-align:center;padding:1rem;color:var(--secondary)">No notes added yet.</div>'}
            </div>
        </div>`;

    } else if (tab === 'meetings') {
        c.innerHTML = `
        <div class="card">
            <div class="card-header"><h4>Meetings</h4></div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:1rem;">
                ${d.meetings.length ? d.meetings.map(m => `
                    <div style="background:var(--bg);border:1px solid var(--border);border-radius:12px;padding:1.25rem">
                        <h4 style="margin-bottom:0.5rem">${m.title}</h4>
                        <p style="font-size:0.875rem;color:var(--text-body)">${m.notes || 'No notes available'}</p>
                    </div>`).join('')
                : '<p style="color:var(--secondary);padding:1rem">No meetings found.</p>'}
            </div>
        </div>`;

    } else if (tab === 'files') {
        c.innerHTML = `
        <div class="card">
            <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;">
                <h4 style="margin:0">Project Files</h4>
                <div>
                    <input type="file" id="project-file-input" style="display:none"
                        onchange="const n=prompt('Display Name (Optional):',this.files[0].name);if(n!==null)uploadProjectFile(${pid},this.files[0],n)">
                    <button class="btn btn-primary btn-sm" onclick="document.getElementById('project-file-input').click()">
                        <i data-lucide="upload" style="width:14px;height:14px;margin-right:4px"></i> Upload File
                    </button>
                </div>
            </div>
            <div style="overflow-x:auto;">
                <table class="data-table">
                    <thead><tr><th>File Name</th><th>Type</th><th>Size</th><th>Uploaded</th><th style="text-align:right">Actions</th></tr></thead>
                    <tbody>
                        ${d.files.length ? d.files.map(f => `
                            <tr>
                                <td><div style="display:flex;align-items:center;gap:0.75rem">
                                    <div style="background:rgba(99,102,241,0.1);color:var(--primary);padding:0.5rem;border-radius:8px;">
                                        <i data-lucide="file-text" style="width:18px;height:18px"></i>
                                    </div>
                                    <span style="font-weight:600">${f.name}</span>
                                </div></td>
                                <td><span class="project-tag">${f.extension || 'FILE'}</span></td>
                                <td>${(f.size / 1024).toFixed(1)} KB</td>
                                <td>${new Date(f.created_at).toLocaleDateString()}</td>
                                <td style="text-align:right">
                                    <div style="display:flex;gap:0.5rem;justify-content:flex-end">
                                        <a href="${f.url}" target="_blank" class="btn btn-outline btn-sm"><i data-lucide="eye"      style="width:14px"></i></a>
                                        <a href="${f.url}" download="${f.name}" class="btn btn-outline btn-sm"><i data-lucide="download" style="width:14px"></i></a>
                                        <button class="btn btn-outline btn-sm" onclick="editProjectFile(${pid},${f.id},'${f.name.replace(/'/g, "\\'")}')"><i data-lucide="edit-3"  style="width:14px"></i></button>
                                        <button class="btn btn-outline btn-sm" style="color:var(--danger)" onclick="deleteProjectFile(${pid},${f.id})"><i data-lucide="trash-2" style="width:14px"></i></button>
                                    </div>
                                </td>
                            </tr>`).join('')
                        : '<tr><td colspan="5" style="text-align:center;padding:2rem;color:var(--secondary)">No files uploaded yet.</td></tr>'}
                    </tbody>
                </table>
            </div>
        </div>`;
    }
    lucide.createIcons();
}

/* ── Project Files ── */
async function uploadProjectFile(projectId, file, customName) {
    if (!file) return;
    const fd = new FormData();
    fd.append('files', file);
    if (customName) fd.append('name', customName);
    const resp = await fetch(`/crm/api/projects/${projectId}/files/upload/`, {
        method:  'POST',
        headers: { 'X-CSRFToken': getCookie('csrftoken') },
        body:    fd
    });
    const res = await resp.json();
    if (res.status === 'success') {
        window.currentProjectDetails = await fetchData(`/crm/api/projects/${projectId}/detail/`);
        switchProjectTab('files');
    } else {
        alert('Upload failed: ' + (res.message || 'Unknown error'));
    }
}

async function editProjectFile(projectId, fileId, currentName) {
    const newName = prompt('Edit File Name:', currentName);
    if (newName && newName !== currentName) {
        const res = await postData(`/crm/api/projects/files/${fileId}/update/`, { name: newName });
        if (res.status === 'success') {
            window.currentProjectDetails = await fetchData(`/crm/api/projects/${projectId}/detail/`);
            switchProjectTab('files');
        } else {
            alert('Error: ' + res.error);
        }
    }
}

async function deleteProjectFile(projectId, fileId) {
    if (confirm('Delete this file?')) {
        const res = await postData(`/crm/api/projects/files/${fileId}/delete/`, {});
        if (res.status === 'success') {
            window.currentProjectDetails = await fetchData(`/crm/api/projects/${projectId}/detail/`);
            switchProjectTab('files');
        } else {
            alert('Delete failed: ' + (res.message || 'Unknown error'));
        }
    }
}

async function saveProjectNote(projectId) {
    const noteId  = document.getElementById('note-id').value;
    const title   = document.getElementById('note-title').value;
    const content = document.getElementById('note-content').innerHTML;
    if (!title) { alert('Note title is required!'); return; }
    if (noteId) await postData(`/crm/api/projects/notes/${noteId}/delete/`, {});
    await postData(`/crm/api/projects/${projectId}/notes/`, { title, content });
    switchView('projectDetails', projectId);
}

async function deleteProjectNote(projectId, noteId) {
    if (confirm('Delete note?')) {
        await postData(`/crm/api/projects/notes/${noteId}/delete/`, {});
        switchView('projectDetails', projectId);
    }
}

/* ── Employee Edit (own profile) ── */
async function openEmployeeEditModal() {
    try {
        const emp = await fetchData('/crm/api/employee/profile/');
        const map = {
            'emp-name':      emp.name,
            'emp-email':     emp.email,
            'emp-phone':     emp.phone,
            'emp-dob':       emp.date_of_birth,
            'emp-address':   emp.address,
            'emp-bank-name': emp.bank_name,
            'emp-branch':    emp.branch,
            'emp-acc-no':    emp.bank_acc_no,
            'emp-ifsc':      emp.ifsc_code
        };
        for (const [id, val] of Object.entries(map)) {
            const el = document.getElementById(id);
            if (el) el.value = val || '';
        }
        openModal('employee-modal');
    } catch (err) {
        alert('Unable to load employee data');
    }
}

const empForm = document.getElementById('employee-form');
if (empForm) {
    empForm.onsubmit = async (e) => {
        e.preventDefault();
        const data = {
            name:          document.getElementById('emp-name').value,
            email:         document.getElementById('emp-email').value,
            phone:         document.getElementById('emp-phone').value,
            date_of_birth: document.getElementById('emp-dob').value,
            address:       document.getElementById('emp-address').value,
            bank_name:     document.getElementById('emp-bank-name').value,
            branch:        document.getElementById('emp-branch').value,
            bank_acc_no:   document.getElementById('emp-acc-no').value,
            ifsc_code:     document.getElementById('emp-ifsc').value
        };
        try {
            await postData('/crm/api/employee/update/', data);
            closeModal('employee-modal');
            switchView('employee');
        } catch (err) {
            console.error('Employee update error:', err);
            alert('Failed to update profile: ' + (err.error || JSON.stringify(err)));
        }
    };
}

/* ── Modal Helpers ── */
function openModal(id)  { document.getElementById(id).style.display = 'flex'; lucide.createIcons(); }
function closeModal(id) { document.getElementById(id).style.display = 'none'; }