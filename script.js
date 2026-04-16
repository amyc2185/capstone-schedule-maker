// =========================
// Schedule Maker - Multi-Day Calendar with One-Day Scheduling Logic
// =========================

// Master data
let tasks = [];          // Flexible tasks assigned to a specific date
let activities = [];     // Fixed activities assigned to a specific date
let selectedDate = null; // Currently selected calendar date
let dateScheduleOverrides = {};

let taskIdCounter = 1;
let activityIdCounter = 1;
const DEFAULT_SCHEDULE_START = '07:00';
const DEFAULT_SCHEDULE_END = '23:00';
const STORAGE_KEY = 'schedule-maker-data';

// -------------------------
// Utility functions
// -------------------------

function pad(num) {
    return String(num).padStart(2, '0');
}

function formatDate(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDateLocal(dateString) {
    const [year, month, day] = dateString.split('-').map(Number);
    return new Date(year, month - 1, day);
}

function addDays(date, days) {
    const newDate = new Date(date);
    newDate.setDate(newDate.getDate() + days);
    return newDate;
}

function timeToMinutes(t) {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
}

function timeToTimeStringAMPM(totalMinutes) {
    let minutes = totalMinutes % 1440;
    if (minutes < 0) {
        minutes += 1440;
    }

    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    const period = hours < 12 ? 'AM' : 'PM';
    const hourIn12HourFormat = hours % 12 === 0 ? 12 : hours % 12;

    return `${hourIn12HourFormat}:${String(mins).padStart(2, '0')}${period}`;
}

function formatHourToAMPM(hour) {
    const period = hour >= 12 ? 'PM' : 'AM';
    const hourIn12HourFormat = hour % 12 === 0 ? 12 : hour % 12;
    return `${hourIn12HourFormat}:00${period}`;
}

function roundUpToFive(minutes) {
    return Math.ceil(minutes / 5) * 5;
}

function getToday() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function getCalendarStartDate() {
    const today = getToday();
    const dayOfWeek = today.getDay(); // Sunday = 0
    return addDays(today, -dayOfWeek);
}

function getVisibleCalendarDates() {
    const start = getCalendarStartDate();
    const dates = [];

    for (let i = 0; i < 14; i++) {
        dates.push(formatDate(addDays(start, i)));
    }

    return dates;
}

function getDisplayDateLabel(dateString) {
    const date = parseDateLocal(dateString);
    return date.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric'
    });
}

