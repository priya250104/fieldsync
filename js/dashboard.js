
/* =========================================================
   FIELDSYNC
   Step 5: Dashboard Page
   Live Statistics + Recent Inspections + Filters
========================================================= */

(() => {
    "use strict";

    /* =====================================================
       1. CONFIGURATION
    ===================================================== */

    const FS = window.FieldSync;

    if (!FS) {
        console.error("FieldSync common.js is not loaded.");
        return;
    }

    let allTasks = [];

    /* =====================================================
       2. DOM ELEMENTS
    ===================================================== */

    const totalTasksElement =
        document.getElementById("totalTasks");

    const completedTasksElement =
        document.getElementById("completedTasks");

    const pendingTasksElement =
        document.getElementById("pendingTasks");

    const pendingSyncElement =
        document.getElementById("pendingSync");

    const taskTableBody =
        document.getElementById("taskTableBody");

    const searchInput =
        document.getElementById("searchTask");

    const statusFilter =
        document.getElementById("statusFilter");

    const priorityFilter =
        document.getElementById("priorityFilter");

    const emptyMessage =
        document.getElementById("emptyMessage");


    /* =====================================================
       3. GET TASK INFORMATION
    ===================================================== */

    function getTaskStatus(task) {
        return String(task.status || "pending")
            .toLowerCase()
            .replace(/\s+/g, "-");
    }


    function getTaskPriority(task) {
        return String(task.priority || "medium")
            .toLowerCase();
    }


    function getTaskTitle(task) {
        return task.title || task.name || "Untitled Inspection";
    }


    function getTaskCategory(task) {
        return task.category || task.type || "General";
    }


    function getTaskDate(task) {
        return task.dueDate || task.date || task.createdAt || "";
    }


    /* =====================================================
       4. UPDATE DASHBOARD STATISTICS
    ===================================================== */

    async function updateDashboardStats() {
        try {
            const tasks = await FS.getAllTasks();
            const queue = await FS.getSyncQueue();

            const total = tasks.length;

            const completed = tasks.filter(task => {
                return getTaskStatus(task) === "completed";
            }).length;

            const pending = tasks.filter(task => {
                return getTaskStatus(task) !== "completed";
            }).length;

            if (totalTasksElement) {
                totalTasksElement.textContent = total;
            }

            if (completedTasksElement) {
                completedTasksElement.textContent = completed;
            }

            if (pendingTasksElement) {
                pendingTasksElement.textContent = pending;
            }

            if (pendingSyncElement) {
                pendingSyncElement.textContent = queue.length;
            }

        } catch (error) {
            console.error("Dashboard statistics error:", error);
        }
    }


    /* =====================================================
       5. RENDER INSPECTION TABLE
    ===================================================== */

    function renderTasks(tasks) {
        if (!taskTableBody) return;

        taskTableBody.innerHTML = "";

        if (tasks.length === 0) {
            if (emptyMessage) {
                emptyMessage.hidden = false;
            }

            return;
        }

        if (emptyMessage) {
            emptyMessage.hidden = true;
        }

        tasks.forEach(task => {
            const status = getTaskStatus(task);
            const priority = getTaskPriority(task);

            const row = document.createElement("tr");

            row.innerHTML = `
                <td>
                    <div class="task-name">
                        <strong>${FS.escapeHTML(getTaskTitle(task))}</strong>
                    </div>
                </td>

                <td>
                    ${FS.escapeHTML(getTaskCategory(task))}
                </td>

                <td>
                    <span class="priority-${FS.escapeHTML(priority)}">
                        ${FS.escapeHTML(priority)}
                    </span>
                </td>

                <td>
                    <span class="status-${FS.escapeHTML(status)}">
                        ${FS.escapeHTML(status.replace(/-/g, " "))}
                    </span>
                </td>

                <td>
                    ${FS.escapeHTML(FS.formatDate(getTaskDate(task)))}
                </td>
            `;

            taskTableBody.appendChild(row);
        });
    }


    /* =====================================================
       6. SEARCH AND FILTER
    ===================================================== */

    function applyFilters() {
        const searchTerm = searchInput
            ? searchInput.value.trim().toLowerCase()
            : "";

        const selectedStatus = statusFilter
            ? statusFilter.value.toLowerCase()
            : "all";

        const selectedPriority = priorityFilter
            ? priorityFilter.value.toLowerCase()
            : "all";

        const filteredTasks = allTasks.filter(task => {
            const title = getTaskTitle(task).toLowerCase();
            const category = getTaskCategory(task).toLowerCase();

            const status = getTaskStatus(task);
            const priority = getTaskPriority(task);

            const matchesSearch =
                title.includes(searchTerm) ||
                category.includes(searchTerm);

            const matchesStatus =
                selectedStatus === "all" ||
                status === selectedStatus;

            const matchesPriority =
                selectedPriority === "all" ||
                priority === selectedPriority;

            return (
                matchesSearch &&
                matchesStatus &&
                matchesPriority
            );
        });

        renderTasks(filteredTasks);
    }


    /* =====================================================
       7. LOAD DASHBOARD DATA
    ===================================================== */

    async function loadDashboard() {
        try {
            await FS.init();

            // Get server data when internet is available
            if (navigator.onLine) {
                await FS.loadRemoteTasks();
            }

            allTasks = await FS.getAllTasks();

            // Sort newest first
            allTasks.sort((a, b) => {
                const dateA = new Date(
                    a.createdAt || a.dueDate || 0
                );

                const dateB = new Date(
                    b.createdAt || b.dueDate || 0
                );

                return dateB - dateA;
            });

            await updateDashboardStats();

            applyFilters();

            console.log("Dashboard data loaded successfully.");

        } catch (error) {
            console.error("Dashboard loading failed:", error);

            FS.showNotification(
                "Unable to load dashboard data."
            );
        }
    }


    /* =====================================================
       8. EVENT LISTENERS
    ===================================================== */

    function setupEventListeners() {
        if (searchInput) {
            searchInput.addEventListener(
                "input",
                applyFilters
            );
        }

        if (statusFilter) {
            statusFilter.addEventListener(
                "change",
                applyFilters
            );
        }

        if (priorityFilter) {
            priorityFilter.addEventListener(
                "change",
                applyFilters
            );
        }

        // Refresh when the user returns to the dashboard
        window.addEventListener("focus", loadDashboard);

        // Refresh after internet connection is restored
        window.addEventListener("online", loadDashboard);
    }


    /* =====================================================
       9. INITIALIZE DASHBOARD
    ===================================================== */

    async function initializeDashboard() {
        setupEventListeners();

        await loadDashboard();

        console.log("--------------------------------");
        console.log("FIELDSYNC DASHBOARD");
        console.log("Dashboard initialized.");
        console.log("--------------------------------");
    }


    initializeDashboard();

})();
