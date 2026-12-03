

/* =========================================================
   FIELDSYNC
   JWT Authentication + IndexedDB + Offline Synchronization
========================================================= */


/* =========================================================
   1. CONFIGURATION
========================================================= */

const DB_VERSION = 2;

const TASK_STORE = "tasks";
const SYNC_STORE = "syncQueue";

const API_URL = "http://localhost:5000/api";

const FS_TOKEN_KEY = "fieldsync-token";
const FS_USER_KEY = "fieldsync-user";
const LAST_SYNC_KEY = "fieldsync-last-sync";

// Get authentication token.
const token = sessionStorage.getItem(FS_TOKEN_KEY);

// Get logged-in user information.
let currentUser = window.fieldSyncUser || null;

if (!currentUser) {
    try {
        currentUser = JSON.parse(
            sessionStorage.getItem(FS_USER_KEY) || "null"
        );
    } catch (error) {
        console.error("Unable to read user information:", error);
        currentUser = null;
    }
}

// Verify authentication.
if (!token || !currentUser || !currentUser.id) {
    window.location.replace("./login.html");
}

// Generate a safe user-specific database name.
const safeUserId = String(currentUser?.id || "guest")
    .replace(/[^a-zA-Z0-9_-]/g, "_");

const DB_NAME = `FieldSyncDB_${safeUserId}`;

// Application state.
let db = null;
let editingTaskId = null;
let isProcessingQueue = false;



/* =========================================================
   2. DOM ELEMENTS
========================================================= */

const taskTableBody = document.getElementById("taskTableBody");

const totalTasksElement = document.getElementById("totalTasks");
const completedTasksElement = document.getElementById("completedTasks");
const pendingTasksElement = document.getElementById("pendingTasks");
const pendingSyncElement = document.getElementById("pendingSync");

const taskModal = document.getElementById("taskModal");
const taskForm = document.getElementById("taskForm");

const modalTitle = document.getElementById("modalTitle");

const taskTitleInput = document.getElementById("taskTitle");
const taskCategoryInput = document.getElementById("taskCategory");
const taskPriorityInput = document.getElementById("taskPriority");
const taskStatusInput = document.getElementById("taskStatus");
const taskDateInput = document.getElementById("taskDate");

const closeModalButton = document.getElementById("closeModal");
const cancelModalButton = document.getElementById("cancelModal");

const searchInput = document.getElementById("searchTask");
const statusFilter = document.getElementById("statusFilter");
const priorityFilter = document.getElementById("priorityFilter");

const emptyMessage = document.getElementById("emptyMessage");

const connectionDot = document.getElementById("connectionDot");
const connectionText = document.getElementById("connectionText");
const offlineBanner = document.getElementById("offlineBanner");

const syncNowButton = document.getElementById("syncNowBtn");
const refreshTasksButton = document.getElementById("refreshTasksBtn");

const syncStatusTitle = document.getElementById("syncStatusTitle");
const syncStatusDescription = document.getElementById("syncStatusDescription");
const syncConnection = document.getElementById("syncConnection");
const syncPendingCount = document.getElementById("syncPendingCount");
const storageType = document.getElementById("storageType");
const lastSyncTime = document.getElementById("lastSyncTime");
const syncHistory = document.getElementById("syncHistory");


/* =========================================================
   3. HELPER FUNCTIONS
========================================================= */

function generateId(prefix = "TASK") {
    if (crypto.randomUUID) {
        return `${prefix}-${crypto.randomUUID()}`;
    }

    return `${prefix}-${Date.now()}-${Math.random()
        .toString(16)
        .slice(2)}`;
}


function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const characters = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return characters[character];
    });
}


function formatDate(dateValue) {
    if (!dateValue) return "Not set";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return "Not set";
    }

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}


function getTodayDate() {
    const today = new Date();
    const offset = today.getTimezoneOffset();

    return new Date(today.getTime() - offset * 60000)
        .toISOString()
        .split("T")[0];
}


function showNotification(message) {
    console.log(`[FieldSync] ${message}`);

    let notification = document.getElementById("fieldSyncNotification");

    if (!notification) {
        notification = document.createElement("div");
        notification.id = "fieldSyncNotification";

        Object.assign(notification.style, {
            position: "fixed",
            right: "20px",
            bottom: "20px",
            zIndex: "2000",
            padding: "14px 20px",
            background: "#111827",
            color: "#ffffff",
            borderRadius: "8px",
            boxShadow: "0 5px 20px rgba(0,0,0,.15)",
            fontSize: "14px"
        });

        document.body.appendChild(notification);
    }

    notification.textContent = message;
    notification.hidden = false;

    clearTimeout(notification._hideTimer);

    notification._hideTimer = setTimeout(() => {
        notification.hidden = true;
    }, 3000);
}