function isPastDate(dateString) {
    return parseDateLocal(dateString) < getToday();
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function getDefaultScheduleWindow() {
    return {
        start: DEFAULT_SCHEDULE_START,
        end: DEFAULT_SCHEDULE_END
    };
}

function getScheduleWindow(dateString) {
    return dateScheduleOverrides[dateString] || getDefaultScheduleWindow();
}

function getMatchingDatesForScheduleRule(dateString, applyMode) {
    const visibleDates = getVisibleCalendarDates();
    const targetDate = parseDateLocal(dateString);

    if (applyMode === 'weekly') {
        return visibleDates.filter(visibleDate => {
            const currentDate = parseDateLocal(visibleDate);
            return currentDate >= targetDate && currentDate.getDay() === targetDate.getDay();
        });
    }

    if (applyMode === 'weekdays') {
        return visibleDates.filter(visibleDate => {
            const currentDate = parseDateLocal(visibleDate);
            const day = currentDate.getDay();
            return currentDate >= targetDate && day >= 1 && day <= 5;
        });
    }

    if (applyMode === 'all-days') {
        return visibleDates.filter(visibleDate => parseDateLocal(visibleDate) >= targetDate);
    }

    return [dateString];
}

function refreshPlannerView() {
    updateDueDateOptions();
    updateDeadlinesList();
    renderCalendar();
    updateTasksDisplay();

    const visibleDates = getVisibleCalendarDates();
    const todayString = formatDate(getToday());
    const nextSelectedDate =
        selectedDate && visibleDates.includes(selectedDate) && !isPastDate(selectedDate)
            ? selectedDate
            : (visibleDates.includes(todayString) ? todayString : visibleDates[0]);

    showDaySchedule(nextSelectedDate);
}

function savePlannerData() {
    const plannerData = {
        tasks,
        activities,
        selectedDate,
        dateScheduleOverrides,
        taskIdCounter,
        activityIdCounter
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(plannerData));
    alert("Your schedule has been saved in this browser.");
}

function loadPlannerData() {
    const rawData = localStorage.getItem(STORAGE_KEY);

    if (!rawData) {
        alert("No saved schedule was found in this browser.");
        return;
    }

    let parsedData;

    try {
        parsedData = JSON.parse(rawData);
    } catch {
        alert("The saved schedule could not be loaded.");
        return;
    }

    tasks = Array.isArray(parsedData.tasks) ? parsedData.tasks : [];
    activities = Array.isArray(parsedData.activities) ? parsedData.activities : [];
    selectedDate = typeof parsedData.selectedDate === 'string' ? parsedData.selectedDate : null;
    dateScheduleOverrides =
        parsedData.dateScheduleOverrides && typeof parsedData.dateScheduleOverrides === 'object'
            ? parsedData.dateScheduleOverrides
            : {};
    taskIdCounter = Number.isInteger(parsedData.taskIdCounter) ? parsedData.taskIdCounter : getNextTaskId();
    activityIdCounter = Number.isInteger(parsedData.activityIdCounter) ? parsedData.activityIdCounter : getNextActivityId();

    refreshPlannerView();
    alert("Your saved schedule has been loaded.");
}

function getNextTaskId() {
    return tasks.reduce((maxId, task) => Math.max(maxId, task.id || 0), 0) + 1;
}

function getNextActivityId() {
    return activities.reduce((maxId, activity) => Math.max(maxId, activity.id || 0), 0) + 1;
}

// -------------------------
// Initial display
// -------------------------

function showTaskInput() {
    document.getElementById('scheduleContainer').style.display = 'block';

    renderCalendar();
    updateTasksDisplay();

    const todayString = formatDate(getToday());
    const visibleDates = getVisibleCalendarDates();

    if (visibleDates.includes(todayString)) {
        showDaySchedule(todayString);
    } else {
        showDaySchedule(visibleDates[0]);
    }
}

// -------------------------
// Input toggling
// -------------------------

function toggleInputFields() {
    const taskFields = document.getElementById('taskFields');
    const activityFields = document.getElementById('activityFields');
    const type = document.getElementById('taskType').value;

    taskFields.style.display = type === 'task' ? 'block' : 'none';
    activityFields.style.display = type === 'activity' ? 'block' : 'none';
}

// -------------------------
// Adding tasks / activities
// -------------------------

function addTask() {
    const type = document.getElementById('taskType').value;

    if (!selectedDate) {
        alert("Please select a date from the calendar first.");
        return;
    }

    if (isPastDate(selectedDate)) {
        alert("You cannot add tasks or scheduled activities to a day that has already passed.");
        return;
    }

    if (type === 'task') {
        addFlexibleTask();
    } else {
        addScheduledActivity();
    }

    updateTasksDisplay();
    updateDueDateOptions();
    updateDeadlinesList();
    renderCalendar();
    showDaySchedule(selectedDate);
}

function addFlexibleTask() {
    const name = document.getElementById('taskName').value.trim();
    let duration = parseInt(document.getElementById('taskDuration').value, 10);

    if (!name) {
        alert("Please enter a task name.");
        return;
    }

    if (Number.isNaN(duration) || duration <= 0) {
        alert("Duration cannot be negative. Please enter a positive number.");
        return;
    }

    duration = roundUpToFive(duration);

    tasks.push({
        id: taskIdCounter++,
        type: 'task',
        name,
        duration,
        originalDuration: duration,
        date: selectedDate,
        dueDate: ''
    });

    clearTaskInputs();
}

function addDueDate() {
    if (!selectedDate) {
        alert("Please select a date from the calendar first.");
        return;
    }

    const dueDateTaskSelect = document.getElementById('dueDateTaskSelect');
    const selectedTaskId = parseInt(dueDateTaskSelect?.value, 10);

    if (Number.isNaN(selectedTaskId)) {
        alert("Please choose a task first.");
        return;
    }

    const task = tasks.find(currentTask => currentTask.id === selectedTaskId);

    if (!task) {
        alert("That task could not be found.");
        return;
    }

    task.dueDate = selectedDate;

    updateDueDateOptions();
    updateDeadlinesList();
    renderCalendar();

    if (selectedDate) {
        showDaySchedule(selectedDate);
    }
}

function addScheduledActivity() {
    const name = document.getElementById('activityName').value.trim();
    const start = document.getElementById('activityStart').value;
    const end = document.getElementById('activityEnd').value;
    const repeatedWeekly = document.getElementById('repeatWeekly')?.checked || false;

    if (!name) {
        alert("Please enter an activity name.");
        return;
    }

    if (!start || !end) {
        alert("Please enter a start time and end time.");
        return;
    }

    if (start === end) {
        alert("The activity must have a real duration.");
        return;
    }

    const validation = validateActivityAddition(selectedDate, start, end, repeatedWeekly);
    if (!validation.ok) {
        alert(validation.message);
        return;
    }

    activities.push({
        id: activityIdCounter++,
        type: 'activity',
        name,
        date: selectedDate,
        start,
        end,
        repeatedWeekly
    });

    clearActivityInputs();
}

function clearTaskInputs() {
    const taskName = document.getElementById('taskName');
    const taskDuration = document.getElementById('taskDuration');

    if (taskName) taskName.value = '';
    if (taskDuration) taskDuration.value = '';
}

function clearActivityInputs() {
    const activityName = document.getElementById('activityName');
    const activityStart = document.getElementById('activityStart');
    const activityEnd = document.getElementById('activityEnd');
    const repeatWeekly = document.getElementById('repeatWeekly');

    if (activityName) activityName.value = '';
    if (activityStart) activityStart.value = '';
    if (activityEnd) activityEnd.value = '';
    if (repeatWeekly) repeatWeekly.checked = false;
}

// -------------------------
// Activity validation
// -------------------------

function validateActivityAddition(startDateString, startTime, endTime, repeatedWeekly) {
    const occurrenceDates = getActivityOccurrenceDates(startDateString, repeatedWeekly);

    for (const dateString of occurrenceDates) {
        if (!isActivityWithinAvailableTime(dateString, startTime, endTime)) {
            return {
                ok: false,
                message: "you can not schedule an activity during this time."
            };
        }

        if (activityConflictsOnDate(dateString, startTime, endTime)) {
            return {
                ok: false,
                message: "you are busy during this time with something else."
            };
        }
    }

    return { ok: true };
}

function getActivityOccurrenceDates(startDateString, repeatedWeekly) {
    const visibleDates = getVisibleCalendarDates();
    const startDate = parseDateLocal(startDateString);
    const occurrenceDates = [];

    visibleDates.forEach(dateString => {
        const currentDate = parseDateLocal(dateString);

        if (currentDate < startDate) return;

        if (!repeatedWeekly) {
            if (dateString === startDateString) {
                occurrenceDates.push(dateString);
            }
        } else {
            if (currentDate.getDay() === startDate.getDay()) {
                occurrenceDates.push(dateString);
            }
        }
    });

    return occurrenceDates;
}

function isActivityWithinAvailableTime(dateString, start, end) {
    const scheduleWindow = getScheduleWindow(dateString);
    const startTime = scheduleWindow.start;
    const endTime = scheduleWindow.end;

    const scheduleStart = timeToMinutes(startTime);
    let scheduleEnd = timeToMinutes(endTime);

    if (scheduleEnd <= scheduleStart) {
        scheduleEnd += 1440;
    }

    let activityStart = timeToMinutes(start);
    let activityEnd = timeToMinutes(end);

    if (activityEnd <= activityStart) {
        activityEnd += 1440;
    }

    return activityStart >= scheduleStart && activityEnd <= scheduleEnd;
}

function activityConflictsOnDate(dateString, newStart, newEnd) {
    let newStartMinutes = timeToMinutes(newStart);
    let newEndMinutes = timeToMinutes(newEnd);

    if (newEndMinutes <= newStartMinutes) {
        newEndMinutes += 1440;
    }

    const expandedActivities = expandActivitiesForVisibleRange();

    return expandedActivities.some(activity => {
        if (activity.date !== dateString) return false;

        let existingStart = timeToMinutes(activity.start);
        let existingEnd = timeToMinutes(activity.end);

        if (existingEnd <= existingStart) {
            existingEnd += 1440;
        }

        return newStartMinutes < existingEnd && newEndMinutes > existingStart;
    });
}

// -------------------------
// Delete / reorder
// -------------------------

function deleteTask(id, type) {
    if (type === 'task') {
        tasks = tasks.filter(task => task.id !== id);
    } else {
        activities = activities.filter(activity => activity.id !== id);
    }

    updateTasksDisplay();
    updateDueDateOptions();
    updateDeadlinesList();
    renderCalendar();

    if (selectedDate) {
        showDaySchedule(selectedDate);
    }
}

function moveTask(id, direction) {
    const sameDayTasks = tasks.filter(task => task.date === selectedDate);
    const indexInDay = sameDayTasks.findIndex(task => task.id === id);

    if (indexInDay === -1) return;

    const newIndexInDay = indexInDay + direction;
    if (newIndexInDay < 0 || newIndexInDay >= sameDayTasks.length) return;

    const currentTask = sameDayTasks[indexInDay];
    const swapTask = sameDayTasks[newIndexInDay];

    const currentGlobalIndex = tasks.findIndex(task => task.id === currentTask.id);
    const swapGlobalIndex = tasks.findIndex(task => task.id === swapTask.id);

    [tasks[currentGlobalIndex], tasks[swapGlobalIndex]] = [tasks[swapGlobalIndex], tasks[currentGlobalIndex]];

    updateTasksDisplay();
    updateDueDateOptions();
    updateDeadlinesList();
    renderCalendar();

    if (selectedDate) {
        showDaySchedule(selectedDate);
    }
}

// -------------------------
// Selected day lists
// -------------------------

function updateTasksDisplay() {
    const taskList = document.getElementById('tasksList');
    const activityList = document.getElementById('activitiesList');

    if (!taskList || !activityList) return;

    taskList.innerHTML = '';
    activityList.innerHTML = '';

    const selectedDayTasks = tasks.filter(task => task.date === selectedDate);
    const selectedDayActivities = expandActivitiesForVisibleRange().filter(activity => activity.date === selectedDate);

    selectedDayTasks.forEach(task => {
        const div = document.createElement('div');
        div.innerHTML = `
            <button title="Adjust Priority" onclick="moveTask(${task.id}, -1)">&#8593;</button>
            <button title="Adjust Priority" onclick="moveTask(${task.id}, 1)">&#8595;</button>
            <span>${escapeHtml(task.name)}</span>
        `;
        div.querySelector('span').addEventListener('click', () => deleteTask(task.id, 'task'));
        taskList.appendChild(div);
    });

    if (selectedDayTasks.length === 0) {
        const emptyState = document.createElement('div');
        emptyState.className = 'empty-state';
        emptyState.textContent = 'Empty';
        taskList.appendChild(emptyState);
    }

    selectedDayActivities.forEach(activity => {
        const div = document.createElement('div');
        div.innerHTML = `
            <span>${escapeHtml(activity.name)}</span>
        `;
        div.querySelector('span').addEventListener('click', () => deleteTask(activity.id, 'activity'));
        activityList.appendChild(div);
    });

    if (selectedDayActivities.length === 0) {
        const emptyState = document.createElement('div');
        emptyState.className = 'empty-state';
        emptyState.textContent = 'Empty';
        activityList.appendChild(emptyState);
    }
}

function updateDueDateOptions() {
    const dueDateTaskSelect = document.getElementById('dueDateTaskSelect');
    if (!dueDateTaskSelect) return;

    dueDateTaskSelect.innerHTML = '';

    if (tasks.length === 0) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = 'No tasks available';
        dueDateTaskSelect.appendChild(option);
        dueDateTaskSelect.disabled = true;
        return;
    }

    dueDateTaskSelect.disabled = false;

    const placeholderOption = document.createElement('option');
    placeholderOption.value = '';
    placeholderOption.textContent = 'Select a task';
    placeholderOption.selected = true;
    dueDateTaskSelect.appendChild(placeholderOption);

    tasks.forEach(task => {
        const option = document.createElement('option');
        option.value = String(task.id);
        option.textContent = task.name;
        dueDateTaskSelect.appendChild(option);
    });
}

