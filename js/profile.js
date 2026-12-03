
/* =========================================================
   FIELDSYNC - PROFILE PAGE
========================================================= */

(() => {
    "use strict";

    const FS = window.FieldSync;

    const API_URL = "http://localhost:5000/api";

    let isRefreshing = false;

    function getStoredUser() {
        try {
            return JSON.parse(
                sessionStorage.getItem("fieldsync-user") || "null"
            );
        } catch {
            return null;
        }
    }

    function showMessage(message) {
        const element = document.getElementById("profileMessage");

        if (element) {
            element.textContent = message;
        }
    }

    function displayUser() {
        const user =
            FS?.currentUser ||
            window.fieldSyncUser ||
            getStoredUser();

        if (!user) {
            showMessage("Unable to load account information.");
            return;
        }

        const name = user.name || "User";
        const email = user.email || "Email not available";

        const nameElement = document.getElementById("profileName");
        const emailElement = document.getElementById("profileEmail");
        const initialsElement = document.getElementById("profileInitials");
        const statusElement = document.getElementById("profileStatus");

        if (nameElement) nameElement.textContent = name;
        if (emailElement) emailElement.textContent = email;

        if (initialsElement) {
            initialsElement.textContent = name
                .trim()
                .charAt(0)
                .toUpperCase();
        }

        if (statusElement) {
            statusElement.textContent = "Verified";
        }
    }

    async function refreshProfileData() {
        if (isRefreshing || !FS) return;

        isRefreshing = true;

        try {
            await FS.init();

            const [tasks, queue] = await Promise.all([
                FS.getAllTasks(),
                FS.getSyncQueue()
            ]);

            const total = tasks.length;

            const completed = tasks.filter(task =>
                String(task.status).toLowerCase() === "completed"
            ).length;

            const pending = tasks.filter(task =>
                String(task.status).toLowerCase() === "pending"
            ).length;

            const inProgress = tasks.filter(task =>
                String(task.status).toLowerCase() === "in progress"
            ).length;

            const elements = {
                profileTotalTasks: total,
                profileCompletedTasks: completed,
                profilePendingTasks: pending,
                profileInProgressTasks: inProgress,
                profilePendingSync: queue.length
            };

            Object.entries(elements).forEach(([id, value]) => {
                const element = document.getElementById(id);

                if (element) {
                    element.textContent = value;
                }
            });

            const storage = document.getElementById("profileStorage");

            if (storage) {
                storage.textContent = "IndexedDB";
            }

            const backend = document.getElementById("profileBackend");

            if (backend) {
                backend.textContent = "Checking...";
            }

            showMessage("Profile information updated.");

        } catch (error) {
            console.error("Profile data error:", error);
            showMessage("Unable to load inspection statistics.");
        } finally {
            isRefreshing = false;
        }
    }

    async function checkBackendStatus() {
        const backend = document.getElementById("profileBackend");

        if (!backend) return;

        try {
            const response = await fetch(`${API_URL}/health`, {
                method: "GET",
                cache: "no-store"
            });

            const result = await response.json();

            backend.textContent =
                response.ok && result.success
                    ? "Connected"
                    : "Unavailable";

        } catch (error) {
            console.error("Backend status error:", error);
            backend.textContent = "Unavailable";
        }
    }

    async function handleRefresh() {
        displayUser();
        await refreshProfileData();
        await checkBackendStatus();
    }

    async function handleSync() {
        if (!FS) return;

        const button = document.getElementById("syncNowBtn");

        if (button) {
            button.disabled = true;
            button.textContent = "Synchronizing...";
        }

        try {
            const result = await FS.syncTasks();

            await refreshProfileData();
            await checkBackendStatus();

            showMessage(result.message);

        } catch (error) {
            console.error("Profile synchronization error:", error);
            showMessage("Synchronization failed: " + error.message);

        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = "⇧ Sync Now";
            }
        }
    }

    function setupProfileEvents() {
        const refreshButton =
            document.getElementById("refreshProfileBtn");

        const syncButton =
            document.getElementById("syncNowBtn");

        if (refreshButton && !refreshButton.dataset.bound) {
            refreshButton.dataset.bound = "true";
            refreshButton.addEventListener("click", handleRefresh);
        }

        if (syncButton && !syncButton.dataset.bound) {
            syncButton.dataset.bound = "true";
            syncButton.addEventListener("click", handleSync);
        }

        window.addEventListener(
            "fieldsync:tasks-changed",
            () => refreshProfileData()
        );

        window.addEventListener(
            "fieldsync:connection-change",
            () => checkBackendStatus()
        );
    }

    async function initializeProfile() {
        console.log("FieldSync Profile: Initializing...");

        if (!FS) {
            console.error("FieldSync shared core not found.");
            showMessage("Application core not loaded. Please refresh.");
            return;
        }

        try {
            await FS.init();

            displayUser();
            setupProfileEvents();

            await refreshProfileData();
            await checkBackendStatus();

            console.log("FieldSync Profile: Ready.");

        } catch (error) {
            console.error("Profile initialization failed:", error);
            showMessage("Profile initialization failed: " + error.message);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeProfile,
            { once: true }
        );
    } else {
        initializeProfile();
    }

})();
