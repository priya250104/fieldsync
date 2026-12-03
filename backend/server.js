
/* =========================================================
   FIELDSYNC BACKEND
   Express + JWT Authentication + JSON File Storage

   Features:
   1. Health Check
   2. JWT Authentication
   3. User-Specific Task Management
   4. Create Task
   5. Read Tasks
   6. Update Task
   7. Delete Task
   8. Input Validation
   9. CORS Configuration
   10. Render Deployment Support
========================================================= */

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const authMiddleware = require("./middleware/authMiddleware");
const authRoutes = require("./routes/authRoutes");

/* =========================================================
   1. INITIALIZE EXPRESS
========================================================= */

const app = express();

const PORT = process.env.PORT || 5000;

const DATA_DIRECTORY = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIRECTORY, "tasks.json");

/* =========================================================
   2. ENVIRONMENT VALIDATION
========================================================= */

if (!process.env.JWT_SECRET) {
    console.error("ERROR: JWT_SECRET is missing.");
    console.error(
        "Set JWT_SECRET in backend/.env or hosting environment variables."
    );
    process.exit(1);
}

/* =========================================================
   3. CORS CONFIGURATION
========================================================= */

// Allowed frontend origins.
// Add another frontend URL here if you use a different domain.

const allowedOrigins = [
    "http://localhost:5500",
    "http://127.0.0.1:5500",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://fieldsync-teal.vercel.app",
    "https://fieldsync-3f6r2zvgy-priya-d819.vercel.app"
];

const corsOptions = {
    origin: function (origin, callback) {

        // Allow requests without an Origin header,
        // such as Postman, curl and server-to-server requests.

        if (!origin) {
            return callback(null, true);
        }

        // Allow the exact configured frontend origins.

        if (allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        // Allow FieldSync Vercel preview deployments.
        // Example: https://fieldsync-something.vercel.app

        const isFieldSyncVercel =
            /^https:\/\/fieldsync(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(origin);

        if (isFieldSyncVercel) {
            return callback(null, true);
        }

        console.error("CORS blocked origin:", origin);

        return callback(new Error("Origin not allowed by CORS"));
    },

    methods: [
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
        "OPTIONS"
    ],

    allowedHeaders: [
        "Content-Type",
        "Authorization"
    ],

    optionsSuccessStatus: 204
};

app.use(cors(corsOptions));

/* =========================================================
   4. BODY PARSING
========================================================= */

app.use(
    express.json({
        limit: "1mb"
    })
);

app.use(
    express.urlencoded({
        extended: true,
        limit: "1mb"
    })
);

/* =========================================================
   5. JSON FILE STORAGE HELPERS
========================================================= */

async function initializeDataFile() {

    await fs.mkdir(DATA_DIRECTORY, {
        recursive: true
    });

    try {

        await fs.access(DATA_FILE);

    } catch (error) {

        if (error.code === "ENOENT") {

            await fs.writeFile(
                DATA_FILE,
                "[]",
                "utf8"
            );

        } else {
            throw error;
        }
    }
}

async function readTasks() {

    await initializeDataFile();

    const content = await fs.readFile(
        DATA_FILE,
        "utf8"
    );

    const tasks = JSON.parse(content);

    if (!Array.isArray(tasks)) {
        throw new Error(
            "Invalid tasks.json format. Expected an array."
        );
    }

    return tasks;
}

async function saveTasks(tasks) {

    if (!Array.isArray(tasks)) {
        throw new Error("Tasks must be an array.");
    }

    await initializeDataFile();

    await fs.writeFile(
        DATA_FILE,
        JSON.stringify(tasks, null, 2),
        "utf8"
    );
}

/* =========================================================
   6. TASK VALIDATION
========================================================= */

function validateTask(task) {

    if (
        !task ||
        typeof task !== "object" ||
        Array.isArray(task)
    ) {
        return false;
    }

    const validPriorities = [
        "High",
        "Medium",
        "Low"
    ];

    const validStatuses = [
        "Pending",
        "In Progress",
        "Completed"
    ];

    const title =
        typeof task.title === "string"
            ? task.title.trim()
            : "";

    const category =
        typeof task.category === "string"
            ? task.category.trim()
            : "";

    const validDate =
        typeof task.date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(task.date) &&
        !Number.isNaN(
            Date.parse(`${task.date}T00:00:00.000Z`)
        ) &&
        new Date(
            `${task.date}T00:00:00.000Z`
        ).toISOString().slice(0, 10) === task.date;

    return (
        title.length > 0 &&
        title.length <= 150 &&
        category.length > 0 &&
        category.length <= 80 &&
        validPriorities.includes(task.priority) &&
        validStatuses.includes(task.status) &&
        validDate
    );
}

/* =========================================================
   7. AUTHENTICATED USER HELPER
========================================================= */

function getUserId(req) {

    if (
        !req.user ||
        req.user.id === undefined ||
        req.user.id === null
    ) {
        return null;
    }

    return String(req.user.id);
}

/* =========================================================
   8. HEALTH CHECK
========================================================= */

app.get("/api/health", (req, res) => {

    res.status(200).json({
        success: true,
        message: "FieldSync backend is running.",
        timestamp: new Date().toISOString()
    });
});

/* =========================================================
   9. AUTHENTICATION ROUTES
========================================================= */

app.use(
    "/api/auth",
    authRoutes
);

/* =========================================================
   10. PROTECT TASK API
========================================================= */

app.use(
    "/api/tasks",
    authMiddleware
);

/* =========================================================
   11. GET ALL TASKS
========================================================= */

app.get("/api/tasks", async (req, res) => {

    try {

        const userId = getUserId(req);

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required."
            });
        }

        const tasks = await readTasks();

        const userTasks = tasks.filter(
            task => String(task.ownerId) === userId
        );

        return res.status(200).json({
            success: true,
            count: userTasks.length,
            data: userTasks
        });

    } catch (error) {

        console.error("Get tasks error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve tasks."
        });
    }
});