function deleteDeadline(taskId) {
    const task = tasks.find(currentTask => currentTask.id === taskId);
    if (!task) return;

    task.dueDate = '';

    updateDueDateOptions();
    updateDeadlinesList();
    renderCalendar();

    if (selectedDate) {
        showDaySchedule(selectedDate);
    }
}

function updateDeadlinesList() {
    const deadlinesList = document.getElementById('deadlinesList');
    if (!deadlinesList) return;

    deadlinesList.innerHTML = '';

    const tasksWithDeadlines = tasks
        .filter(task => task.dueDate && task.dueDate === selectedDate)
        .sort((a, b) => {
            if (a.dueDate !== b.dueDate) {
                return a.dueDate.localeCompare(b.dueDate);
            }

            return a.name.localeCompare(b.name);
        });

    if (tasksWithDeadlines.length === 0) {
        const emptyState = document.createElement('div');
        emptyState.className = 'empty-state';
        emptyState.textContent = 'Empty';
        deadlinesList.appendChild(emptyState);
        return;
    }

    tasksWithDeadlines.forEach(task => {
        const item = document.createElement('div');
        item.innerHTML = `<span>${escapeHtml(task.name)}</span>`;
        item.querySelector('span').addEventListener('click', () => deleteDeadline(task.id));
        deadlinesList.appendChild(item);
    });
}

