/* =====================================================
   CAMPUSRESOLVE
   STUDENT COMPLAINT MANAGEMENT SYSTEM

   Frontend Application
   AWS Cognito + API Gateway + Lambda + DynamoDB
===================================================== */


/* =====================================================
   1. AWS CONFIGURATION
===================================================== */

const CONFIG = {

    REGION: "ap-south-1",

    COGNITO_CLIENT_ID: "4bctme2l4d95lulnf5vo5s43m4",

    COGNITO_ENDPOINT:
        "https://cognito-idp.ap-south-1.amazonaws.com/",

    API_ENDPOINT:
    "https://hhlz38512c.execute-api.ap-south-1.amazonaws.com"

};


/* =====================================================
   2. APPLICATION STATE
===================================================== */

const state = {

    idToken: null,

    accessToken: null,

    refreshToken: null,

    expiresAt: null,

    user: null,

    role: null,

    complaints: [],

    currentPage: "dashboard"

};


/* =====================================================
   3. DOM HELPERS
===================================================== */

function $(selector) {

    return document.querySelector(selector);

}


function $all(selector) {

    return document.querySelectorAll(selector);

}


function show(element) {

    if (element) {
        element.classList.remove("hidden");
    }

}


function hide(element) {

    if (element) {
        element.classList.add("hidden");
    }

}


function setButtonLoading(button, loading, text) {

    if (!button) return;

    if (loading) {

        button.disabled = true;

        button.dataset.originalHtml = button.innerHTML;

        button.innerHTML = `
            <i class="fa-solid fa-spinner fa-spin"></i>
            ${text}
        `;

    } else {

        button.disabled = false;

        if (button.dataset.originalHtml) {

            button.innerHTML = button.dataset.originalHtml;

        }

    }

}


/* =====================================================
   4. NOTIFICATIONS
===================================================== */

function notify(message, type = "info", title = "") {

    const container = $("#toast-container");

    if (!container) return;

    const icons = {

        success: "fa-circle-check",

        error: "fa-circle-exclamation",

        info: "fa-circle-info"

    };

    const toast = document.createElement("div");

    toast.className = `toast ${type}`;

    const icon = document.createElement("i");

    icon.className = `fa-solid ${icons[type] || icons.info}`;

    const content = document.createElement("div");

    const heading = document.createElement("strong");

    heading.textContent = title || (
        type === "success"
            ? "Success"
            : type === "error"
                ? "Something went wrong"
                : "Information"
    );

    const description = document.createElement("p");

    description.textContent = message;

    content.append(heading, description);

    toast.append(icon, content);

    container.appendChild(toast);

    setTimeout(() => {

        toast.remove();

    }, 5000);

}


/* =====================================================
   5. JWT DECODING

   Used only to read claims for the interface.
   API Gateway independently validates the token.
===================================================== */

function decodeJWT(token) {

    try {

        const payload = token.split(".")[1];

        if (!payload) {

            throw new Error("Invalid token format.");

        }

        let base64 = payload
            .replace(/-/g, "+")
            .replace(/_/g, "/");

        base64 += "=".repeat(
            (4 - base64.length % 4) % 4
        );

        const binary = atob(base64);

        const bytes = Uint8Array.from(
            binary,
            character => character.charCodeAt(0)
        );

        const decoded = new TextDecoder().decode(bytes);

        return JSON.parse(decoded);

    } catch {

        throw new Error("Unable to read authentication token.");

    }

}


/* =====================================================
   6. READ COGNITO GROUPS
===================================================== */

