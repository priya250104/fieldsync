
/* =========================================================
   FIELDSYNC
   JWT Authentication
   Login + Registration
========================================================= */

const AUTH_API = "http://localhost:5000/api/auth";

const TOKEN_KEY = "fieldsync-token";
const USER_KEY = "fieldsync-user";

const DASHBOARD_URL = "./pages/dashboard.html";

// ---------------------------------------------------------
// ELEMENTS
// ---------------------------------------------------------

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const authMessage = document.getElementById("authMessage");

// ---------------------------------------------------------
// MESSAGE HANDLER
// ---------------------------------------------------------

function showMessage(message, isError = false) {
    if (!authMessage) return;

    authMessage.textContent = message;
    authMessage.style.color = isError ? "#dc2626" : "#059669";
}

// ---------------------------------------------------------
// SESSION HANDLER
// ---------------------------------------------------------

function saveSession(result) {
    const token =
        result.token ||
        result.accessToken ||
        result.data?.token ||
        result.data?.accessToken;

    const user =
        result.user ||
        result.data?.user ||
        null;

    if (!token || typeof token !== "string") {
        throw new Error(
            "Authentication succeeded, but the server did not return a valid JWT token."
        );
    }

    sessionStorage.setItem(TOKEN_KEY, token);

    if (user) {
        sessionStorage.setItem(USER_KEY, JSON.stringify(user));
    } else {
        sessionStorage.removeItem(USER_KEY);
    }

    return { token, user };
}

// ---------------------------------------------------------
// API RESPONSE HANDLER
// ---------------------------------------------------------

async function readAPIResponse(response) {
    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error("The server returned an invalid response.");
    }

    if (!response.ok || result.success === false) {
        throw new Error(
            result.message || `Request failed with status ${response.status}.`
        );
    }

    return result;
}

// ---------------------------------------------------------
// BUTTON HANDLER
// ---------------------------------------------------------

function setButtonLoading(button, isLoading, loadingText, normalText) {
    if (!button) return;

    button.disabled = isLoading;
    button.textContent = isLoading ? loadingText : normalText;
}

// ---------------------------------------------------------
// ALREADY AUTHENTICATED USER
// ---------------------------------------------------------

function redirectAuthenticatedUser() {
    const token = sessionStorage.getItem(TOKEN_KEY);

    const currentPage = window.location.pathname
        .split("/")
        .pop()
        .toLowerCase();

    const authPages = [
        "login.html",
        "register.html",
        "index.html"
    ];

    if (token && authPages.includes(currentPage)) {
        window.location.replace(DASHBOARD_URL);
    }
}

redirectAuthenticatedUser();

// =========================================================
// LOGIN
// =========================================================

if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const emailInput = document.getElementById("email");
        const passwordInput = document.getElementById("password");
        const button = document.getElementById("loginButton");

        if (!emailInput || !passwordInput) {
            showMessage("Login form fields are missing.", true);
            return;
        }

        const email = emailInput.value.trim();
        const password = passwordInput.value;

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
                    "Accept": "application/json"
                },
                body: JSON.stringify({
                    email,
                    password
                })
            });

            const result = await readAPIResponse(response);

            console.log("Login API response:", {
                success: result.success,
                hasToken: Boolean(
                    result.token ||
                    result.accessToken ||
                    result.data?.token ||
                    result.data?.accessToken
                ),
                hasUser: Boolean(result.user || result.data?.user)
            });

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

// =========================================================
// REGISTER
// =========================================================

if (registerForm) {
    registerForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const nameInput = document.getElementById("name");
        const emailInput = document.getElementById("email");
        const passwordInput = document.getElementById("password");
        const confirmPasswordInput =
            document.getElementById("confirmPassword");

        const button = document.getElementById("registerButton");

        if (
            !nameInput ||
            !emailInput ||
            !passwordInput ||
            !confirmPasswordInput
        ) {
            showMessage("Registration form fields are missing.", true);
            return;
        }

        const name = nameInput.value.trim();
        const email = emailInput.value.trim();
        const password = passwordInput.value;
        const confirmPassword = confirmPasswordInput.value;

        if (!name || !email || !password || !confirmPassword) {
            showMessage("Please complete all required fields.", true);
            return;
        }

        if (password !== confirmPassword) {
            showMessage("Passwords do not match.", true);
            return;
        }

        if (password.length < 8 || password.length > 72) {
            showMessage(
                "Password must contain 8 to 72 characters.",
                true
            );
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
                    "Accept": "application/json"
                },
                body: JSON.stringify({
                    name,
                    email,
                    password
                })
            });

            const result = await readAPIResponse(response);

            console.log("Registration API response:", {
                success: result.success,
                hasToken: Boolean(
                    result.token ||
                    result.accessToken ||
                    result.data?.token ||
                    result.data?.accessToken
                ),
                hasUser: Boolean(result.user || result.data?.user)
            });

            saveSession(result);

            showMessage("Account created successfully! Redirecting...");

            window.location.replace(DASHBOARD_URL);

        } catch (error) {
            console.error("Registration error:", error);
            showMessage(error.message || "Unable to create account.", true);

            setButtonLoading(
                button,
                false,
                "Creating account...",
                "Create Account"
            );
        }
    });
}

console.log("FieldSync authentication script loaded.");