/* =========================================================
   4. AUTHENTICATED API REQUEST
========================================================= */

async function apiFetch(endpoint, options = {}) {
    const currentToken = sessionStorage.getItem(TOKEN_KEY);

    if (!currentToken) {
        window.location.replace("login.html");
        throw new Error("Authentication required.");
    }

    const headers = {
        Authorization: `Bearer ${currentToken}`,
        ...options.headers
    };

    if (options.body && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers,
        cache: "no-store"
    });

    if (response.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(USER_KEY);

        window.location.replace("login.html");

        throw new Error("Session expired. Please log in again.");
    }

    let result = {};

    try {
        result = await response.json();
    } catch {
        result = {};
    }

    if (!response.ok) {
        const error = new Error(
            result.message || `Request failed: ${response.status}`
        );

        error.status = response.status;
        throw error;
    }

    return result;
}


/* =========================================================
   5. INDEXEDDB INITIALIZATION
========================================================= */

function initializeDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = event => {
            const database = event.target.result;

            if (!database.objectStoreNames.contains(TASK_STORE)) {
                database.createObjectStore(TASK_STORE, {
                    keyPath: "id"
                });
            }

            if (!database.objectStoreNames.contains(SYNC_STORE)) {
                const syncStore = database.createObjectStore(SYNC_STORE, {
                    keyPath: "id"
                });

                syncStore.createIndex("createdAt", "createdAt", {
                    unique: false
                });
            }
        };

        request.onsuccess = event => {
            db = event.target.result;

            db.onversionchange = () => {
                db.close();
                db = null;
            };

            resolve(db);
        };

        request.onerror = () => {
            reject(request.error);
        };

        request.onblocked = () => {
            reject(new Error("Database upgrade is blocked."));
        };
    });
}


/* =========================================================
   6. INDEXEDDB BASIC OPERATIONS
========================================================= */

function getAllFromStore(storeName) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, "readonly");
        const request = transaction.objectStore(storeName).getAll();

        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
    });
}


function getTaskById(taskId) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(TASK_STORE, "readonly");
        const request = transaction.objectStore(TASK_STORE).get(taskId);

        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
    });
}


function getAllTasks() {
    return getAllFromStore(TASK_STORE);
}


function getSyncQueue() {
    return getAllFromStore(SYNC_STORE);
}


/* =========================================================
   7. ATOMIC SAVE + SYNC QUEUE
========================================================= */

function saveTaskAndQueue(task, action) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(
            [TASK_STORE, SYNC_STORE],
            "readwrite"
        );

        transaction.objectStore(TASK_STORE).put(task);

        transaction.objectStore(SYNC_STORE).add({
            id: generateId("SYNC"),
            action,
            taskId: task.id,
            task,
            createdAt: new Date().toISOString()
        });

        transaction.oncomplete = () => resolve();

        transaction.onerror = () => {
            reject(transaction.error);
        };

        transaction.onabort = () => {
            reject(transaction.error || new Error("Save transaction aborted."));
        };
    });
}


function deleteTaskAndQueue(taskId) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(
            [TASK_STORE, SYNC_STORE],
            "readwrite"
        );

        transaction.objectStore(TASK_STORE).delete(taskId);

        transaction.objectStore(SYNC_STORE).add({
            id: generateId("SYNC"),
            action: "delete",
            taskId,
            task: null,
            createdAt: new Date().toISOString()
        });

        transaction.oncomplete = () => resolve();

        transaction.onerror = () => {
            reject(transaction.error);
        };

        transaction.onabort = () => {
            reject(transaction.error || new Error("Delete transaction aborted."));
        };
    });
}


/* =========================================================
   8. SYNC QUEUE OPERATIONS
========================================================= */

function removeSyncOperation(operationId) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(SYNC_STORE, "readwrite");

        transaction.objectStore(SYNC_STORE).delete(operationId);

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}


/* =========================================================
   9. CONNECTION STATUS
========================================================= */