// -------------------------
// Calendar rendering
// -------------------------

function renderCalendar() {
    const calendarGrid = document.getElementById('calendarGrid');
    if (!calendarGrid) return;

    calendarGrid.innerHTML = '';

    const visibleDates = getVisibleCalendarDates();
    const todayString = formatDate(getToday());

    visibleDates.forEach(dateString => {
        const date = parseDateLocal(dateString);
        const summaryParts = getCalendarSummary(dateString);
        const pastDate = isPastDate(dateString);

        const cell = document.createElement('div');
        cell.classList.add('calendar-cell');

        if (dateString === todayString) {
            cell.classList.add('today');
        }

        if (pastDate) {
            cell.classList.add('past-day');
        } else {
            cell.setAttribute('title', 'View Details');
            cell.onclick = () => showDaySchedule(dateString);
            cell.ondblclick = () => {
                showDaySchedule(dateString);
                openScheduleModal();
            };
        }

        if (dateString === selectedDate && !pastDate) {
            cell.classList.add('selected-day');
        }

        const isCurrentMonth = date.getMonth() === getToday().getMonth();

        const dateLabel = document.createElement('div');
        dateLabel.className = `calendar-date${isCurrentMonth ? '' : ' other-month'}`;
        dateLabel.textContent = date.getDate();
        if (!pastDate) {
            dateLabel.addEventListener('click', event => {
                event.stopPropagation();
                showDaySchedule(dateString);
                openScheduleModal();
            });
        }

        const summaryBlock = document.createElement('div');
        summaryBlock.className = 'calendar-summary';
        summaryParts.forEach(summaryPart => {
            const summaryItem = document.createElement('div');
            summaryItem.className = 'calendar-summary-item';
            summaryItem.textContent = summaryPart;
            if (!pastDate) {
                summaryItem.addEventListener('click', event => {
                    event.stopPropagation();
                    showDaySchedule(dateString);
                    openScheduleModal();
                });
            }
            summaryBlock.appendChild(summaryItem);
        });

        cell.appendChild(dateLabel);
        cell.appendChild(summaryBlock);

        calendarGrid.appendChild(cell);
    });
}