function getGroups(claims) {

    let groups = claims["cognito:groups"] || [];

    if (Array.isArray(groups)) {

        return groups;

    }

    if (typeof groups === "string") {

        try {

            const parsed = JSON.parse(groups);

            if (Array.isArray(parsed)) {

                return parsed;

            }

        } catch {

            // Continue with plain string handling.

        }

        return groups
            .replace(/[\[\]"]/g, "")
            .split(",")
            .map(group => group.trim())
            .filter(Boolean);

    }

    return [];

}


/* =====================================================
   7. COGNITO LOGIN

   Uses the existing public Cognito App Client.
   No AWS access keys are stored in the frontend.
===================================================== */

async function cognitoLogin(email, password) {

    const response = await fetch(CONFIG.COGNITO_ENDPOINT, {

        method: "POST",

        headers: {

            "Content-Type": "application/x-amz-json-1.1",

            "X-Amz-Target":
                "AWSCognitoIdentityProviderService.InitiateAuth"

        },

        body: JSON.stringify({

            AuthFlow: "USER_PASSWORD_AUTH",

            ClientId: CONFIG.COGNITO_CLIENT_ID,

            AuthParameters: {

                USERNAME: email,

                PASSWORD: password

            }

        })

    });

    const data = await response.json();

    if (!response.ok) {

        throw new Error(
            data.message ||
            data.Message ||
            "Authentication failed."
        );

    }

    if (!data.AuthenticationResult) {

        throw new Error(
            "Login requires an additional authentication step."
        );

    }

    return data.AuthenticationResult;

}


/* =====================================================
   8. LOGIN FORM HANDLER
===================================================== */

async function handleLogin(event) {

    event.preventDefault();

    const email = $("#login-email").value.trim();

    const password = $("#login-password").value;

    const button = $("#login-button");

    if (!email || !password) {

        notify(
            "Please enter your email and password.",
            "error"
        );

        return;

    }

    setButtonLoading(button, true, "Signing in...");

    try {

        const result = await cognitoLogin(email, password);

        const claims = decodeJWT(result.IdToken);

        const groups = getGroups(claims);

        let role = null;

        if (groups.includes("Admins")) {

            role = "Admin";

        } else if (groups.includes("Students")) {

            role = "Student";

        }

        if (!role) {

            throw new Error(
                "Your account does not belong to an authorized group."
            );

        }

        state.idToken = result.IdToken;

        state.accessToken = result.AccessToken;

        state.refreshToken = result.RefreshToken || null;

        state.expiresAt = claims.exp;

        state.user = {

            email: claims.email || email,

            sub: claims.sub

        };

        state.role = role;

        $("#login-password").value = "";

        initializeApplication();

        notify(
            `Welcome to CampusResolve, ${role}!`,
            "success",
            "Login Successful"
        );

        if (role === "Student") {

            await loadComplaints();

        }

    } catch (error) {

        notify(
            error.message,
            "error",
            "Login Failed"
        );

    } finally {

        setButtonLoading(button, false);

    }

}


/* =====================================================
   9. AUTHENTICATION STATE
===================================================== */

function isAuthenticated() {

    if (!state.idToken || !state.expiresAt) {

        return false;

    }

    const currentTime = Math.floor(Date.now() / 1000);

    return currentTime < state.expiresAt - 15;

}


function requireAuthentication() {

    if (!isAuthenticated()) {

        logout(false);

        notify(
            "Your session has expired. Please sign in again.",
            "error",
            "Session Expired"
        );

        throw new Error("Session expired.");

    }

}


/* =====================================================
   10. API REQUEST HELPER
===================================================== */

async function apiRequest(method, body = null) {

    requireAuthentication();

    const options = {

        method,

        headers: {

            "Authorization": `Bearer ${state.idToken}`,

            "Content-Type": "application/json"

        }

    };

    if (body !== null) {

        options.body = JSON.stringify(body);

    }

    const response = await fetch(

        `${CONFIG.API_ENDPOINT}/complaints`,

        options

    );

    let data;

    try {

        data = await response.json();

    } catch {

        throw new Error(
            "Unable to read the server response."
        );

    }

    if (response.status === 401) {

        logout(false);

        throw new Error(
            "Your session has expired. Please sign in again."
        );

    }

    if (!response.ok) {

        throw new Error(

            data.message ||

            `Request failed with HTTP ${response.status}.`

        );

    }

    return data;

}


/* =====================================================
   11. INITIALIZE APPLICATION AFTER LOGIN
===================================================== */

function initializeApplication() {

    hide($("#login-screen"));

    show($("#application"));

    const isAdmin = state.role === "Admin";

    $all(".student-only").forEach(element => {

        element.classList.toggle("hidden", isAdmin);

    });

    $all(".admin-only").forEach(element => {

        element.classList.toggle("hidden", !isAdmin);

    });

    const email = state.user.email;

    const displayName = email.split("@")[0];

    $("#topbar-username").textContent = displayName;

    $("#topbar-role").textContent = state.role;

    $("#topbar-avatar").textContent = displayName
        .charAt(0)
        .toUpperCase();

    $("#dashboard-greeting").textContent = isAdmin
        ? "Welcome, Administrator!"
        : `Welcome back, ${displayName}!`;

    $("#dashboard-subtitle").textContent = isAdmin
        ? "Manage student requests securely and efficiently."
        : "Here's an overview of your submitted requests.";

    $("#student-dashboard").classList.toggle(
        "hidden",
        isAdmin
    );

    $("#admin-dashboard").classList.toggle(
        "hidden",
        !isAdmin
    );

    navigate("dashboard");

}


/* =====================================================
   12. PAGE NAVIGATION
===================================================== */

const PAGE_TITLES = {

    dashboard: "Dashboard",

    "new-complaint": "New Complaint",

    "my-complaints": "My Complaints",

    "manage-complaints": "Manage Complaints",

    about: "About Platform"

};


function navigate(page) {

    if (!PAGE_TITLES[page]) {

        return;

    }

    if (
        state.role === "Admin" &&
        ["new-complaint", "my-complaints"].includes(page)
    ) {

        return;

    }

    if (
        state.role === "Student" &&
        page === "manage-complaints"
    ) {

        return;

    }

    $all(".page").forEach(section => {

        section.classList.remove("active-page");

        section.classList.add("hidden");

    });

    const selectedPage = $(`#page-${page}`);

    if (selectedPage) {

        selectedPage.classList.remove("hidden");

        selectedPage.classList.add("active-page");

    }

    $all(".nav-item").forEach(item => {

        item.classList.toggle(
            "active",
            item.dataset.page === page
        );

    });

    $("#breadcrumb-current").textContent = PAGE_TITLES[page];

    state.currentPage = page;

    closeMobileSidebar();

    window.scrollTo({

        top: 0,

        behavior: "smooth"

    });

    if (
        page === "my-complaints" &&
        state.role === "Student"
    ) {

        loadComplaints();

    }

}


/* =====================================================
   13. LOAD REAL STUDENT COMPLAINTS
===================================================== */

async function loadComplaints() {

    if (state.role !== "Student") {

        return;

    }

    try {

        const data = await apiRequest("GET");

        state.complaints = Array.isArray(data.complaints)
            ? data.complaints
            : [];

        updateDashboardStatistics();

        renderRecentComplaints();

        renderAllComplaints();

    } catch (error) {

        if (error.message === "Session expired.") {

            return;

        }

        notify(
            error.message,
            "error",
            "Unable to Load Complaints"
        );

        const message = `
            <div class="empty-state">
                <i class="fa-solid fa-triangle-exclamation"></i>
                <h3>Unable to load complaints</h3>
                <p>Please check your connection and try again.</p>
            </div>
        `;

        $("#recent-complaints").innerHTML = message;

        $("#all-complaints").innerHTML = message;

    }

}


/* =====================================================
   14. DASHBOARD STATISTICS
===================================================== */

function updateDashboardStatistics() {

    const complaints = state.complaints;

    const countStatus = status => {

        return complaints.filter(
            complaint => complaint.status === status
        ).length;

    };

    $("#total-count").textContent = complaints.length;

    $("#pending-count").textContent = countStatus("Pending");

    $("#progress-count").textContent = countStatus("In Progress");

    $("#completed-count").textContent = countStatus("Completed");

}


/* =====================================================
   15. HTML ESCAPING

   Protects dynamically rendered user text.
===================================================== */

function escapeHTML(value) {

    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

}


/* =====================================================
   16. STATUS CLASS
===================================================== */

function statusClass(status) {

    const classes = {

        "Pending": "pending",

        "In Progress": "progress",

        "Approved": "approved",

        "Completed": "completed"

    };

    return classes[status] || "pending";

}


/* =====================================================
   17. DATE FORMATTING
===================================================== */

function formatDate(dateString) {

    if (!dateString) {

        return "Date unavailable";

    }

    const date = new Date(dateString);

    if (Number.isNaN(date.getTime())) {

        return "Date unavailable";

    }

    return date.toLocaleDateString("en-IN", {

        day: "numeric",

        month: "short",

        year: "numeric"

    });

}


/* =====================================================
   18. COMPLAINT CARD COMPONENT
===================================================== */

function complaintCard(complaint) {

    const title = escapeHTML(complaint.title);

    const description = escapeHTML(complaint.description);

    const category = escapeHTML(complaint.category);

    const id = escapeHTML(complaint.complaint_id);

    const status = escapeHTML(complaint.status);

    const date = formatDate(complaint.created_at);

    return `

        <article class="complaint-item">

            <div class="complaint-icon">

                <i class="fa-solid fa-file-lines"></i>

            </div>

            <div class="complaint-content">

                <div class="complaint-heading">

                    <h4>${title}</h4>

                    <span class="status-badge ${statusClass(complaint.status)}">
                        ${status}
                    </span>

                </div>

                <p class="complaint-description">
                    ${description}
                </p>

                <div class="complaint-meta">

                    <span>

                        <i class="fa-solid fa-tag"></i>

                        ${category}

                    </span>

                    <span>

                        <i class="fa-regular fa-calendar"></i>

                        ${date}

                    </span>

                    <span title="${id}">

                        <i class="fa-solid fa-hashtag"></i>

                        ${id}

                    </span>

                </div>

            </div>

        </article>

    `;

}


/* =====================================================
   19. EMPTY STATE
===================================================== */

function emptyComplaintsHTML() {

    return `

        <div class="empty-state">

            <i class="fa-regular fa-folder-open"></i>

            <h3>No complaints yet</h3>

            <p>
                You haven't submitted any complaints.
                Start by creating your first request.
            </p>

        </div>

    `;

}


/* =====================================================
   20. RENDER RECENT COMPLAINTS
===================================================== */

function renderRecentComplaints() {

    const container = $("#recent-complaints");

    const complaints = state.complaints.slice(0, 3);

    if (!complaints.length) {

        container.innerHTML = emptyComplaintsHTML();

        return;

    }

    container.innerHTML = complaints
        .map(complaintCard)
        .join("");

}


/* =====================================================
   21. RENDER ALL COMPLAINTS
===================================================== */

function renderAllComplaints() {

    const container = $("#all-complaints");

    if (!state.complaints.length) {

        container.innerHTML = emptyComplaintsHTML();

        return;

    }

    container.innerHTML = state.complaints
        .map(complaintCard)
        .join("");

}


/* =====================================================
   22. SUBMIT A NEW COMPLAINT
===================================================== */

async function handleComplaintSubmission(event) {

    event.preventDefault();

    if (state.role !== "Student") {

        notify(
            "Only students can submit complaints.",
            "error"
        );

        return;

    }

    const title = $("#complaint-title").value.trim();

    const category = $("#complaint-category").value;

    const description = $("#complaint-description").value.trim();

    if (!title || !category || !description) {

        notify(
            "Please complete all required fields.",
            "error"
        );

        return;

    }

    if (title.length > 100 || description.length > 2000) {

        notify(
            "The complaint exceeds the permitted character limit.",
            "error"
        );

        return;

    }

    const button = $("#submit-complaint-button");

    setButtonLoading(button, true, "Submitting...");

    try {

        const result = await apiRequest("POST", {

            title,

            category,

            description

        });

        notify(
            `Your complaint was submitted. ID: ${result.complaint_id}`,
            "success",
            "Complaint Submitted"
        );

        $("#complaint-form").reset();

        updateCharacterCounter();

        await loadComplaints();

        navigate("my-complaints");

    } catch (error) {

        if (error.message !== "Session expired.") {

            notify(
                error.message,
                "error",
                "Submission Failed"
            );

        }

    } finally {

        setButtonLoading(button, false);

    }

}


/* =====================================================
   23. CHARACTER COUNTER
===================================================== */

function updateCharacterCounter() {

    const textarea = $("#complaint-description");

    $("#character-counter").textContent =
        `${textarea.value.length} / 2000`;

}


/* =====================================================
   24. ADMIN STATUS UPDATE
===================================================== */

async function handleAdminUpdate(event) {

    event.preventDefault();

    if (state.role !== "Admin") {

        notify(
            "Administrator access is required.",
            "error"
        );

        return;

    }

    const complaintId = $("#admin-complaint-id").value.trim();

    const status = $("#admin-status").value;

    const uuidPattern =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(complaintId)) {

        notify(
            "Please enter a valid complaint UUID.",
            "error"
        );

        return;

    }

    if (!status) {

        notify(
            "Please select a complaint status.",
            "error"
        );

        return;

    }

    const button = $("#admin-update-button");

    setButtonLoading(button, true, "Updating...");

    try {

        const result = await apiRequest("PUT", {

            complaint_id: complaintId,

            status

        });

        notify(
            "Complaint status updated successfully.",
            "success",
            "Update Complete"
        );

        displayAdminResult(result.complaint);

        $("#admin-update-form").reset();

    } catch (error) {

        if (error.message !== "Session expired.") {

            notify(
                error.message,
                "error",
                "Update Failed"
            );

        }

    } finally {

        setButtonLoading(button, false);

    }

}


/* =====================================================
   25. ADMIN UPDATE RESULT
===================================================== */

function displayAdminResult(complaint) {

    if (!complaint) return;

    const container = $("#admin-update-result");

    show(container);

    const result = $("#admin-result-content");

    result.replaceChildren();

    const fields = [

        ["Complaint ID", complaint.complaint_id],

        ["Title", complaint.title],

        ["Category", complaint.category],

        ["Updated Status", complaint.status]

    ];

    fields.forEach(([label, value]) => {

        const row = document.createElement("div");

        row.className = "result-field";

        const strong = document.createElement("strong");

        strong.textContent = `${label}: `;

        const span = document.createElement("span");

        span.textContent = value ?? "";

        row.append(strong, span);

        result.appendChild(row);

    });

}


/* =====================================================
   26. LOGOUT
===================================================== */

function logout(showNotification = true) {

    state.idToken = null;

    state.accessToken = null;

    state.refreshToken = null;

    state.expiresAt = null;

    state.user = null;

    state.role = null;

    state.complaints = [];

    state.currentPage = "dashboard";

    $("#login-form").reset();

    hide($("#application"));

    show($("#login-screen"));

    closeMobileSidebar();

    if (showNotification) {

        notify(
            "You have signed out successfully.",
            "success"
        );

    }

}


/* =====================================================
   27. PASSWORD VISIBILITY
===================================================== */

function togglePasswordVisibility() {

    const input = $("#login-password");

    const button = $("#toggle-password");

    const icon = button.querySelector("i");

    if (input.type === "password") {

        input.type = "text";

        icon.className = "fa-regular fa-eye-slash";

        button.setAttribute("aria-label", "Hide password");

    } else {

        input.type = "password";

        icon.className = "fa-regular fa-eye";

        button.setAttribute("aria-label", "Show password");

    }

}


/* =====================================================
   28. MOBILE SIDEBAR
===================================================== */

function openMobileSidebar() {

    $("#sidebar").classList.add("open");

    show($("#sidebar-overlay"));

}


function closeMobileSidebar() {

    $("#sidebar").classList.remove("open");

    hide($("#sidebar-overlay"));

}


/* =====================================================
   29. EVENT LISTENERS
===================================================== */

function initializeEventListeners() {

    // Authentication

    $("#login-form").addEventListener(
        "submit",
        handleLogin
    );

    $("#toggle-password").addEventListener(
        "click",
        togglePasswordVisibility
    );


    // Complaint submission

    $("#complaint-form").addEventListener(
        "submit",
        handleComplaintSubmission
    );

    $("#complaint-description").addEventListener(
        "input",
        updateCharacterCounter
    );

    $("#complaint-form").addEventListener(
        "reset",
        () => setTimeout(updateCharacterCounter, 0)
    );


    // Admin update

    $("#admin-update-form").addEventListener(
        "submit",
        handleAdminUpdate
    );


    // Navigation

    $all("[data-page]").forEach(button => {

        button.addEventListener("click", () => {

            navigate(button.dataset.page);

        });

    });


    // Refresh complaints

    $("#refresh-complaints").addEventListener(
        "click",
        loadComplaints
    );


    // Logout

    $("#sidebar-logout").addEventListener(
        "click",
        () => logout()
    );


    // Mobile navigation

    $("#mobile-menu-button").addEventListener(
        "click",
        openMobileSidebar
    );

    $("#sidebar-overlay").addEventListener(
        "click",
        closeMobileSidebar
    );

}


/* =====================================================
   30. START APPLICATION
===================================================== */

document.addEventListener("DOMContentLoaded", () => {

    initializeEventListeners();

    updateCharacterCounter();

    console.log(
        "CampusResolve frontend initialized successfully."
    );

});