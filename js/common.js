
/* =========================================================
   FIELDSYNC
   SHARED APPLICATION CORE

   JWT Authentication
   IndexedDB Storage
   Backend API Integration
   Offline Synchronization
   Automatic Profile Updates
   Connection Management
   Service Worker
========================================================= */

(() => {
    "use strict";

    /* =====================================================
       1. CONFIGURATION
    ===================================================== */

    const DB_VERSION = 2;

    const TASK_STORE = "tasks";
    const SYNC_STORE = "syncQueue";

    const DB_PREFIX = "FieldSyncDB_";

    // DEPLOYED RENDER BACKEND
    const API_URL = "https://fieldsync-backend-fgb8.onrender.com/api";

    const TOKEN_KEY = "fieldsync-token";
    const USER_KEY = "fieldsync-user";

    let db = null;
    let initPromise = null;

    let isProcessingQueue = false;
    let connectionListenersRegistered = false;

    let serviceWorkerRegistration = null;


    /* =====================================================
       2. AUTHENTICATION
    ===================================================== */

    function getLoginPath() {

        const pathname = window.location.pathname
            .replace(/\\/g, "/");

        return pathname.includes("/pages/")
            ? "../login.html"
            : "./login.html";
    }


    function redirectToLogin() {

        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(USER_KEY);

        window.location.replace(getLoginPath());
    }


    function getCurrentUser() {

        if (
            window.fieldSyncUser &&
            window.fieldSyncUser.id
        ) {
            return window.fieldSyncUser;
        }

        try {

            const savedUser = JSON.parse(
                sessionStorage.getItem(USER_KEY) || "null"
            );

            return savedUser && savedUser.id
                ? savedUser
                : null;

        } catch (error) {

            console.error(
                "Unable to read saved user:",
                error
            );

            return null;
        }
    }


    const currentUser = getCurrentUser();

    if (!currentUser) {

        console.error(
            "FieldSync: Authenticated user not found."
        );

        redirectToLogin();
        return;
    }


    const safeUserId = String(currentUser.id).replace(
        /[^a-zA-Z0-9_-]/g,
        "_"
    );

    const DB_NAME = `${DB_PREFIX}${safeUserId}`;

    const LAST_SYNC_KEY =
        `fieldsync-last-sync-${safeUserId}`;


    /* =====================================================
       3. GENERAL HELPER FUNCTIONS
    ===================================================== */

    function generateId(prefix = "TASK") {

        if (
            typeof crypto !== "undefined" &&
            typeof crypto.randomUUID === "function"
        ) {
            return `${prefix}-${crypto.randomUUID()}`;
        }

        return `${prefix}-${Date.now()}-${Math.random()
            .toString(16)
            .slice(2)}`;
    }


    function escapeHTML(value) {

        const characters = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return String(value ?? "").replace(
            /[&<>"']/g,
            character => characters[character]
        );
    }


    function formatDate(dateValue) {

        if (!dateValue) {
            return "Not set";
        }

        const value = String(dateValue);

        const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
            ? new Date(`${value}T00:00:00`)
            : new Date(value);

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

        const localDate = new Date(
            today.getTime() -
            today.getTimezoneOffset() * 60000
        );

        return localDate.toISOString().split("T")[0];
    }


    function showNotification(message) {

        console.log(`[FieldSync] ${message}`);

        if (!document.body) {
            return;
        }

        let notification = document.getElementById(
            "fieldSyncNotification"
        );

        if (!notification) {

            notification = document.createElement("div");

            notification.id = "fieldSyncNotification";

            Object.assign(notification.style, {
                position: "fixed",
                right: "20px",
                bottom: "20px",
                zIndex: "9999",
                padding: "14px 20px",
                background: "#111827",
                color: "#ffffff",
                borderRadius: "8px",
                boxShadow: "0 5px 20px rgba(0,0,0,.15)",
                fontSize: "14px",
                maxWidth: "320px"
            });

            document.body.appendChild(notification);
        }

        notification.textContent = message;
        notification.hidden = false;

        if (notification._hideTimer) {
            clearTimeout(notification._hideTimer);
        }

        notification._hideTimer = setTimeout(() => {
            notification.hidden = true;
        }, 3000);
    }


    function dispatchTaskChange(action, taskId) {

        window.dispatchEvent(
            new CustomEvent("fieldsync:tasks-changed", {
                detail: {
                    action,
                    taskId
                }
            })
        );
    }


    /* =====================================================
       4. AUTHENTICATED BACKEND API
    ===================================================== */

    async function apiFetch(endpoint, options = {}) {

        const token = sessionStorage.getItem(TOKEN_KEY);

        if (!token) {

            redirectToLogin();

            throw new Error(
                "Login session not found."
            );
        }

        const headers = new Headers(
            options.headers || {}
        );

        headers.set(
            "Authorization",
            `Bearer ${token}`
        );

        if (
            options.body &&
            !headers.has("Content-Type")
        ) {
            headers.set(
                "Content-Type",
                "application/json"
            );
        }

        const response = await fetch(
            `${API_URL}${endpoint}`,
            {
                ...options,
                headers,
                cache: "no-store"
            }
        );

        if (response.status === 401) {

            redirectToLogin();

            const error = new Error(
                "Your login session has expired."
            );

            error.status = 401;

            throw error;
        }

        let result = {};

        try {
            result = await response.json();
        } catch {
            result = {};
        }

        if (!response.ok) {

            const error = new Error(
                result.message ||
                `Request failed with status ${response.status}`
            );

            error.status = response.status;
            error.data = result;

            throw error;
        }

        return result;
    }


    /* =====================================================
       5. INITIALIZE INDEXEDDB
    ===================================================== */

    function initializeDatabase() {

        return new Promise((resolve, reject) => {

            const request = indexedDB.open(
                DB_NAME,
                DB_VERSION
            );

            request.onupgradeneeded = event => {

                const database = event.target.result;

                if (
                    !database.objectStoreNames.contains(
                        TASK_STORE
                    )
                ) {

                    database.createObjectStore(
                        TASK_STORE,
                        {
                            keyPath: "id"
                        }
                    );
                }

                if (
                    !database.objectStoreNames.contains(
                        SYNC_STORE
                    )
                ) {

                    database.createObjectStore(
                        SYNC_STORE,
                        {
                            keyPath: "id"
                        }
                    );
                }
            };

            request.onsuccess = event => {

                db = event.target.result;

                db.onversionchange = () => {

                    console.warn(
                        "IndexedDB version changed. Closing database."
                    );

                    db.close();
                    db = null;
                };

                resolve(db);
            };

            request.onerror = () => {
                reject(request.error);
            };

            request.onblocked = () => {

                console.warn(
                    "IndexedDB upgrade blocked. Close other FieldSync tabs."
                );
            };
        });
    }


    /* =====================================================
       6. DATABASE REQUEST HELPER
    ===================================================== */

    function databaseRequest(
        storeName,
        mode,
        operation
    ) {

        return new Promise((resolve, reject) => {

            if (!db) {

                reject(
                    new Error("Database is not initialized.")
                );

                return;
            }

            let transaction;
            let request;

            try {

                transaction = db.transaction(
                    storeName,
                    mode
                );

                const store = transaction.objectStore(
                    storeName
                );

                request = operation(store);

            } catch (error) {

                reject(error);
                return;
            }

            request.onsuccess = () => {
                resolve(request.result);
            };

            request.onerror = () => {
                reject(request.error);
            };

            transaction.onabort = () => {

                reject(
                    transaction.error ||
                    new Error("Database transaction aborted.")
                );
            };
        });
    }


    /* =====================================================
       7. TASK DATABASE FUNCTIONS
    ===================================================== */

    function getAllTasks() {

        return databaseRequest(
            TASK_STORE,
            "readonly",
            store => store.getAll()
        );
    }


    function getTaskById(taskId) {

        return databaseRequest(
            TASK_STORE,
            "readonly",
            store => store.get(taskId)
        );
    }


    async function saveTask(task) {

        if (!task || !task.id) {

            throw new Error(
                "A valid task ID is required."
            );
        }

        const result = await databaseRequest(
            TASK_STORE,
            "readwrite",
            store => store.put(task)
        );

        dispatchTaskChange("save", task.id);

        return result;
    }


    async function deleteTask(taskId) {

        if (!taskId) {

            throw new Error(
                "Task ID is required."
            );
        }

        const result = await databaseRequest(
            TASK_STORE,
            "readwrite",
            store => store.delete(taskId)
        );

        dispatchTaskChange("delete", taskId);

        return result;
    }


    /* =====================================================
       8. SYNC QUEUE FUNCTIONS
    ===================================================== */

    function getSyncQueue() {

        return databaseRequest(
            SYNC_STORE,
            "readonly",
            store => store.getAll()
        );
    }


    function removeSyncOperation(operationId) {

        return databaseRequest(
            SYNC_STORE,
            "readwrite",
            store => store.delete(operationId)
        );
    }


    /* =====================================================
       9. SAVE TASK + SYNC QUEUE ATOMICALLY
    ===================================================== */

    function saveTaskAndQueue(
        task,
        action = "create"
    ) {

        return new Promise((resolve, reject) => {

            if (!db) {

                reject(
                    new Error("Database is not initialized.")
                );

                return;
            }

            if (!task || !task.id) {

                reject(
                    new Error("A valid task is required.")
                );

                return;
            }

            if (!["create", "update"].includes(action)) {

                reject(
                    new Error("Invalid task operation.")
                );

                return;
            }

            const transaction = db.transaction(
                [TASK_STORE, SYNC_STORE],
                "readwrite"
            );

            const taskStore = transaction.objectStore(
                TASK_STORE
            );

            const syncStore = transaction.objectStore(
                SYNC_STORE
            );

            const now = new Date().toISOString();

            const operation = {

                id: generateId("SYNC"),

                action,

                taskId: task.id,

                task,

                data: task,

                status: "pending",

                createdAt: now,

                createdAtMs: Date.now()
            };

            taskStore.put(task);
            syncStore.add(operation);

            transaction.oncomplete = () => {

                dispatchTaskChange(
                    action,
                    task.id
                );

                resolve(operation);
            };

            transaction.onerror = () => {
                reject(transaction.error);
            };

            transaction.onabort = () => {

                reject(
                    transaction.error ||
                    new Error("Task save transaction aborted.")
                );
            };
        });
    }


    /* =====================================================
       10. DELETE TASK + SYNC QUEUE ATOMICALLY
    ===================================================== */

    function deleteTaskAndQueue(taskId) {

        return new Promise((resolve, reject) => {

            if (!db) {

                reject(
                    new Error("Database is not initialized.")
                );

                return;
            }

            if (!taskId) {

                reject(
                    new Error("Task ID is required.")
                );

                return;
            }

            const transaction = db.transaction(
                [TASK_STORE, SYNC_STORE],
                "readwrite"
            );

            const taskStore = transaction.objectStore(
                TASK_STORE
            );

            const syncStore = transaction.objectStore(
                SYNC_STORE
            );

            const operation = {

                id: generateId("SYNC"),

                action: "delete",

                taskId,

                task: null,

                data: null,

                status: "pending",

                createdAt: new Date().toISOString(),

                createdAtMs: Date.now()
            };

            taskStore.delete(taskId);
            syncStore.add(operation);

            transaction.oncomplete = () => {

                dispatchTaskChange(
                    "delete",
                    taskId
                );

                resolve(operation);
            };

            transaction.onerror = () => {
                reject(transaction.error);
            };

            transaction.onabort = () => {

                reject(
                    transaction.error ||
                    new Error("Delete transaction aborted.")
                );
            };
        });
    }


    /* =====================================================
       11. NORMALIZE TASK FOR BACKEND
    ===================================================== */

    function normalizeTaskForAPI(task) {

        if (!task || !task.id) {

            throw new Error(
                "Invalid inspection record."
            );
        }

        const allowedPriorities = [
            "High",
            "Medium",
            "Low"
        ];

        const allowedStatuses = [
            "Pending",
            "In Progress",
            "Completed"
        ];

        function normalizeValue(value, allowedValues) {

            const match = allowedValues.find(item =>
                item.toLowerCase() ===
                String(value || "").trim().toLowerCase()
            );

            if (!match) {

                throw new Error(
                    `Invalid value: ${value}`
                );
            }

            return match;
        }

        return {

            id: task.id,

            title: String(task.title || "").trim(),

            category: String(task.category || "").trim(),

            priority: normalizeValue(
                task.priority,
                allowedPriorities
            ),

            status: normalizeValue(
                task.status,
                allowedStatuses
            ),

            date: task.date || task.dueDate || getTodayDate()
        };
    }


    /* =====================================================
       12. LOAD REMOTE TASKS
    ===================================================== */

    async function loadRemoteTasks() {

        if (!navigator.onLine) {

            console.log(
                "Offline mode: using local inspections."
            );

            return [];
        }

        if (!db) {

            throw new Error(
                "Initialize FieldSync before loading remote tasks."
            );
        }

        const result = await apiFetch("/tasks");

        const remoteTasks = Array.isArray(result.data)
            ? result.data
            : [];

        const queue = await getSyncQueue();

        const pendingTaskIds = new Set(
            queue.map(operation => operation.taskId)
        );

        await new Promise((resolve, reject) => {

            const transaction = db.transaction(
                TASK_STORE,
                "readwrite"
            );

            const store = transaction.objectStore(
                TASK_STORE
            );

            for (const task of remoteTasks) {

                if (!task || !task.id) {
                    continue;
                }

                const ownerId =
                    task.ownerId || task.userId;

                if (
                    ownerId &&
                    String(ownerId) !== String(currentUser.id)
                ) {
                    continue;
                }

                if (pendingTaskIds.has(task.id)) {
                    continue;
                }

                store.put(task);
            }

            transaction.oncomplete = resolve;

            transaction.onerror = () => {
                reject(transaction.error);
            };

            transaction.onabort = () => {
                reject(transaction.error);
            };
        });

        dispatchTaskChange("remote-refresh", null);

        return remoteTasks;
    }


    /* =====================================================
       13. SYNCHRONIZE ONE OPERATION
    ===================================================== */

    async function synchronizeOperation(operation) {

        const action = String(
            operation.action || ""
        ).toLowerCase();

        const taskId =
            operation.taskId ||
            operation.task?.id ||
            operation.data?.id;

        if (!taskId) {

            throw new Error(
                "Synchronization operation has no task ID."
            );
        }

        const endpoint =
            `/tasks/${encodeURIComponent(taskId)}`;

        // CREATE
        if (action === "create") {

            const task = normalizeTaskForAPI(
                operation.task || operation.data
            );

            await apiFetch("/tasks", {
                method: "POST",
                body: JSON.stringify(task)
            });
        }

        // UPDATE
        else if (action === "update") {

            const task = normalizeTaskForAPI(
                operation.task || operation.data
            );

            await apiFetch(endpoint, {
                method: "PUT",
                body: JSON.stringify(task)
            });
        }

        // DELETE
        else if (action === "delete") {

            await apiFetch(endpoint, {
                method: "DELETE"
            });
        }

        else {

            throw new Error(
                `Unsupported operation: ${action}`
            );
        }

        // Delete queue entry only after backend success.
        await removeSyncOperation(operation.id);

        return true;
    }


    /* =====================================================
       14. SYNCHRONIZE ALL PENDING OPERATIONS
    ===================================================== */

    async function syncTasks() {

        if (!db) {
            await init();
        }

        if (isProcessingQueue) {

            return {
                success: false,
                message: "Synchronization is already running."
            };
        }

        if (!navigator.onLine) {

            return {
                success: false,
                message: "No internet connection."
            };
        }

        isProcessingQueue = true;

        let successful = 0;
        let failed = 0;
        let lastError = null;

        try {

            const queue = await getSyncQueue();

            if (!queue.length) {

                return {
                    success: true,
                    message: "All inspections are synchronized.",
                    successful: 0,
                    failed: 0
                };
            }

            queue.sort((a, b) => {

                const first =
                    a.createdAtMs ||
                    new Date(a.createdAt || 0).getTime();

                const second =
                    b.createdAtMs ||
                    new Date(b.createdAt || 0).getTime();

                return first - second;
            });

            for (const operation of queue) {

                try {

                    if (!navigator.onLine) {

                        throw new Error(
                            "Internet connection lost."
                        );
                    }

                    await synchronizeOperation(operation);

                    successful++;

                } catch (error) {

                    failed++;
                    lastError = error;

                    console.error(
                        "Sync operation failed:",
                        operation,
                        error
                    );

                    // Preserve operation order.
                    // Retry this operation before processing later ones.
                    break;
                }
            }

            const remainingQueue = await getSyncQueue();

            if (remainingQueue.length === 0) {

                setLastSyncTime();

                showNotification(
                    "All inspections synchronized successfully."
                );

            } else {

                showNotification(
                    `${successful} synchronized. ${remainingQueue.length} remaining.`
                );
            }

            dispatchTaskChange("sync", null);

            return {

                success: failed === 0,

                successful,

                failed,

                remaining: remainingQueue.length,

                message: failed === 0
                    ? "Synchronization completed successfully."
                    : lastError?.message ||
                      "Some operations could not be synchronized."
            };

        } finally {

            isProcessingQueue = false;
        }
    }


    /* =====================================================
       15. CONNECTION STATUS
    ===================================================== */

    function updateConnectionStatus() {

        const online = navigator.onLine;

        const connectionDot =
            document.getElementById("connectionDot");

        const connectionText =
            document.getElementById("connectionText");

        const offlineBanner =
            document.getElementById("offlineBanner");

        if (connectionDot) {

            connectionDot.classList.toggle(
                "online",
                online
            );

            connectionDot.classList.toggle(
                "offline",
                !online
            );
        }

        if (connectionText) {

            connectionText.textContent = online
                ? "Online"
                : "Offline";
        }

        if (offlineBanner) {
            offlineBanner.hidden = online;
        }

        document.dispatchEvent(
            new CustomEvent("fieldsync:connection-change", {
                detail: {
                    online
                }
            })
        );
    }


    function setupConnectionEvents() {

        if (connectionListenersRegistered) {

            updateConnectionStatus();
            return;
        }

        connectionListenersRegistered = true;

        window.addEventListener("online", async () => {

            updateConnectionStatus();

            showNotification(
                "Internet connection restored."
            );

            window.dispatchEvent(
                new CustomEvent("fieldsync:online")
            );

            // Automatically synchronize queued operations.
            try {

                await syncTasks();

            } catch (error) {

                console.error(
                    "Automatic synchronization failed:",
                    error
                );
            }
        });


        window.addEventListener("offline", () => {

            updateConnectionStatus();

            showNotification(
                "You are now working offline."
            );

            window.dispatchEvent(
                new CustomEvent("fieldsync:offline")
            );
        });

        updateConnectionStatus();
    }


    /* =====================================================
       16. LAST SYNCHRONIZATION TIME
    ===================================================== */

    function getLastSyncTime() {

        return localStorage.getItem(
            LAST_SYNC_KEY
        );
    }


    function setLastSyncTime(date = new Date()) {

        localStorage.setItem(
            LAST_SYNC_KEY,
            date.toISOString()
        );
    }


    /* =====================================================
       17. SERVICE WORKER
    ===================================================== */

    async function registerServiceWorker() {

        if (!("serviceWorker" in navigator)) {

            console.warn(
                "Service Workers are not supported."
            );

            return null;
        }

        try {

            const pathname = window.location.pathname
                .replace(/\\/g, "/");

            const workerPath = pathname.includes("/pages/")
                ? "../sw.js"
                : "./sw.js";

            serviceWorkerRegistration =
                await navigator.serviceWorker.register(
                    workerPath
                );

            console.log(
                "FieldSync Service Worker registered."
            );

            return serviceWorkerRegistration;

        } catch (error) {

            console.error(
                "Service Worker registration failed:",
                error
            );

            return null;
        }
    }


    /* =====================================================
       18. INITIALIZE APPLICATION
    ===================================================== */

    async function init() {

        if (db) {

            setupConnectionEvents();
            return db;
        }

        if (initPromise) {
            return initPromise;
        }

        initPromise = (async () => {

            if (!window.indexedDB) {

                throw new Error(
                    "IndexedDB is not supported."
                );
            }

            await initializeDatabase();

            setupConnectionEvents();

            console.log(
                "FieldSync database initialized."
            );

            console.log("Database:", DB_NAME);
            console.log("Version:", DB_VERSION);
            console.log("Logged-in user:", currentUser.name);

            return db;

        })();

        try {

            return await initPromise;

        } catch (error) {

            initPromise = null;

            throw error;
        }
    }


    /* =====================================================
       19. EXPOSE FIELD SYNC API
    ===================================================== */

    window.FieldSync = Object.freeze({

        // Configuration
        DB_NAME,
        DB_VERSION,
        API_URL,

        TASK_STORE,
        SYNC_STORE,

        LAST_SYNC_KEY,

        // Authentication
        token: sessionStorage.getItem(TOKEN_KEY),
        currentUser,

        // Database
        get db() {
            return db;
        },

        // Queue processing
        get isProcessingQueue() {
            return isProcessingQueue;
        },

        set isProcessingQueue(value) {
            isProcessingQueue = Boolean(value);
        },

        // Initialization
        init,
        initializeDatabase,

        // Helpers
        generateId,
        escapeHTML,
        formatDate,
        getTodayDate,
        showNotification,

        // Backend
        apiFetch,
        loadRemoteTasks,

        // Task operations
        getAllTasks,
        getTaskById,
        saveTask,
        deleteTask,

        saveTaskAndQueue,
        deleteTaskAndQueue,

        // Queue operations
        getSyncQueue,
        removeSyncOperation,

        // Synchronization
        syncTasks,
        synchronizeOperation,

        // Connection
        updateConnectionStatus,
        setupConnectionEvents,

        // Last synchronization
        getLastSyncTime,
        setLastSyncTime,

        // Service Worker
        registerServiceWorker

    });


    /* =====================================================
       20. REGISTER SERVICE WORKER
    ===================================================== */

    if (document.readyState === "complete") {

        registerServiceWorker();

    } else {

        window.addEventListener(
            "load",
            registerServiceWorker,
            { once: true }
        );
    }


    console.log(
        "FieldSync shared application core loaded."
    );

})();