function getCalendarSummary(dateString) {
    const dayTasks = tasks.filter(task => task.date === dateString);
    const dayActivities = expandActivitiesForVisibleRange().filter(activity => activity.date === dateString);
    const dueTasksCount = tasks.filter(task => task.dueDate === dateString).length;

    const taskCount = dayTasks.length;
    const activityCount = dayActivities.length;
    const parts = [];

    if (taskCount > 0) {
        parts.push(`${taskCount} task${taskCount === 1 ? '' : 's'}`);
    }

    if (activityCount > 0) {
        parts.push(`${activityCount} activit${activityCount === 1 ? 'y' : 'ies'}`);
    }

    if (dueTasksCount > 0) {
        parts.push(`${dueTasksCount} deadline${dueTasksCount === 1 ? '' : 's'}`);
    }

    return parts;
}

// -------------------------
// Activity expansion
// -------------------------

function expandActivitiesForVisibleRange() {
    const visibleDates = getVisibleCalendarDates();
    const expanded = [];

    activities.forEach(activity => {
        const startDate = parseDateLocal(activity.date);

        visibleDates.forEach(dateString => {
            const currentDate = parseDateLocal(dateString);

            if (currentDate < startDate) return;

            if (!activity.repeatedWeekly) {
                if (dateString === activity.date) {
                    expanded.push({
                        ...activity,
                        date: dateString
                    });
                }
            } else {
                if (currentDate.getDay() === startDate.getDay()) {
                    expanded.push({
                        ...activity,
                        date: dateString
                    });
                }
            }
        });
    });

    expanded.sort((a, b) => {
        if (a.date !== b.date) {
            return a.date.localeCompare(b.date);
        }
        return timeToMinutes(a.start) - timeToMinutes(b.start);
    });

    return expanded;
}