/* =========================================================
   12. GET SINGLE TASK
========================================================= */

app.get("/api/tasks/:id", async (req, res) => {

    try {

        const userId = getUserId(req);

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required."
            });
        }

        const tasks = await readTasks();

        const task = tasks.find(
            item =>
                item.id === req.params.id &&
                String(item.ownerId) === userId
        );

        if (!task) {
            return res.status(404).json({
                success: false,
                message: "Task not found."
            });
        }

        return res.status(200).json({
            success: true,
            data: task
        });

    } catch (error) {

        console.error("Get single task error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve task."
        });
    }
});

/* =========================================================
   13. CREATE TASK
========================================================= */

app.post("/api/tasks", async (req, res) => {

    try {

        const userId = getUserId(req);

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required."
            });
        }

        if (!validateTask(req.body)) {
            return res.status(400).json({
                success: false,
                message: "Invalid task details.",
                errors: [
                    "Title must contain 1-150 characters.",
                    "Category must contain 1-80 characters.",
                    "Priority must be High, Medium or Low.",
                    "Status must be Pending, In Progress or Completed.",
                    "Date must be a valid YYYY-MM-DD date."
                ]
            });
        }

        const tasks = await readTasks();

        const taskId =
            typeof req.body.id === "string" &&
            req.body.id.trim().length > 0
                ? req.body.id.trim()
                : `TASK-${crypto.randomUUID()}`;

        if (taskId.length > 150) {
            return res.status(400).json({
                success: false,
                message: "Task ID is too long."
            });
        }

        const duplicateTask = tasks.find(
            task => task.id === taskId
        );

        if (duplicateTask) {
            return res.status(409).json({
                success: false,
                message: "Task ID already exists."
            });
        }

        const now = new Date().toISOString();

        const newTask = {
            id: taskId,
            title: req.body.title.trim(),
            category: req.body.category.trim(),
            priority: req.body.priority,
            status: req.body.status,
            date: req.body.date,
            ownerId: userId,
            createdAt: now,
            updatedAt: now
        };

        tasks.push(newTask);

        await saveTasks(tasks);

        return res.status(201).json({
            success: true,
            message: "Task created successfully.",
            data: newTask
        });

    } catch (error) {

        console.error("Create task error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to create task."
        });
    }
});

/* =========================================================
   14. UPDATE TASK
========================================================= */

app.put("/api/tasks/:id", async (req, res) => {

    try {

        const userId = getUserId(req);

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required."
            });
        }

        if (!validateTask(req.body)) {
            return res.status(400).json({
                success: false,
                message: "Invalid task details."
            });
        }

        const tasks = await readTasks();

        const taskIndex = tasks.findIndex(
            task =>
                task.id === req.params.id &&
                String(task.ownerId) === userId
        );

        if (taskIndex === -1) {
            return res.status(404).json({
                success: false,
                message: "Task not found."
            });
        }

        const existingTask = tasks[taskIndex];

        const updatedTask = {
            ...existingTask,
            title: req.body.title.trim(),
            category: req.body.category.trim(),
            priority: req.body.priority,
            status: req.body.status,
            date: req.body.date,
            updatedAt: new Date().toISOString()
        };

        tasks[taskIndex] = updatedTask;

        await saveTasks(tasks);

        return res.status(200).json({
            success: true,
            message: "Task updated successfully.",
            data: updatedTask
        });

    } catch (error) {

        console.error("Update task error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to update task."
        });
    }
});

/* =========================================================
   15. DELETE TASK
========================================================= */

app.delete("/api/tasks/:id", async (req, res) => {

    try {

        const userId = getUserId(req);

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required."
            });
        }

        const tasks = await readTasks();

        const taskIndex = tasks.findIndex(
            task =>
                task.id === req.params.id &&
                String(task.ownerId) === userId
        );

        if (taskIndex === -1) {
            return res.status(404).json({
                success: false,
                message: "Task not found."
            });
        }

        tasks.splice(taskIndex, 1);

        await saveTasks(tasks);

        return res.status(200).json({
            success: true,
            message: "Task deleted successfully."
        });

    } catch (error) {

        console.error("Delete task error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to delete task."
        });
    }
});

/* =========================================================
   16. UNKNOWN API ROUTES
========================================================= */

app.use((req, res) => {

    res.status(404).json({
        success: false,
        message: "API route not found."
    });
});

/* =========================================================
   17. GLOBAL ERROR HANDLER
========================================================= */

app.use((error, req, res, next) => {

    console.error("Unhandled backend error:", error);

    if (res.headersSent) {
        return next(error);
    }

    if (
        error instanceof SyntaxError &&
        error.status === 400
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid JSON request body."
        });
    }

    if (error.message === "Origin not allowed by CORS") {
        return res.status(403).json({
            success: false,
            message: "This frontend origin is not allowed."
        });
    }

    return res.status(500).json({
        success: false,
        message: "Internal server error."
    });
});

/* =========================================================
   18. START SERVER
========================================================= */

app.listen(PORT, "0.0.0.0", () => {

    console.log("-----------------------------------");
    console.log("       FIELDSYNC BACKEND");
    console.log("-----------------------------------");

    console.log(`Server running on port: ${PORT}`);

    console.log(
        `Health check: http://localhost:${PORT}/api/health`
    );

    console.log("Authentication: /api/auth");
    console.log("Task API: /api/tasks (JWT protected)");
    console.log("Storage: JSON file");
    console.log("CORS: Configured");
    console.log("User-specific access: Enabled");

    console.log("-----------------------------------");
});