function updateConnectionStatus() {
    const online = navigator.onLine;

    if (connectionDot) {
        connectionDot.classList.toggle("online", online);
        connectionDot.classList.toggle("offline", !online);
    }

    if (connectionText) {
        connectionText.textContent = online ? "Online" : "Offline";
    }

    if (offlineBanner) {
        offlineBanner.hidden = online;
    }

    if (syncConnection) {
        syncConnection.textContent = online
            ? "Internet connection available"
            : "Working offline";
    }

    updateSyncStatus();
}


/* =========================================================
   10. TASK STATUS AND PRIORITY CLASSES
========================================================= */

function getStatusClass(status) {
    switch (status) {
        case "Completed":
            return "status-completed";

        case "In Progress":
            return "status-in-progress";

        default:
            return "status-pending";
    }
}


function getPriorityClass(priority) {
    switch (priority) {
        case "High":
            return "priority-high";

        case "Medium":
            return "priority-medium";

        default:
            return "priority-low";
    }
}


/* =========================================================
   11. RENDER TASK TABLE
========================================================= */

async function renderTasks() {
    if (!taskTableBody) return;

    const tasks = await getAllTasks();

    const searchText = searchInput?.value.trim().toLowerCase() || "";
    const selectedStatus = statusFilter?.value || "all";
    const selectedPriority = priorityFilter?.value || "all";

    const filteredTasks = tasks.filter(task => {
        const matchesSearch =
            (task.title || "").toLowerCase().includes(searchText) ||
            (task.category || "").toLowerCase().includes(searchText);

        const matchesStatus =
            selectedStatus === "all" ||
            task.status === selectedStatus;

        const matchesPriority =
            selectedPriority === "all" ||
            task.priority === selectedPriority;

        return matchesSearch && matchesStatus && matchesPriority;
    });

    filteredTasks.sort((a, b) => {
        return new Date(a.dueDate || 0) - new Date(b.dueDate || 0);
    });

    taskTableBody.innerHTML = "";

    if (filteredTasks.length === 0) {
        if (emptyMessage) {
            emptyMessage.hidden = false;
        }

        updateDashboardStats(tasks);
        return;
    }

    if (emptyMessage) {
        emptyMessage.hidden = true;
    }

    filteredTasks.forEach(task => {
        const row = document.createElement("tr");

        row.innerHTML = `
            <td>
                <strong>${escapeHTML(task.title)}</strong>
            </td>

            <td>${escapeHTML(task.category || "General")}</td>

            <td>
                <span class="${getPriorityClass(task.priority)}">
                    ${escapeHTML(task.priority || "Low")}
                </span>
            </td>

            <td>
                <span class="${getStatusClass(task.status)}">
                    ${escapeHTML(task.status || "Pending")}
                </span>
            </td>

            <td>${formatDate(task.dueDate)}</td>

            <td>
                <button
                    type="button"
                    class="edit-btn"
                    data-action="edit"
                    data-id="${escapeHTML(task.id)}">
                    Edit
                </button>

                <button
                    type="button"
                    class="delete-btn"
                    data-action="delete"
                    data-id="${escapeHTML(task.id)}">
                    Delete
                </button>
            </td>
        `;

        taskTableBody.appendChild(row);
    });

    updateDashboardStats(tasks);
}


/* =========================================================
   12. DASHBOARD STATISTICS
========================================================= */

async function updateDashboardStats(tasks = null) {
    const allTasks = tasks || await getAllTasks();
    const queue = await getSyncQueue();

    const total = allTasks.length;

    const completed = allTasks.filter(
        task => task.status === "Completed"
    ).length;

    const pending = allTasks.filter(
        task => task.status !== "Completed"
    ).length;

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

    if (syncPendingCount) {
        syncPendingCount.textContent = queue.length;
    }

    updateSyncStatus();
}


/* =========================================================
   13. OPEN TASK MODAL
========================================================= */

function openModal(task = null) {
    if (!taskModal || !taskForm) {
        console.error("Task modal or form was not found.");
        return;
    }

    taskForm.reset();

    editingTaskId = task ? task.id : null;

    if (modalTitle) {
        modalTitle.textContent = task
            ? "Edit Inspection"
            : "Create Inspection";
    }

    if (task) {
        taskTitleInput.value = task.title || "";
        taskCategoryInput.value = task.category || "";
        taskPriorityInput.value = task.priority || "Medium";
        taskStatusInput.value = task.status || "Pending";
        taskDateInput.value = task.dueDate || "";
    } else {
        taskPriorityInput.value = "Medium";
        taskStatusInput.value = "Pending";
        taskDateInput.value = getTodayDate();
    }

    taskModal.hidden = false;
    taskModal.setAttribute("aria-hidden", "false");
    taskModal.classList.add("active");

    setTimeout(() => {
        taskTitleInput?.focus();
    }, 50);
}


