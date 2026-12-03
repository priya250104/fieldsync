
/* =========================================================
   FIELDSYNC
   Step 6: Inspections Management
   Search + Filters + Delete + IndexedDB
========================================================= */

(() => {
    "use strict";

    /* =====================================================
       1. SHARED APPLICATION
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

    const tableBody = document.getElementById(
        "inspectionTableBody"
    );

    const searchInput = document.getElementById(
        "searchInspection"
    );

    const statusFilter = document.getElementById(
        "statusFilter"
    );

    const priorityFilter = document.getElementById(
        "priorityFilter"
    );

    const emptyMessage = document.getElementById(
        "inspectionEmpty"
    );

    const inspectionCount = document.getElementById(
        "inspectionCount"
    );


    /* =====================================================
       3. TASK HELPERS
    ===================================================== */

    function getStatus(task) {
        return String(task.status || "pending")
            .toLowerCase()
            .replace(/\s+/g, "-");
    }


    function getPriority(task) {
        return String(task.priority || "medium")
            .toLowerCase();
    }


    function getTitle(task) {
        return task.title || task.name || "Untitled Inspection";
    }


    function getCategory(task) {
        return task.category || task.type || "General";
    }


    function getDate(task) {
        return task.dueDate || task.date || task.createdAt || "";
    }


    /* =====================================================
       4. UPDATE INSPECTION COUNT
    ===================================================== */

    function updateInspectionCount(count) {
        if (!inspectionCount) return;

        inspectionCount.textContent =
            `${count} ${count === 1 ? "inspection" : "inspections"}`;
    }


    /* =====================================================
       5. RENDER INSPECTIONS
    ===================================================== */

    function renderInspections(tasks) {
        if (!tableBody) return;

        tableBody.innerHTML = "";

        updateInspectionCount(tasks.length);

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
            const row = document.createElement("tr");

            const status = getStatus(task);
            const priority = getPriority(task);

            row.innerHTML = `
                <td>
                    <span class="inspection-title">
                        ${FS.escapeHTML(getTitle(task))}
                    </span>
                </td>

                <td>
                    ${FS.escapeHTML(getCategory(task))}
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
                    ${FS.escapeHTML(FS.formatDate(getDate(task)))}
                </td>

                <td>
                    <button
                        type="button"
                        class="inspection-delete"
                        data-delete-id="${FS.escapeHTML(task.id)}"
                    >
                        Delete
                    </button>
                </td>
            `;

            tableBody.appendChild(row);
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
            const title = getTitle(task).toLowerCase();
            const category = getCategory(task).toLowerCase();

            const status = getStatus(task);
            const priority = getPriority(task);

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

        renderInspections(filteredTasks);
    }


    /* =====================================================
       7. DELETE INSPECTION
    ===================================================== */

    async function deleteInspection(taskId) {
        const confirmed = confirm(
            "Are you sure you want to delete this inspection?"
        );

        if (!confirmed) return;

        try {
            await FS.deleteTaskAndQueue(taskId);

            allTasks = allTasks.filter(
                task => task.id !== taskId
            );

            applyFilters();

            FS.showNotification(
                "Inspection deleted successfully."
            );

        } catch (error) {
            console.error("Delete inspection failed:", error);

            FS.showNotification(
                "Unable to delete this inspection."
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

        if (tableBody) {
            tableBody.addEventListener("click", event => {
                const deleteButton = event.target.closest(
                    "[data-delete-id]"
                );

                if (!deleteButton) return;

                const taskId = deleteButton.dataset.deleteId;

                if (taskId) {
                    deleteInspection(taskId);
                }
            });
        }

        window.addEventListener("focus", loadInspections);
        window.addEventListener("online", loadInspections);
    }


    /* =====================================================
       9. LOAD INSPECTIONS
    ===================================================== */

    async function loadInspections() {
        try {
            await FS.init();

            if (navigator.onLine) {
                await FS.loadRemoteTasks();
            }

            allTasks = await FS.getAllTasks();

            allTasks.sort((a, b) => {
                const dateA = new Date(
                    a.createdAt || a.dueDate || 0
                );

                const dateB = new Date(
                    b.createdAt || b.dueDate || 0
                );

                return dateB - dateA;
            });

            applyFilters();

            console.log(
                "Inspections loaded:",
                allTasks.length
            );

        } catch (error) {
            console.error("Unable to load inspections:", error);

            FS.showNotification(
                "Unable to load inspections."
            );
        }
    }


    /* =====================================================
       10. INITIALIZE PAGE
    ===================================================== */

    async function initializeInspections() {
        setupEventListeners();

        await loadInspections();

        console.log("--------------------------------");
        console.log("FIELDSYNC INSPECTIONS");
        console.log("Inspections page initialized.");
        console.log("--------------------------------");
    }


    initializeInspections();

})();
