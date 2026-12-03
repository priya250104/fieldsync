
/* =========================================================
   FIELDSYNC - LOGIN & REGISTRATION
========================================================= */

const AUTH_API = "https://fieldsync-backend-fgb8.onrender.com/api/auth";

const TOKEN_KEY = "fieldsync-token";
const USER_KEY = "fieldsync-user";

const DASHBOARD_URL = "./pages/dashboard.html";

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const authMessage = document.getElementById("authMessage");

/* =========================================================
   1. MESSAGE HANDLER
========================================================= */

function showMessage(message, isError = false) {
    if (!authMessage) return;

    authMessage.textContent = message;
    authMessage.style.color = isError ? "#dc2626" : "#059669";
}

/* =========================================================
   2. SAVE SESSION
========================================================= */

function saveSession(result) {

    const token = result.token || result.data?.token;

    const user = result.user || result.data?.user;

    if (!token || typeof token !== "string") {
        throw new Error("Server did not return a valid login token.");
    }

    if (!user || !user.id) {
        throw new Error("Server did not return valid user information.");
    }

    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));

    return { token, user };
}

/* =========================================================
   3. API RESPONSE HANDLER
========================================================= */

async function readAPIResponse(response) {

    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error("Invalid server response.");
    }

    if (!response.ok || result.success === false) {
        throw new Error(
            result.message || `Request failed: ${response.status}`
        );
    }

    return result;
}

/* =========================================================
   4. BUTTON LOADING
========================================================= */

function setButtonLoading(button, loading, loadingText, normalText) {

    if (!button) return;

    button.disabled = loading;
    button.textContent = loading ? loadingText : normalText;
}

/* =========================================================
   5. REDIRECT ALREADY LOGGED-IN USER
========================================================= */

async function redirectAuthenticatedUser() {

    const token = sessionStorage.getItem(TOKEN_KEY);

    if (!token) return false;

    try {

        const response = await fetch(`${AUTH_API}/me`, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/json"
            },
            cache: "no-store"
        });

        const result = await readAPIResponse(response);

        if (!result.user) {
            throw new Error("User session could not be verified.");
        }

        sessionStorage.setItem(
            USER_KEY,
            JSON.stringify(result.user)
        );

        window.location.replace(DASHBOARD_URL);

        return true;

    } catch (error) {

        console.error("Existing session verification failed:", error);

        if (error.message.includes("401") || error.message.includes("403")) {
            sessionStorage.removeItem(TOKEN_KEY);
            sessionStorage.removeItem(USER_KEY);
        }

        return false;
    }
}

/* =========================================================
   6. LOGIN
========================================================= */

if (loginForm) {

    loginForm.addEventListener("submit", async (event) => {

        event.preventDefault();

        const emailInput = document.getElementById("email");
        const passwordInput = document.getElementById("password");
        const button = document.getElementById("loginButton");

        const email = emailInput?.value.trim();
        const password = passwordInput?.value;

        if (!email || !password) {
            showMessage("Please enter your email and password.", true);
            return;
        }

        setButtonLoading(button, true, "Signing in...", "Sign In");
        showMessage("");

        try {

            const response = await fetch(`${AUTH_API}/login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json"
                },
                body: JSON.stringify({ email, password })
            });

            const result = await readAPIResponse(response);

            saveSession(result);

            showMessage("Login successful! Redirecting...");

            window.location.replace(DASHBOARD_URL);

        } catch (error) {

            console.error("Login error:", error);

            showMessage(error.message || "Unable to log in.", true);

            setButtonLoading(button, false, "Signing in...", "Sign In");
        }
    });
}

/* =========================================================
   7. REGISTRATION
========================================================= */

if (registerForm) {

    registerForm.addEventListener("submit", async (event) => {

        event.preventDefault();

        const name = document.getElementById("name")?.value.trim();
        const email = document.getElementById("email")?.value.trim();
        const password = document.getElementById("password")?.value;
        const confirmPassword =
            document.getElementById("confirmPassword")?.value;

        const button = document.getElementById("registerButton");

        if (!name || !email || !password || !confirmPassword) {
            showMessage("Please complete all required fields.", true);
            return;
        }

        if (password !== confirmPassword) {
            showMessage("Passwords do not match.", true);
            return;
        }

        if (password.length < 8 || password.length > 72) {
            showMessage("Password must contain 8 to 72 characters.", true);
            return;
        }

        setButtonLoading(
            button,
            true,
            "Creating account...",
            "Create Account"
        );

        showMessage("");

        try {

            const response = await fetch(`${AUTH_API}/register`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json"
                },
                body: JSON.stringify({ name, email, password })
            });

            const result = await readAPIResponse(response);

            saveSession(result);

            showMessage("Account created successfully! Redirecting...");

            window.location.replace(DASHBOARD_URL);

        } catch (error) {

            console.error("Registration error:", error);

            showMessage(
                error.message || "Unable to create account.",
                true
            );

            setButtonLoading(
                button,
                false,
                "Creating account...",
                "Create Account"
            );
        }
    });
}

/* =========================================================
   8. START AUTHENTICATION PAGE
========================================================= */

redirectAuthenticatedUser();

console.log("FieldSync authentication loaded.");