/* =========================================================
   14. CLOSE TASK MODAL
========================================================= */

function closeModal() {
    if (!taskModal) return;

    taskModal.hidden = true;
    taskModal.setAttribute("aria-hidden", "true");
    taskModal.classList.remove("active");

    editingTaskId = null;

    taskForm?.reset();
}


/* =========================================================
   15. SAVE TASK
========================================================= */

async function handleTaskSubmit(event) {
    event.preventDefault();

    const title = taskTitleInput.value.trim();
    const category = taskCategoryInput.value.trim();

    if (!title) {
        showNotification("Please enter an inspection title.");
        taskTitleInput.focus();
        return;
    }

    const existingTask = editingTaskId
        ? await getTaskById(editingTaskId)
        : null;

    const task = {
        id: editingTaskId || generateId("TASK"),
        title,
        category: category || "General",
        priority: taskPriorityInput.value || "Medium",
        status: taskStatusInput.value || "Pending",
        dueDate: taskDateInput.value || "",
        ownerId: currentUser.id,
        createdAt: existingTask?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };

    try {
        await saveTaskAndQueue(
            task,
            editingTaskId ? "update" : "create"
        );

        closeModal();

        await renderTasks();
        await updateDashboardStats();

        showNotification(
            navigator.onLine
                ? "Inspection saved. Synchronizing..."
                : "Inspection saved offline."
        );

        if (navigator.onLine) {
            processSyncQueue();
        }
    } catch (error) {
        console.error("Task save error:", error);
        showNotification("Unable to save inspection.");
    }
}


/* =========================================================
   16. EDIT TASK
========================================================= */

async function editTask(taskId) {
    try {
        const task = await getTaskById(taskId);

        if (!task) {
            showNotification("Inspection not found.");
            return;
        }

        openModal(task);
    } catch (error) {
        console.error("Edit task error:", error);
        showNotification("Unable to open inspection.");
    }
}


/* =========================================================
   17. DELETE TASK
========================================================= */

async function deleteTask(taskId) {
    const confirmed = window.confirm(
        "Are you sure you want to delete this inspection?"
    );

    if (!confirmed) return;

    try {
        const task = await getTaskById(taskId);

        if (!task) {
            showNotification("Inspection not found.");
            return;
        }

        await deleteTaskAndQueue(taskId);

        await renderTasks();
        await updateDashboardStats();

        showNotification(
            navigator.onLine
                ? "Inspection deleted. Synchronizing..."
                : "Inspection deleted offline."
        );

        if (navigator.onLine) {
            processSyncQueue();
        }
    } catch (error) {
        console.error("Delete task error:", error);
        showNotification("Unable to delete inspection.");
    }
}


/* =========================================================
   18. SEND ONE SYNC OPERATION
========================================================= */

async function sendSyncOperation(operation) {
    const taskId = encodeURIComponent(operation.taskId);

    if (operation.action === "create") {
        try {
            await apiFetch("/tasks", {
                method: "POST",
                body: JSON.stringify(operation.task)
            });
        } catch (error) {
            if (error.status === 409) {
                const result = await apiFetch("/tasks");

                const remoteTasks = result.tasks || [];

                const alreadyExists = remoteTasks.some(
                    task => task.id === operation.taskId
                );

                if (alreadyExists) return;
            }

            throw error;
        }

        return;
    }

    if (operation.action === "update") {
        try {
            await apiFetch(`/tasks/${taskId}`, {
                method: "PUT",
                body: JSON.stringify(operation.task)
            });
        } catch (error) {
            if (error.status === 404) {
                await apiFetch("/tasks", {
                    method: "POST",
                    body: JSON.stringify(operation.task)
                });

                return;
            }

            throw error;
        }

        return;
    }

    if (operation.action === "delete") {
        try {
            await apiFetch(`/tasks/${taskId}`, {
                method: "DELETE"
            });
        } catch (error) {
            if (error.status === 404) {
                return;
            }

            throw error;
        }
    }
}


