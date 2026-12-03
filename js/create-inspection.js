
/* =========================================================
   FIELDSYNC
   Step 7: Create Inspection
   Form Validation + IndexedDB + Offline Sync Queue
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


    /* =====================================================
       2. DOM ELEMENTS
    ===================================================== */

    const form = document.getElementById("inspectionForm");

    const titleInput = document.getElementById(
        "inspectionTitle"
    );

    const categoryInput = document.getElementById(
        "inspectionCategory"
    );

    const priorityInput = document.getElementById(
        "inspectionPriority"
    );

    const statusInput = document.getElementById(
        "inspectionStatus"
    );

    const dateInput = document.getElementById(
        "inspectionDate"
    );

    const locationInput = document.getElementById(
        "inspectionLocation"
    );

    const descriptionInput = document.getElementById(
        "inspectionDescription"
    );

    const saveButton = document.getElementById(
        "saveInspectionBtn"
    );


    /* =====================================================
       3. SET DEFAULT DATE
    ===================================================== */

    function setDefaultDate() {
        if (!dateInput) return;

        dateInput.min = FS.getTodayDate();

        if (!dateInput.value) {
            dateInput.value = FS.getTodayDate();
        }
    }


    /* =====================================================
       4. FORM VALIDATION
    ===================================================== */

    function validateForm() {
        const title = titleInput.value.trim();
        const category = categoryInput.value;
        const dueDate = dateInput.value;

        if (!title) {
            FS.showNotification(
                "Please enter an inspection title."
            );

            titleInput.focus();
            return false;
        }

        if (!category) {
            FS.showNotification(
                "Please select an inspection category."
            );

            categoryInput.focus();
            return false;
        }

        if (!dueDate) {
            FS.showNotification(
                "Please select a due date."
            );

            dateInput.focus();
            return false;
        }

        if (dueDate < FS.getTodayDate()) {
            FS.showNotification(
                "Due date cannot be in the past."
            );

            dateInput.focus();
            return false;
        }

        return true;
    }


    /* =====================================================
       5. CREATE INSPECTION OBJECT
    ===================================================== */

    function buildInspection() {
        const now = new Date().toISOString();

        return {
            id: FS.generateId("TASK"),

            title: titleInput.value.trim(),

            category: categoryInput.value,

            priority: priorityInput.value,

            status: statusInput.value,

            dueDate: dateInput.value,

            location: locationInput.value.trim(),

            description: descriptionInput.value.trim(),

            userId: FS.currentUser.id,

            ownerId: FS.currentUser.id,

            createdAt: now,

            updatedAt: now,

            syncStatus: "pending"
        };
    }


    /* =====================================================
       6. SAVE INSPECTION
    ===================================================== */

    async function handleFormSubmit(event) {
        event.preventDefault();

        if (saveButton.disabled) return;

        if (!validateForm()) return;

        try {
            saveButton.disabled = true;
            saveButton.textContent = "Saving...";

            await FS.init();

            const inspection = buildInspection();

            // Save inspection and sync operation together.
            await FS.saveTaskAndQueue(
                inspection,
                "create"
            );

            FS.showNotification(
                navigator.onLine
                    ? "Inspection saved. Synchronization is pending."
                    : "Inspection saved offline successfully."
            );

            console.log(
                "Inspection created:",
                inspection
            );

            form.reset();

            setDefaultDate();

            // Return to the inspections page.
            window.location.href = "./inspections.html";

        } catch (error) {
            console.error(
                "Inspection creation failed:",
                error
            );

            FS.showNotification(
                "Unable to save inspection. Please try again."
            );

            saveButton.disabled = false;
            saveButton.textContent = "Save Inspection";
        }
    }


    /* =====================================================
       7. INITIALIZE PAGE
    ===================================================== */

    async function initializeCreateInspection() {
        try {
            await FS.init();

            setDefaultDate();

            form.addEventListener(
                "submit",
                handleFormSubmit
            );

            console.log("--------------------------------");
            console.log("FIELDSYNC CREATE INSPECTION");
            console.log("Create inspection page initialized.");
            console.log("--------------------------------");

        } catch (error) {
            console.error(
                "Page initialization failed:",
                error
            );

            FS.showNotification(
                "Unable to initialize the inspection form."
            );
        }
    }


    initializeCreateInspection();

})();