// -------------------------
// Day details / schedule display
// -------------------------

function showDaySchedule(dateString) {
    selectedDate = dateString;
    renderCalendar();
    updateTasksDisplay();
    updateDeadlinesList();
    updateScheduleEditor();
    renderHourLabels();
    calculateScheduleForSelectedDay();

    const selectedDateLabel = document.getElementById('selectedDateLabel');
    if (selectedDateLabel) {
        selectedDateLabel.textContent = getDisplayDateLabel(dateString);
    }
}

function openScheduleEditor() {
    const panel = document.getElementById('editTimesPanel');
    if (!panel) return;

    updateScheduleEditor();
    panel.classList.remove('hidden');
}

function closeScheduleEditor() {
    const panel = document.getElementById('editTimesPanel');
    if (!panel) return;

    panel.classList.add('hidden');
}

function handleDocumentClick(event) {
    const panel = document.getElementById('editTimesPanel');
    const toggleButton = document.querySelector('.edit-times-toggle');

    if (!panel || panel.classList.contains('hidden')) return;

    if (panel.contains(event.target)) return;
    if (toggleButton && toggleButton.contains(event.target)) return;

    closeScheduleEditor();
}

function openScheduleModal() {
    const overlay = document.getElementById('scheduleModalOverlay');
    if (!overlay || !selectedDate) return;

    overlay.classList.remove('hidden');
}

function closeScheduleModal() {
    const overlay = document.getElementById('scheduleModalOverlay');
    if (!overlay) return;

    overlay.classList.add('hidden');
}

function handleScheduleOverlayClick(event) {
    if (event.target.id === 'scheduleModalOverlay') {
        closeScheduleModal();
    }
}

function updateScheduleEditor() {
    const label = document.getElementById('scheduleEditorDateLabel');
    const startInput = document.getElementById('scheduleStartTime');
    const endInput = document.getElementById('scheduleEndTime');
    const options = document.querySelectorAll('.schedule-apply-option');

    if (!label || !startInput || !endInput) return;

    if (!selectedDate) {
        label.textContent = 'Select a date to edit its schedule hours.';
        startInput.value = DEFAULT_SCHEDULE_START;
        endInput.value = DEFAULT_SCHEDULE_END;
    } else {
        const scheduleWindow = getScheduleWindow(selectedDate);
        label.textContent = '';
        startInput.value = scheduleWindow.start;
        endInput.value = scheduleWindow.end;
    }

    options.forEach(option => {
        option.checked = false;
    });
}

function getSelectedApplyMode() {
    if (document.getElementById('applyWeekly')?.checked) {
        return 'weekly';
    }

    if (document.getElementById('applyWeekdays')?.checked) {
        return 'weekdays';
    }

    if (document.getElementById('applyAllDays')?.checked) {
        return 'all-days';
    }

    return 'single';
}

