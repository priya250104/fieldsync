
/* =========================================================
   FIELDSYNC
   Dashboard Authentication + User Profile + Logout
========================================================= */

const AUTH_API_URL = "http://localhost:5000/api/auth";

const TOKEN_KEY = "fieldsync-token";
const USER_KEY = "fieldsync-user";


/* =========================================================
   1. LOGOUT
========================================================= */

function logoutUser() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);

    window.location.replace("/login.html");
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
        userAvatar.textContent = user.name
            ? user.name.trim().charAt(0).toUpperCase()
            : "U";
    }
}


/* =========================================================
   3. LOGOUT BUTTON
========================================================= */

function setupLogout() {
    const logoutBtn = document.getElementById("logoutBtn");

    if (logoutBtn && !logoutBtn.dataset.logoutBound) {
        logoutBtn.dataset.logoutBound = "true";
        logoutBtn.addEventListener("click", logoutUser);
    }
}


/* =========================================================
   4. LOAD COMMON.JS AND PAGE SCRIPT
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
        console.log("common.js loaded successfully.");

        const pageScript = document.createElement("script");

        pageScript.src = `../js/${scriptName}`;

        pageScript.onload = () => {
            console.log(`${scriptName} loaded successfully.`);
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
   5. VERIFY AUTHENTICATION
========================================================= */

async function verifyDashboardAccess() {
    console.log("Checking FieldSync authentication...");

    const token = sessionStorage.getItem(TOKEN_KEY);

    if (!token) {
        console.warn("No login token found. Redirecting to login.");

        window.location.replace("../login.html");
        return;
    }

    try {
        const response = await fetch(`${AUTH_API_URL}/me`, {
            method: "GET",
            headers: {
                "Authorization": `Bearer ${token}`,
                "Accept": "application/json"
            },
            cache: "no-store"
        });

        console.log(
            "Authentication response status:",
            response.status
        );

        let result;

        try {
            result = await response.json();
        } catch {
            throw new Error("Authentication server returned invalid JSON.");
        }

        console.log("Authentication response:", result);

        if (!response.ok || !result.success || !result.user) {
            console.error("Authentication failed.");

            logoutUser();
            return;
        }

        // Store authenticated user.
        window.fieldSyncUser = result.user;

        sessionStorage.setItem(
            USER_KEY,
            JSON.stringify(result.user)
        );

        // Display profile.
        displayUser(result.user);

        // Setup logout.
        setupLogout();

        // Remove authentication loading state.
        document.body.classList.remove("auth-checking");

        // Load the correct page scripts.
        loadPageScript();

        console.log("Authentication successful!");
        console.log("Welcome:", result.user.name || "User");

    } catch (error) {
        console.error("Dashboard authentication error:", error);

        const loadingScreen = document.querySelector(".auth-loading");

        if (loadingScreen) {
            loadingScreen.innerHTML = `
                <h2>FieldSync</h2>
                <p>Unable to verify your account.</p>
                <p>${error.message}</p>
                <button onclick="window.location.reload()">
                    Retry
                </button>
            `;
        }
    }
}


/* =========================================================
   6. START AUTHENTICATION
========================================================= */

verifyDashboardAccess();