/* =========================================================
   19. PROCESS OFFLINE SYNC QUEUE
========================================================= */

async function processSyncQueue() {
    if (isProcessingQueue || !navigator.onLine || !db) {
        return;
    }

    isProcessingQueue = true;
    updateSyncStatus();

    let successfulOperations = 0;

    try {
        const queue = await getSyncQueue();

        queue.sort((a, b) => {
            return new Date(a.createdAt) - new Date(b.createdAt);
        });

        for (const operation of queue) {
            if (!navigator.onLine) break;

            try {
                await sendSyncOperation(operation);

                await removeSyncOperation(operation.id);

                successfulOperations++;
            } catch (error) {
                console.error("Sync operation failed:", error);

                // Keep the failed operation in IndexedDB.
                // It can be retried when the connection is available.
                break;
            }
        }

        if (successfulOperations > 0) {
            const now = new Date().toISOString();

            sessionStorage.setItem(LAST_SYNC_KEY, now);

            if (lastSyncTime) {
                lastSyncTime.textContent = formatDate(now);
            }

            await loadRemoteTasks();

            showNotification(
                `${successfulOperations} operation(s) synchronized.`
            );
        }

        await updateDashboardStats();
        updateSyncHistory(successfulOperations);

    } catch (error) {
        console.error("Sync queue error:", error);
    } finally {
        isProcessingQueue = false;

        updateSyncStatus();

        await renderTasks();
        await updateDashboardStats();
    }
}


/* =========================================================
   20. LOAD REMOTE TASKS
========================================================= */

async function loadRemoteTasks() {
    if (!navigator.onLine) return;

    try {
        const result = await apiFetch("/tasks");

        const remoteTasks = result.tasks || [];

        const queue = await getSyncQueue();

        const pendingTaskIds = new Set(
            queue.map(operation => operation.taskId)
        );

        const transaction = db.transaction(TASK_STORE, "readwrite");
        const store = transaction.objectStore(TASK_STORE);

        for (const task of remoteTasks) {
            if (pendingTaskIds.has(task.id)) {
                continue;
            }

            // Store only tasks owned by the logged-in user.
            if (task.ownerId && task.ownerId !== currentUser.id) {
                continue;
            }

            store.put(task);
        }

        await new Promise((resolve, reject) => {
            transaction.oncomplete = resolve;
            transaction.onerror = () => reject(transaction.error);
            transaction.onabort = () => reject(transaction.error);
        });

    } catch (error) {
        console.error("Remote task loading failed:", error);
    }
}


/* =========================================================
   21. SYNC CENTER STATUS
========================================================= */

async function updateSyncStatus() {
    if (!db) return;

    const queue = await getSyncQueue();

    const count = queue.length;

    if (syncPendingCount) {
        syncPendingCount.textContent = count;
    }

    if (pendingSyncElement) {
        pendingSyncElement.textContent = count;
    }

    if (syncStatusTitle) {
        if (isProcessingQueue) {
            syncStatusTitle.textContent = "Synchronizing...";
        } else if (!navigator.onLine) {
            syncStatusTitle.textContent = "Offline Mode";
        } else if (count > 0) {
            syncStatusTitle.textContent = "Pending Synchronization";
        } else {
            syncStatusTitle.textContent = "All Data Synchronized";
        }
    }

    if (syncStatusDescription) {
        if (!navigator.onLine) {
            syncStatusDescription.textContent =
                "Your inspections are saved locally and will sync when online.";
        } else if (count > 0) {
            syncStatusDescription.textContent =
                `${count} operation(s) are waiting to synchronize.`;
        } else {
            syncStatusDescription.textContent =
                "Your local data is synchronized with the server.";
        }
    }

    if (storageType) {
        storageType.textContent = "IndexedDB";
    }

    if (syncNowButton) {
        syncNowButton.disabled =
            !navigator.onLine || isProcessingQueue || count === 0;
    }
}


/* =========================================================
   22. SYNC HISTORY
========================================================= */

function updateSyncHistory(count = 0) {
    if (!syncHistory || count === 0) return;

    const item = document.createElement("div");

    item.className = "sync-history-item";

    item.textContent =
        `${count} operation(s) synchronized successfully — ` +
        new Date().toLocaleString();

    syncHistory.prepend(item);
}


/* =========================================================
   23. MANUAL SYNC
========================================================= */

