
/* =========================================================
   FIELDSYNC
   Step 8: Sync Center
   Offline Queue + Backend Synchronization + History
========================================================= */

(() => {
    "use strict";

    const FS = window.FieldSync;

    if (!FS) {
        console.error("FieldSync common.js is not loaded.");
        return;
    }


    /* =====================================================
       1. DOM ELEMENTS
    ===================================================== */

    const pendingCountElement =
        document.getElementById("syncPendingCount");

    const connectionElement =
        document.getElementById("syncConnection");

    const storageElement =
        document.getElementById("storageType");

    const statusTitle =
        document.getElementById("syncStatusTitle");

    const statusDescription =
        document.getElementById("syncStatusDescription");

    const lastSyncElement =
        document.getElementById("lastSyncTime");

    const historyContainer =
        document.getElementById("syncHistory");

    const historyEmpty =
        document.getElementById("syncHistoryEmpty");

    const syncNowButton =
        document.getElementById("syncNowBtn");

    const refreshButton =
        document.getElementById("refreshTasksBtn");


    /* =====================================================
       2. HISTORY STORAGE
    ===================================================== */

    const HISTORY_KEY =
        `fieldsync-sync-history-${FS.currentUser.id}`;

    const MAX_HISTORY = 15;


    function getHistory() {
        try {
            return JSON.parse(
                localStorage.getItem(HISTORY_KEY) || "[]"
            );
        } catch (error) {
            console.error("Unable to read sync history:", error);
            return [];
        }
    }


    function saveHistory(history) {
        localStorage.setItem(
            HISTORY_KEY,
            JSON.stringify(history.slice(0, MAX_HISTORY))
        );
    }


    function addHistory(message, type) {
        const history = getHistory();

        history.unshift({
            message,
            type,
            createdAt: new Date().toISOString()
        });

        saveHistory(history);

        renderHistory();
    }


    /* =====================================================
       3. FORMAT VALUES
    ===================================================== */

    function formatTimestamp(value) {
        if (!value) return "Never";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "Unknown";
        }

        return date.toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }


    function titleCase(value) {
        return String(value || "")
            .replace(/-/g, " ")
            .replace(/\b\w/g, character => character.toUpperCase());
    }


    /* =====================================================
       4. RENDER HISTORY
    ===================================================== */

    function renderHistory() {
        if (!historyContainer) return;

        const history = getHistory();

        historyContainer.innerHTML = "";

        if (history.length === 0) {
            if (historyEmpty) {
                historyEmpty.hidden = false;
            }

            return;
        }

        if (historyEmpty) {
            historyEmpty.hidden = true;
        }

        history.forEach(item => {
            const row = document.createElement("div");

            row.className = "sync-history-item";

            const details = document.createElement("div");

            const message = document.createElement("strong");
            message.textContent = item.message;

            const date = document.createElement("span");
            date.textContent = formatTimestamp(item.createdAt);

            details.append(message, date);

            const result = document.createElement("span");
            result.textContent = item.type === "success"
                ? "Success"
                : item.type === "error"
                    ? "Failed"
                    : "Info";

            row.append(details, result);

            historyContainer.appendChild(row);
        });
    }


    /* =====================================================
       5. UPDATE LAST SYNC TIME
    ===================================================== */

    function updateLastSyncTime() {
        const value = sessionStorage.getItem(FS.LAST_SYNC_KEY);

        if (lastSyncElement) {
            lastSyncElement.textContent = formatTimestamp(value);
        }
    }


    /* =====================================================
       6. UPDATE CONNECTION AND QUEUE
    ===================================================== */

    async function updateSyncOverview() {
        try {
            const queue = await FS.getSyncQueue();

            if (pendingCountElement) {
                pendingCountElement.textContent = queue.length;
            }

            if (connectionElement) {
                connectionElement.textContent =
                    navigator.onLine ? "Online" : "Offline";
            }

            if (storageElement) {
                storageElement.textContent = FS.db
                    ? "IndexedDB"
                    : "Unavailable";
            }

            updateLastSyncTime();

            FS.updateConnectionStatus();

        } catch (error) {
            console.error("Sync overview failed:", error);
        }
    }


    /* =====================================================
       7. CONVERT LOCAL TASK TO BACKEND FORMAT
    ===================================================== */

    function toBackendTask(task) {
        const statusMap = {
            "pending": "Pending",
            "in-progress": "In Progress",
            "completed": "Completed"
        };

        const priorityMap = {
            "low": "Low",
            "medium": "Medium",
            "high": "High"
        };

        const rawStatus = String(
            task.status || "pending"
        ).toLowerCase().replace(/\s+/g, "-");

        const rawPriority = String(
            task.priority || "medium"
        ).toLowerCase();

        return {
            id: task.id,

            title: task.title || task.name || "",

            category: task.category || "General",

            priority: priorityMap[rawPriority] || "Medium",

            status: statusMap[rawStatus] || "Pending",

            date: task.date || task.dueDate || "",

            location: task.location || "",

            description: task.description || ""
        };
    }


    /* =====================================================
       8. PROCESS ONE QUEUE OPERATION
    ===================================================== */

    async function processOperation(operation) {
        const action = operation.action;

        const taskId = operation.taskId ||
            operation.task?.id ||
            operation.data?.id;

        const task = operation.task || operation.data || null;

        if (!action || !taskId) {
            throw new Error("Invalid synchronization operation.");
        }

        if (action === "create") {
            if (!task) {
                throw new Error("Create operation has no task data.");
            }

            const payload = toBackendTask({
                ...task,
                id: taskId
            });

            try {
                await FS.apiFetch("/tasks", {
                    method: "POST",
                    body: JSON.stringify(payload)
                });

            } catch (error) {
                // A previous request may have succeeded even if
                // the client did not receive its response.
                if (error.status !== 409) {
                    throw error;
                }

                await FS.apiFetch(
                    `/tasks/${encodeURIComponent(taskId)}`
                );
            }

            return;
        }


        if (action === "update") {
            if (!task) {
                throw new Error("Update operation has no task data.");
            }

            const payload = toBackendTask({
                ...task,
                id: taskId
            });

            await FS.apiFetch(
                `/tasks/${encodeURIComponent(taskId)}`,
                {
                    method: "PUT",
                    body: JSON.stringify(payload)
                }
            );

            return;
        }


        if (action === "delete") {
            try {
                await FS.apiFetch(
                    `/tasks/${encodeURIComponent(taskId)}`,
                    {
                        method: "DELETE"
                    }
                );

            } catch (error) {
                // If the record is already deleted, the desired
                // result has already been achieved.
                if (error.status !== 404) {
                    throw error;
                }
            }

            return;
        }

        throw new Error(`Unsupported operation: ${action}`);
    }


    /* =====================================================
       9. RUN SYNCHRONIZATION
    ===================================================== */

    async function synchronize() {
        if (FS.isProcessingQueue) return;

        if (!navigator.onLine) {
            setStatus(
                "You are offline",
                "Reconnect to the internet before synchronizing."
            );

            FS.showNotification("No internet connection.");

            return;
        }

        try {
            await FS.init();

            FS.isProcessingQueue = true;

            if (syncNowButton) {
                syncNowButton.disabled = true;
                syncNowButton.textContent = "Synchronizing...";
            }

            setStatus(
                "Synchronization in progress",
                "Processing pending operations in creation order."
            );

            let queue = await FS.getSyncQueue();

            queue.sort((a, b) => {
                return new Date(a.createdAt || 0) -
                    new Date(b.createdAt || 0);
            });

            if (queue.length === 0) {
                await FS.loadRemoteTasks();

                setStatus(
                    "Everything is up to date",
                    "There are no pending operations to synchronize."
                );

                addHistory(
                    "Sync checked: no pending operations",
                    "info"
                );

                return;
            }

            let successful = 0;
            let failed = 0;

            for (const operation of queue) {
                if (!navigator.onLine) {
                    failed++;

                    setStatus(
                        "Connection lost",
                        "Remaining operations are safely stored for the next attempt."
                    );

                    break;
                }

                try {
                    await processOperation(operation);

                    // Remove an operation only after server success.
                    await FS.removeSyncOperation(operation.id);

                    successful++;

                } catch (error) {
                    failed++;

                    console.error(
                        "Synchronization operation failed:",
                        operation,
                        error
                    );

                    // Stop here to preserve oldest-first ordering.
                    break;
                }
            }

            if (successful > 0) {
                const now = new Date().toISOString();

                sessionStorage.setItem(
                    FS.LAST_SYNC_KEY,
                    now
                );

                addHistory(
                    `${successful} operation(s) synchronized successfully`,
                    "success"
                );
            }

            if (failed > 0) {
                addHistory(
                    "Some operations remain pending. Retry synchronization after checking the connection or server.",
                    "error"
                );

                setStatus(
                    "Synchronization incomplete",
                    `${successful} successful, ${failed} failed or remaining. Pending operations have been retained.`
                );

            } else {
                setStatus(
                    "Synchronization completed",
                    `${successful} operation(s) synchronized successfully.`
                );
            }

            await FS.loadRemoteTasks();

            await updateSyncOverview();

            if (failed === 0) {
                FS.showNotification(
                    "Synchronization completed successfully."
                );
            } else {
                FS.showNotification(
                    "Some operations are still pending."
                );
            }

        } catch (error) {
            console.error("Synchronization failed:", error);

            setStatus(
                "Synchronization failed",
                error.message || "Please try again."
            );

            addHistory(
                error.message || "Synchronization failed",
                "error"
            );

            FS.showNotification(
                "Synchronization failed."
            );

        } finally {
            FS.isProcessingQueue = false;

            if (syncNowButton) {
                syncNowButton.disabled = false;
                syncNowButton.textContent = "Sync Now";
            }

            await updateSyncOverview();
        }
    }


    /* =====================================================
       10. STATUS DISPLAY
    ===================================================== */

    function setStatus(title, description) {
        if (statusTitle) {
            statusTitle.textContent = title;
        }

        if (statusDescription) {
            statusDescription.textContent = description;
        }
    }


    /* =====================================================
       11. REFRESH PAGE DATA
    ===================================================== */

    async function refreshData() {
        try {
            await FS.init();

            if (navigator.onLine) {
                await FS.loadRemoteTasks();
            }

            await updateSyncOverview();

            setStatus(
                "Sync information refreshed",
                "Your local queue and connection information are up to date."
            );

        } catch (error) {
            console.error("Refresh failed:", error);

            setStatus(
                "Unable to refresh",
                error.message
            );
        }
    }


    /* =====================================================
       12. EVENT LISTENERS
    ===================================================== */

    function setupEvents() {
        if (syncNowButton) {
            syncNowButton.addEventListener(
                "click",
                synchronize
            );
        }

        if (refreshButton) {
            refreshButton.addEventListener(
                "click",
                refreshData
            );
        }

        window.addEventListener("online", () => {
            updateSyncOverview();

            setStatus(
                "Connection restored",
                "You can now synchronize pending operations."
            );

            // Automatically retry when the network returns.
            synchronize();
        });

        window.addEventListener("offline", () => {
            updateSyncOverview();

            setStatus(
                "Working offline",
                "Your pending operations remain stored locally."
            );
        });
    }


    /* =====================================================
       13. INITIALIZE SYNC CENTER
    ===================================================== */

    async function initializeSyncCenter() {
        try {
            await FS.init();

            setupEvents();

            renderHistory();

            await updateSyncOverview();

            setStatus(
                navigator.onLine
                    ? "Ready to synchronize"
                    : "Working offline",
                navigator.onLine
                    ? "Your pending operations are ready for synchronization."
                    : "Reconnect to synchronize pending operations."
            );

            console.log("--------------------------------");
            console.log("FIELDSYNC SYNC CENTER");
            console.log("Sync Center initialized.");
            console.log("--------------------------------");

        } catch (error) {
            console.error(
                "Sync Center initialization failed:",
                error
            );
        }
    }


    initializeSyncCenter();

})();
