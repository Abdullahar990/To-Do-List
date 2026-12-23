document.addEventListener('DOMContentLoaded', () => {
    const taskInput = document.getElementById('task-text');
    const prioritySelect = document.getElementById('priority-select');
    const dueDateInput = document.getElementById('due-date');
    const addTaskBtn = document.getElementById('add-task-btn');
    const sortPriorityBtn = document.getElementById('sort-priority-btn');
    const taskList = document.getElementById('task-list');
    const taskCounterDisplay = document.getElementById('task-counter');

    const taskCounter = (() => {
        let count = 0;
        return {
            increment: () => {
                count++;
                updateDisplay();
            },
            decrement: () => {
                count--;
                updateDisplay();
            },
            getCount: () => count
        };

        function updateDisplay() {
            taskCounterDisplay.textContent = count;
        }
    })();

    const emptyMessage = document.getElementById('empty-message');

    loadTasks();

    addTaskBtn.addEventListener('click', addTask);
    taskInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') addTask();
    });
    sortPriorityBtn.addEventListener('click', sortTasksByPriority);

    function saveTasks() {
        emptyMessage.hidden = taskList.children.length > 0;
        const tasks = Array.from(taskList.children, li => ({
            text: li.querySelector('.task-text').textContent,
            priority: li.dataset.priority,
            dueDate: li.dataset.dueDate,
            completed: li.classList.contains('completed')
        }));
        try {
            localStorage.setItem('tasks', JSON.stringify(tasks));
        } catch {
            // Storage can be full or blocked; the list still works until reload.
        }
    }

    function loadTasks() {
        let tasks = [];
        try {
            const stored = JSON.parse(localStorage.getItem('tasks'));
            if (Array.isArray(stored)) {
                tasks = stored.filter(task => task && typeof task.text === 'string' &&
                    ['low', 'medium', 'high'].includes(task.priority) &&
                    !Number.isNaN(new Date(task.dueDate).getTime()));
            }
        } catch {
            // Unreadable storage: start with an empty list.
        }
        tasks.forEach(({ text, priority, dueDate, completed }) => {
            const li = createTaskElement(text, priority, dueDate);
            li.querySelector('input[type="checkbox"]').checked = completed === true;
            li.classList.toggle('completed', completed === true);
            taskList.appendChild(li);
            taskCounter.increment();
        });
        emptyMessage.hidden = tasks.length > 0;
    }

    function addTask() {
        const text = taskInput.value.trim();
        const priority = prioritySelect.value;
        const dueDateVal = dueDateInput.value;

        if (!text || !dueDateVal) {
            alert('Please fill in both the task text and the due date.');
            return;
        }

        const taskItem = createTaskElement(text, priority, dueDateVal);
        taskList.appendChild(taskItem);
        
        taskInput.value = '';
        dueDateInput.value = '';
        prioritySelect.value = 'low'; 
        taskCounter.increment();
        saveTasks();
    }

    function createTaskElement(text, priority, dueDate) {
        const li = document.createElement('li');
        li.className = `task-item priority-${priority}`;
        li.dataset.priority = priority;
        li.dataset.dueDate = dueDate;

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.setAttribute('aria-label', `Mark "${text}" as done`);
        checkbox.addEventListener('change', toggleComplete);

        const textSpan = document.createElement('span');
        textSpan.className = 'task-text';
        textSpan.textContent = text;
        textSpan.addEventListener('click', () => editTask(textSpan, li));

        const metaDiv = document.createElement('div');
        metaDiv.className = 'task-meta';

        const priorityLabel = document.createElement('small');
        priorityLabel.textContent = `Priority: ${priority.charAt(0).toUpperCase() + priority.slice(1)}`;

        const dateLabel = document.createElement('small');
        const dateObj = new Date(dueDate);
        dateLabel.textContent = `Due: ${dateObj.toLocaleString()}`;

        const countdownSpan = document.createElement('span');
        countdownSpan.className = 'countdown';
        countdownSpan.textContent = 'Loading...';
        
        metaDiv.appendChild(priorityLabel);
        metaDiv.appendChild(dateLabel);
        metaDiv.appendChild(countdownSpan);

        const btnGroup = document.createElement('div');
        btnGroup.className = 'btn-group';

        const editBtn = document.createElement('button');
        editBtn.className = 'edit-btn';
        editBtn.textContent = 'Edit';
        editBtn.addEventListener('click', () => editTask(textSpan, li));

        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'delete-btn';
        deleteBtn.textContent = 'Delete';

        btnGroup.appendChild(editBtn);
        btnGroup.appendChild(deleteBtn);

        li.appendChild(checkbox);
        li.appendChild(textSpan);
        li.appendChild(metaDiv);
        li.appendChild(btnGroup);

        const timerInterval = startCountdown(countdownSpan, dueDate, li);

        deleteBtn.addEventListener('click', () => deleteTask(li, timerInterval));

        return li;
    }

    function deleteTask(taskItem, timerInterval) {
        if (timerInterval) clearInterval(timerInterval);
        taskItem.remove();
        taskCounter.decrement();
        saveTasks();
    }

    function toggleComplete(e) {
        const checkbox = e.target;
        const li = checkbox.closest('li');
        if (checkbox.checked) {
            li.classList.add('completed');
        } else {
            li.classList.remove('completed');
        }
        saveTasks();
    }

    function editTask(textElement, taskItem) {
        if (taskItem.classList.contains('completed')) return;
        if (textElement.tagName === 'INPUT') return; 

        const originalText = textElement.textContent;
        const input = document.createElement('input');
        input.type = 'text';
        input.value = originalText;
        input.className = 'edit-input'; 

        textElement.replaceWith(input);
        input.focus();

        let isSaved = false;

        const saveEdit = () => {
            if (isSaved) return;
            isSaved = true;

            const newText = input.value.trim();
            if (newText) {
                textElement.textContent = newText;
            } else {
                textElement.textContent = originalText;
            }
            
            taskItem.querySelector('input[type="checkbox"]')
                .setAttribute('aria-label', `Mark "${textElement.textContent}" as done`);

            if (input.parentNode) {
                input.replaceWith(textElement);
            }
            saveTasks();
        };

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                saveEdit();
                taskItem.querySelector('.edit-btn').focus();
            }
        });

        input.addEventListener('blur', saveEdit);
    }

    function startCountdown(displayElement, dueDateStr, taskItem) {
        const dueDate = new Date(dueDateStr).getTime();

        const updateTimer = () => {
            const now = new Date().getTime();
            const distance = dueDate - now;

            if (distance < 0) {
                displayElement.textContent = 'Overdue';
                displayElement.style.color = '#a30015';
                taskItem.classList.add('overdue');
                return false; 
            }

            const days = Math.floor(distance / (1000 * 60 * 60 * 24));
            const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
            const seconds = Math.floor((distance % (1000 * 60)) / 1000);
            
            let timeString = '';
            if (days > 0) timeString += `${days}d `;
            timeString += `${hours}h ${minutes}m ${seconds}s`;

            displayElement.textContent = timeString;
            displayElement.style.color = ''; 
            
            if (taskItem.classList.contains('overdue')) {
                taskItem.classList.remove('overdue');
            }
            return true;
        };

        const isRunning = updateTimer();

        if (isRunning) {
            const interval = setInterval(() => {
                const stillRunning = updateTimer();
                if (!stillRunning) {
                    clearInterval(interval); 
                }
            }, 1000);
            return interval;
        }

        return null; 
    }

    function sortTasksByPriority() {
        const priorityValue = {
            'high': 3,
            'medium': 2,
            'low': 1
        };

        const items = Array.from(taskList.children);
        
        items.sort((a, b) => {
            const pA = priorityValue[a.dataset.priority] || 0;
            const pB = priorityValue[b.dataset.priority] || 0;
            return pB - pA; 
        });

        items.forEach(item => taskList.appendChild(item));
        saveTasks();
    }
});