async function manualSync() {
    if (!navigator.onLine) {
        showNotification("You are offline. Try again when online.");
        return;
    }

    if (isProcessingQueue) {
        showNotification("Synchronization is already running.");
        return;
    }

    await processSyncQueue();
}


/* =========================================================
   24. REFRESH TASKS
========================================================= */

async function refreshTasks() {
    if (navigator.onLine) {
        await loadRemoteTasks();
    }

    await renderTasks();
    await updateDashboardStats();

    showNotification("Inspections refreshed.");
}


/* =========================================================
   25. FILTER EVENTS
========================================================= */

function setupFilters() {
    searchInput?.addEventListener("input", renderTasks);

    statusFilter?.addEventListener("change", renderTasks);

    priorityFilter?.addEventListener("change", renderTasks);
}


/* =========================================================
   26. TASK TABLE ACTIONS
========================================================= */

function setupTaskTableActions() {
    taskTableBody?.addEventListener("click", event => {
        const target = event.target;

        if (!(target instanceof Element)) return;

        const button = target.closest("[data-action]");

        if (!button) return;

        const taskId = button.dataset.id;
        const action = button.dataset.action;

        if (!taskId) return;

        if (action === "edit") {
            editTask(taskId);
        }

        if (action === "delete") {
            deleteTask(taskId);
        }
    });
}


/* =========================================================
   27. MODAL EVENTS
========================================================= */

function setupModalEvents() {
    taskForm?.addEventListener("submit", handleTaskSubmit);

    closeModalButton?.addEventListener("click", closeModal);

    cancelModalButton?.addEventListener("click", closeModal);

    taskModal?.addEventListener("click", event => {
        if (event.target === taskModal) {
            closeModal();
        }
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && taskModal && !taskModal.hidden) {
            closeModal();
        }
    });
}


/* =========================================================
   28. CREATE INSPECTION BUTTON
   One delegated listener only.
========================================================= */

function setupCreateTaskButton() {
    document.addEventListener("click", event => {
        const target = event.target;

        if (!(target instanceof Element)) return;

        const button = target.closest(
            "#createTaskBtn, #addTaskBtn, [data-open-task-modal]"
        );

        if (!button) return;

        event.preventDefault();

        openModal();
    });
}


/* =========================================================
   29. SYNC BUTTON EVENTS
========================================================= */

function setupSyncEvents() {
    syncNowButton?.addEventListener("click", manualSync);

    refreshTasksButton?.addEventListener("click", refreshTasks);
}


/* =========================================================
   30. ONLINE / OFFLINE EVENTS
========================================================= */

function setupConnectionEvents() {
    window.addEventListener("online", async () => {
        updateConnectionStatus();

        showNotification("Internet connection restored.");

        await loadRemoteTasks();

        await processSyncQueue();
    });

    window.addEventListener("offline", () => {
        updateConnectionStatus();

        showNotification("You are now working offline.");
    });

    updateConnectionStatus();
}


/* =========================================================
   31. SERVICE WORKER REGISTRATION
========================================================= */

async function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) {
        console.log("Service Workers are not supported.");
        return;
    }

    try {
        await navigator.serviceWorker.register("./sw.js");

        console.log("FieldSync Service Worker registered.");
    } catch (error) {
        console.error("Service Worker registration failed:", error);
    }
}


/* =========================================================
   32. INITIALIZE APPLICATION
========================================================= */

async function initializeApp() {
    try {
        if (!token || !currentUser) {
            return;
        }

        await initializeDatabase();

        setupFilters();
        setupTaskTableActions();
        setupModalEvents();
        setupCreateTaskButton();
        setupSyncEvents();
        setupConnectionEvents();

        if (lastSyncTime) {
            const savedSyncTime = sessionStorage.getItem(LAST_SYNC_KEY);

            lastSyncTime.textContent = savedSyncTime
                ? formatDate(savedSyncTime)
                : "Not synchronized yet";
        }

        if (navigator.onLine) {
            await loadRemoteTasks();
        }

        await renderTasks();
        await updateDashboardStats();

        registerServiceWorker();

        if (navigator.onLine) {
            processSyncQueue();
        }

        console.log("FieldSync initialized successfully.");

    } catch (error) {
        console.error("FieldSync initialization failed:", error);

        showNotification(
            "Unable to initialize FieldSync. Please refresh the page."
        );
    }
}


/* =========================================================
   33. START APPLICATION
========================================================= */

initializeApp();