function saveScheduleTimes() {
    if (!selectedDate) {
        alert("Please select a date from the calendar first.");
        return;
    }

    const startInput = document.getElementById('scheduleStartTime');
    const endInput = document.getElementById('scheduleEndTime');
    const startTime = startInput?.value;
    const endTime = endInput?.value;

    if (!startTime || !endTime) {
        alert("Please enter both a start time and end time.");
        return;
    }

    if (startTime === endTime) {
        alert("The schedule must have a real duration.");
        return;
    }

    const applyMode = getSelectedApplyMode();
    const targetDates = getMatchingDatesForScheduleRule(selectedDate, applyMode);

    targetDates.forEach(dateString => {
        dateScheduleOverrides[dateString] = {
            start: startTime,
            end: endTime
        };
    });

    closeScheduleEditor();
    updateScheduleEditor();
    renderCalendar();
    updateTasksDisplay();
    renderHourLabels();
    calculateScheduleForSelectedDay();
}

function renderHourLabels() {
    const labels = document.getElementById('hourLabels');
    if (!labels) return;

    labels.innerHTML = '';

    if (!selectedDate) return;

    const scheduleWindow = getScheduleWindow(selectedDate);
    const startTime = scheduleWindow.start;
    const endTime = scheduleWindow.end;
    const startMinutes = timeToMinutes(startTime);
    let endMinutes = timeToMinutes(endTime);

    if (endMinutes <= startMinutes) {
        endMinutes += 1440;
    }

    const startHour = Math.floor(startMinutes / 60);
    const endHourBoundary = Math.ceil(endMinutes / 60);

    for (let hour = startHour; hour < endHourBoundary; hour++) {
        const label = document.createElement('div');
        label.innerText = formatHourToAMPM(hour % 24);
        labels.appendChild(label);
    }
}

function calculateScheduleForSelectedDay() {
    const container = document.getElementById('scheduleOutput');
    const labels = document.getElementById('hourLabels');
    if (!container || !selectedDate) return;

    container.innerHTML = '';

    const unscheduledNotice = document.getElementById('unscheduledNotice');
    if (unscheduledNotice) {
        unscheduledNotice.innerHTML = '';
        unscheduledNotice.style.display = 'none';
    }

    const scheduleWindow = getScheduleWindow(selectedDate);
    const startTimeMinutes = timeToMinutes(scheduleWindow.start);
    const endTimeMinutes = timeToMinutes(scheduleWindow.end);
    const adjustedEndTimeMinutes =
        endTimeMinutes <= startTimeMinutes ? endTimeMinutes + 1440 : endTimeMinutes;

    const selectedDayActivities = expandActivitiesForVisibleRange()
        .filter(activity => activity.date === selectedDate)
        .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

    const selectedDayTasks = tasks
        .filter(task => task.date === selectedDate)
        .map(task => ({
            ...task,
            duration: task.originalDuration
        }));

    const startHourMinutes = Math.floor(startTimeMinutes / 60) * 60;
    const totalDisplayHeight = adjustedEndTimeMinutes - startHourMinutes;
    container.style.height = `${totalDisplayHeight}px`;
    if (labels) {
        labels.style.height = `${totalDisplayHeight}px`;
    }

    let currentTime = startTimeMinutes;

    selectedDayActivities.forEach(activity => {
        let activityStartTime = timeToMinutes(activity.start);
        let activityEndTime = timeToMinutes(activity.end);

        if (activityEndTime <= activityStartTime) {
            activityEndTime += 1440;
        }

        currentTime = tryFittingTasks(
            currentTime,
            activityStartTime,
            selectedDayTasks,
            startHourMinutes,
            container
        );

        if (activityEndTime <= adjustedEndTimeMinutes) {
            const topPosition = activityStartTime - startHourMinutes;
            const duration = activityEndTime - activityStartTime;

            createScheduleItem(
                activity.name,
                topPosition,
                duration,
                container,
                'schedule-item activity-item',
                activityStartTime,
                duration,
                'Activity'
            );

            currentTime = activityEndTime + 15;
        }
    });

    tryFittingTasks(
        currentTime,
        adjustedEndTimeMinutes,
        selectedDayTasks,
        startHourMinutes,
        container
    );

    const unfinishedTasks = selectedDayTasks.filter(task => task.duration > 0);

    if (unfinishedTasks.length > 0 && unscheduledNotice) {
        const lines = unfinishedTasks.map(task => {
            return `${task.name}: ${task.duration} min could not fit`;
        });

        unscheduledNotice.innerHTML = lines.join('<br>');
        unscheduledNotice.style.display = 'block';
    }
}

