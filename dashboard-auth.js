
/* =========================================================
   FIELDSYNC - DASHBOARD AUTHENTICATION
========================================================= */

const AUTH_API_URL = "https://fieldsync-backend-fgb8.onrender.com/api/auth";

const TOKEN_KEY = "fieldsync-token";
const USER_KEY = "fieldsync-user";

const LOGIN_URL = "../login.html";

/* =========================================================
   1. LOGOUT
========================================================= */

function logoutUser() {

    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);

    window.fieldSyncUser = null;

    window.location.replace(LOGIN_URL);
}

/* =========================================================
   2. DISPLAY USER
========================================================= */

function displayUser(user) {

    const userName = document.getElementById("userName");
    const userEmail = document.getElementById("userEmail");
    const userAvatar = document.getElementById("userAvatar");

    if (userName) {
        userName.textContent = user.name || "User";
    }

    if (userEmail) {
        userEmail.textContent = user.email || "";
    }

    if (userAvatar) {
        userAvatar.textContent =
            (user.name || "User").trim().charAt(0).toUpperCase();
    }
}

/* =========================================================
   3. LOGOUT BUTTON
========================================================= */

function setupLogout() {

    const logoutBtn = document.getElementById("logoutBtn");

    if (!logoutBtn || logoutBtn.dataset.logoutBound) return;

    logoutBtn.dataset.logoutBound = "true";

    logoutBtn.addEventListener("click", logoutUser);
}

/* =========================================================
   4. LOAD PAGE SCRIPTS
========================================================= */

function loadPageScript() {

    const pageName = window.location.pathname
        .split("/")
        .pop()
        .toLowerCase();

    const pageScripts = {
        "dashboard.html": "dashboard.js",
        "inspections.html": "inspections.js",
        "create-inspection.html": "create-inspection.js",
        "sync-center.html": "sync-center.js",
        "profile.html": "profile.js"
    };

    const scriptName = pageScripts[pageName];

    if (!scriptName) {
        console.error("Page script not found:", pageName);
        return;
    }

    const commonScript = document.createElement("script");

    commonScript.src = "../js/common.js";

    commonScript.onload = () => {

        console.log("common.js loaded.");

        const pageScript = document.createElement("script");

        pageScript.src = `../js/${scriptName}`;

        pageScript.onload = () => {
            console.log(`${scriptName} loaded.`);
        };

        pageScript.onerror = () => {
            console.error(`Unable to load ${scriptName}.`);
        };

        document.body.appendChild(pageScript);
    };

    commonScript.onerror = () => {
        console.error("Unable to load common.js.");
    };

    document.body.appendChild(commonScript);
}

/* =========================================================
   5. VERIFY DASHBOARD ACCESS
========================================================= */

async function verifyDashboardAccess() {

    console.log("Checking FieldSync authentication...");

    const token = sessionStorage.getItem(TOKEN_KEY);

    if (!token) {

        console.warn("No token found.");

        window.location.replace(LOGIN_URL);

        return;
    }

    try {

        const response = await fetch(`${AUTH_API_URL}/me`, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/json"
            },
            cache: "no-store"
        });

        let result;

        try {
            result = await response.json();
        } catch {
            throw new Error("Invalid authentication server response.");
        }

        console.log("Authentication response:", response.status, result);

        if (response.status === 401 || response.status === 403) {

            sessionStorage.removeItem(TOKEN_KEY);
            sessionStorage.removeItem(USER_KEY);

            window.location.replace(LOGIN_URL);

            return;
        }

        if (!response.ok) {
            throw new Error(
                result.message || `Server error: ${response.status}`
            );
        }

        const user = result.user || result.data?.user;

        if (!result.success || !user || !user.id) {
            throw new Error("Unable to verify your user account.");
        }

        window.fieldSyncUser = user;

        sessionStorage.setItem(
            USER_KEY,
            JSON.stringify(user)
        );

        displayUser(user);

        setupLogout();

        document.body.classList.remove("auth-checking");

        loadPageScript();

        console.log("Dashboard authentication successful.");

    } catch (error) {

        console.error("Dashboard authentication error:", error);

        const loadingScreen =
            document.querySelector(".auth-loading");

        if (loadingScreen) {

            loadingScreen.innerHTML = `
                <h2>FieldSync</h2>
                <p>Unable to verify your account.</p>
                <p>${error.message}</p>
                <button onclick="window.location.reload()">
                    Retry
                </button>
                <button onclick="logoutUser()">
                    Back to Login
                </button>
            `;
        }

        document.body.classList.remove("auth-checking");
    }
}

/* =========================================================
   6. START
========================================================= */

verifyDashboardAccess();

console.log("FieldSync dashboard authentication loaded.");