// -------------------------
// Original one-day fitting logic
// -------------------------

function tryFittingTasks(start, limit, dayTasks, startHourMinutes, container) {
    let current = start;

    for (let i = 0; i < dayTasks.length;) {
        const task = dayTasks[i];
        const maxWorkTime = 60;
        const minChunkDuration = 20;
        const breakMinutes = Math.min(Math.round(task.duration / 2), 30);
        let availableTime = limit - current - 15;

        if (task.duration > maxWorkTime || task.duration + breakMinutes > availableTime) {
            while (task.duration > 0 && availableTime > minChunkDuration + 15) {
                const chunk = Math.min(
                    maxWorkTime,
                    availableTime,
                    task.duration
                );

                if (chunk < minChunkDuration) {
                    break;
                }

                const topPosition = current - startHourMinutes;

                createScheduleItem(
                    task.name,
                    topPosition,
                    chunk,
                    container,
                    'schedule-item task-item',
                    current,
                    chunk,
                    'Task'
                );

                task.duration -= chunk;
                current += chunk + 15;
                availableTime = limit - current - 15;
            }

            if (task.duration <= 0) {
                dayTasks.splice(i, 1);
            } else {
                i++;
            }
        } else {
            const topPosition = current - startHourMinutes;

            createScheduleItem(
                task.name,
                topPosition,
                task.duration,
                container,
                'schedule-item task-item',
                current,
                task.duration,
                'Task'
            );

            current += task.duration + breakMinutes;
            dayTasks.splice(i, 1);
        }
    }

    return current;
}

function createScheduleItem(name, top, height, container, className, startTimeMinutes, duration) {
    const item = document.createElement('div');
    item.className = className;
    item.innerText = name;
    item.style.top = `${top}px`;
    item.style.height = `${height}px`;
    item.dataset.tooltipText = '';

    const endTimeMinutes = startTimeMinutes + duration;
    const startTimeStr = timeToTimeStringAMPM(startTimeMinutes);
    const endTimeStr = timeToTimeStringAMPM(endTimeMinutes);
    item.dataset.tooltipText = `${startTimeStr} - ${endTimeStr}`;
    item.addEventListener('mouseenter', event => showFloatingTooltip(item.dataset.tooltipText, event));
    item.addEventListener('mousemove', moveFloatingTooltip);
    item.addEventListener('mouseleave', hideFloatingTooltip);

    container.appendChild(item);
}

function showFloatingTooltip(text, event) {
    const tooltip = document.getElementById('floatingTooltip');
    if (!tooltip) return;

    tooltip.textContent = text;
    tooltip.classList.remove('hidden');
    moveFloatingTooltip(event);
}

function moveFloatingTooltip(event) {
    const tooltip = document.getElementById('floatingTooltip');
    if (!tooltip || tooltip.classList.contains('hidden')) return;

    tooltip.style.left = `${event.clientX + 14}px`;
    tooltip.style.top = `${event.clientY + 14}px`;
}

function hideFloatingTooltip() {
    const tooltip = document.getElementById('floatingTooltip');
    if (!tooltip) return;

    tooltip.classList.add('hidden');
}

// -------------------------
// Initialize
// -------------------------

document.addEventListener('DOMContentLoaded', () => {
    const defaultSchedule = getDefaultScheduleWindow();
    const scheduleStartInput = document.getElementById('scheduleStartTime');
    const scheduleEndInput = document.getElementById('scheduleEndTime');

    if (scheduleStartInput) scheduleStartInput.value = defaultSchedule.start;
    if (scheduleEndInput) scheduleEndInput.value = defaultSchedule.end;

    document.querySelectorAll('.schedule-apply-option').forEach(option => {
        option.addEventListener('change', event => {
            if (!event.target.checked) return;

            document.querySelectorAll('.schedule-apply-option').forEach(otherOption => {
                if (otherOption !== event.target) {
                    otherOption.checked = false;
                }
            });
        });
    });

    document.addEventListener('click', handleDocumentClick);

    toggleInputFields();
    updateDueDateOptions();
    updateDeadlinesList();
    showTaskInput();
});
