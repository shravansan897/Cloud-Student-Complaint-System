/* ==========================================================
   CAMPUSRESOLVE
   NEON NOIR EDITION

   AWS Cognito + API Gateway + Lambda + DynamoDB
========================================================== */


/* ==========================================================
   1. AWS CONFIGURATION
========================================================== */

const CONFIG = {

    REGION: "ap-south-1",

    COGNITO_CLIENT_ID: "4bctme2l4d95lulnf5vo5s43m4",

    COGNITO_ENDPOINT:
        "https://cognito-idp.ap-south-1.amazonaws.com/",

    API_ENDPOINT:
        "https://hhlz38512c.execute-api.ap-south-1.amazonaws.com"

};


/* ==========================================================
   2. APPLICATION STATE
========================================================== */

const state = {

    idToken: null,
    accessToken: null,
    refreshToken: null,

    expiresAt: null,

    user: null,
    role: null,

    complaints: [],
    adminComplaints: [],

    selectedComplaint: null,

    currentPage: "dashboard"

};


/* ==========================================================
   3. DOM UTILITIES
========================================================== */

function $(selector) {
    return document.querySelector(selector);
}

function $all(selector) {
    return document.querySelectorAll(selector);
}

function show(element) {
    if (element) element.classList.remove("hidden");
}

function hide(element) {
    if (element) element.classList.add("hidden");
}

function setButtonLoading(button, loading, text = "Loading...") {

    if (!button) return;

    if (loading) {

        if (button.disabled) return;

        button.dataset.originalHtml = button.innerHTML;
        button.disabled = true;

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


/* ==========================================================
   4. TOAST NOTIFICATIONS
========================================================== */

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
        type === "success" ? "Success" :
        type === "error" ? "Something went wrong" :
        "Information"
    );

    const description = document.createElement("p");

    description.textContent = String(message);

    content.append(heading, description);
    toast.append(icon, content);

    container.appendChild(toast);

    setTimeout(() => toast.remove(), 5000);

}


/* ==========================================================
   5. SECURITY AND FORMATTING
========================================================== */

function escapeHTML(value) {

    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

}

function decodeJWT(token) {

    try {

        const payload = token.split(".")[1];

        let base64 = payload
            .replace(/-/g, "+")
            .replace(/_/g, "/");

        base64 += "=".repeat((4 - base64.length % 4) % 4);

        const binary = atob(base64);

        const bytes = Uint8Array.from(
            binary,
            character => character.charCodeAt(0)
        );

        return JSON.parse(new TextDecoder().decode(bytes));

    } catch {

        throw new Error("Unable to read authentication token.");

    }

}

function getGroups(claims) {

    let groups = claims["cognito:groups"] || [];

    if (Array.isArray(groups)) return groups;

    if (typeof groups === "string") {

        try {

            const parsed = JSON.parse(groups);

            if (Array.isArray(parsed)) return parsed;

        } catch {
            // Handle alternative group string formats below.
        }

        return groups
            .replace(/[\[\]"]/g, "")
            .split(",")
            .map(group => group.trim())
            .filter(Boolean);

    }

    return [];

}

function formatDate(value) {

    if (!value) return "Unavailable";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Unavailable";

    return date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });

}

function statusClass(status) {

    const classes = {
        "Pending": "pending",
        "In Progress": "progress",
        "Approved": "approved",
        "Completed": "completed"
    };

    return classes[status] || "pending";

}


/* ==========================================================
   6. AMAZON COGNITO AUTHENTICATION
========================================================== */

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
            "Your account requires an additional authentication step."
        );

    }

    return data.AuthenticationResult;

}


/* ==========================================================
   7. LOGIN HANDLER
========================================================== */

async function handleLogin(event) {

    event.preventDefault();

    const email = $("#login-email").value.trim();
    const password = $("#login-password").value;

    const button = $("#login-button");

    if (!email || !password) {

        notify("Enter your email and password.", "error");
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
                "Your account is not assigned to an authorized group."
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
        } else {
            await loadAdminComplaints();
        }

    } catch (error) {

        notify(error.message, "error", "Login Failed");

    } finally {

        setButtonLoading(button, false);

    }

}


/* ==========================================================
   8. SESSION MANAGEMENT
========================================================== */

function isAuthenticated() {

    if (!state.idToken || !state.expiresAt) return false;

    const now = Math.floor(Date.now() / 1000);

    return now < state.expiresAt - 15;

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


/* ==========================================================
   9. API GATEWAY REQUESTS
========================================================== */

async function apiRequest(method, body = null) {

    requireAuthentication();

    const options = {

        method,

        headers: {
            Authorization: `Bearer ${state.idToken}`,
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
        throw new Error("Unable to read the server response.");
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


/* ==========================================================
   10. INITIALIZE DASHBOARD
========================================================== */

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

    $("#topbar-avatar").textContent =
        displayName.charAt(0).toUpperCase();

    $("#dashboard-greeting").textContent = isAdmin
        ? "Welcome, Administrator!"
        : `Welcome back, ${displayName}!`;

    $("#dashboard-subtitle").textContent = isAdmin
        ? "Manage student requests securely and efficiently."
        : "Here's an overview of your submitted requests.";

    $("#student-dashboard").classList.toggle("hidden", isAdmin);
    $("#admin-dashboard").classList.toggle("hidden", !isAdmin);

    /*
       The existing HTML's Admin navigation buttons point
       to manage-complaints. We redirect them to our new
       searchable management table.
    */

    navigate("dashboard");

}


/* ==========================================================
   11. PAGE NAVIGATION
========================================================== */

const PAGE_TITLES = {

    dashboard: "Dashboard",

    "new-complaint": "New Complaint",

    "my-complaints": "My Complaints",

    "manage-complaints": "Manage Complaints",

    "admin-complaints": "All Student Complaints",

    about: "About Platform"

};

function navigate(page) {

    if (!state.role) return;

    // Make the searchable table our primary Admin page.
    if (page === "manage-complaints" && state.role === "Admin") {
        page = "admin-complaints";
    }

    if (!PAGE_TITLES[page]) return;

    const studentPages = [
        "new-complaint",
        "my-complaints"
    ];

    const adminPages = [
        "manage-complaints",
        "admin-complaints"
    ];

    if (state.role === "Admin" && studentPages.includes(page)) {
        return;
    }

    if (state.role === "Student" && adminPages.includes(page)) {
        return;
    }

    $all(".page").forEach(section => {

        section.classList.remove("active-page");
        section.classList.add("hidden");

    });

    const selectedPage = $(`#page-${page}`);

    if (!selectedPage) return;

    selectedPage.classList.remove("hidden");
    selectedPage.classList.add("active-page");

    $all(".nav-item").forEach(button => {

        let target = button.dataset.page;

        if (target === "manage-complaints" && state.role === "Admin") {
            target = "admin-complaints";
        }

        button.classList.toggle("active", target === page);

    });

    $("#breadcrumb-current").textContent = PAGE_TITLES[page];

    state.currentPage = page;

    closeMobileSidebar();

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });

    if (page === "my-complaints") {
        loadComplaints();
    }

    if (page === "admin-complaints") {
        loadAdminComplaints();
    }

}


/* ==========================================================
   12. STUDENT: FETCH OWN COMPLAINTS
========================================================== */

async function loadComplaints() {

    if (state.role !== "Student") return;

    const userId = state.user?.sub;

    try {

        const data = await apiRequest("GET");

        // Ignore results from a previous login session.
        if (state.role !== "Student" || state.user?.sub !== userId) {
            return;
        }

        state.complaints = Array.isArray(data.complaints)
            ? data.complaints
            : [];

        updateStudentStatistics();
        renderRecentComplaints();
        renderAllComplaints();

    } catch (error) {

        if (error.message === "Session expired.") return;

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


/* ==========================================================
   13. STUDENT DASHBOARD STATISTICS
========================================================== */

function updateStudentStatistics() {

    const complaints = state.complaints;

    const count = status =>
        complaints.filter(item => item.status === status).length;

    $("#total-count").textContent = complaints.length;
    $("#pending-count").textContent = count("Pending");
    $("#progress-count").textContent = count("In Progress");
    $("#completed-count").textContent = count("Completed");

}


/* ==========================================================
   14. STUDENT COMPLAINT COMPONENT
========================================================== */

function complaintCard(complaint) {

    const title = escapeHTML(complaint.title);
    const description = escapeHTML(complaint.description);
    const category = escapeHTML(complaint.category);
    const id = escapeHTML(complaint.complaint_id);
    const status = escapeHTML(complaint.status);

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
                        ${formatDate(complaint.created_at)}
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

function renderRecentComplaints() {

    const container = $("#recent-complaints");

    const recent = state.complaints.slice(0, 3);

    container.innerHTML = recent.length
        ? recent.map(complaintCard).join("")
        : emptyComplaintsHTML();

}

function renderAllComplaints() {

    const container = $("#all-complaints");

    container.innerHTML = state.complaints.length
        ? state.complaints.map(complaintCard).join("")
        : emptyComplaintsHTML();

}


/* ==========================================================
   15. STUDENT: SUBMIT COMPLAINT
========================================================== */

async function handleComplaintSubmission(event) {

    event.preventDefault();

    if (state.role !== "Student") {

        notify("Only students can submit complaints.", "error");
        return;

    }

    const title = $("#complaint-title").value.trim();
    const category = $("#complaint-category").value;
    const description = $("#complaint-description").value.trim();

    if (!title || !category || !description) {

        notify("Please complete all required fields.", "error");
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
            `Complaint submitted. ID: ${result.complaint_id}`,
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

function updateCharacterCounter() {

    const textarea = $("#complaint-description");

    $("#character-counter").textContent =
        `${textarea.value.length} / 2000`;

}


/* ==========================================================
   16. ADMIN: LOAD EVERY COMPLAINT
========================================================== */

async function loadAdminComplaints() {

    if (state.role !== "Admin") return;

    const adminId = state.user?.sub;

    const tbody = $("#admin-complaints-body");

    tbody.innerHTML = `

        <tr>
            <td colspan="6" class="admin-table-message">
                <i class="fa-solid fa-spinner fa-spin"></i>
                Loading student complaints...
            </td>
        </tr>

    `;

    try {

        // The updated Lambda returns all complaints for Admins.
        const data = await apiRequest("GET");

        if (state.role !== "Admin" || state.user?.sub !== adminId) {
            return;
        }

        state.adminComplaints = Array.isArray(data.complaints)
            ? data.complaints
            : [];

        updateAdminStatistics();

        renderAdminComplaints();

    } catch (error) {

        if (error.message === "Session expired.") return;

        tbody.innerHTML = `

            <tr>
                <td colspan="6" class="admin-table-message">
                    Unable to retrieve complaints.
                    Please check your connection and refresh.
                </td>
            </tr>

        `;

        notify(
            error.message,
            "error",
            "Admin Data Unavailable"
        );

    }

}


/* ==========================================================
   17. ADMIN STATISTICS
========================================================== */

function updateAdminStatistics() {

    const complaints = state.adminComplaints;

    const count = status =>
        complaints.filter(item => item.status === status).length;

    $("#admin-total-count").textContent = complaints.length;

    $("#admin-pending-count").textContent = count("Pending");

    $("#admin-progress-count").textContent = count("In Progress");

    $("#admin-completed-count").textContent = count("Completed");

}


/* ==========================================================
   18. ADMIN SEARCH AND FILTER
========================================================== */

function getFilteredAdminComplaints() {

    const search = $("#admin-search").value
        .trim()
        .toLowerCase();

    const selectedStatus = $("#admin-status-filter").value;

    return state.adminComplaints.filter(complaint => {

        const searchableText = [

            complaint.title,

            complaint.description,

            complaint.category,

            complaint.complaint_id,

            complaint.student_id

        ].join(" ").toLowerCase();

        const matchesSearch =
            !search || searchableText.includes(search);

        const matchesStatus =
            selectedStatus === "All" ||
            complaint.status === selectedStatus;

        return matchesSearch && matchesStatus;

    });

}


/* ==========================================================
   19. ADMIN COMPLAINT TABLE
========================================================== */

function renderAdminComplaints() {

    const tbody = $("#admin-complaints-body");

    const complaints = getFilteredAdminComplaints();

    $("#admin-results-count").textContent =
        `Showing ${complaints.length} of ${state.adminComplaints.length} complaints`;

    if (!complaints.length) {

        tbody.innerHTML = `

            <tr>
                <td colspan="6" class="admin-table-message">
                    <i class="fa-regular fa-folder-open"></i>
                    No matching complaints found.
                </td>
            </tr>

        `;

        return;

    }

    tbody.innerHTML = complaints.map(complaint => {

        const id = escapeHTML(complaint.complaint_id);

        const title = escapeHTML(complaint.title);

        const category = escapeHTML(complaint.category);

        const studentId = escapeHTML(complaint.student_id);

        const status = escapeHTML(complaint.status);

        const date = formatDate(complaint.created_at);

        return `

            <tr>

                <td>
                    <strong>${title}</strong>
                </td>

                <td>${category}</td>

                <td title="${studentId}">
                    ${studentId}
                </td>

                <td>${date}</td>

                <td>

                    <span class="status-badge ${statusClass(complaint.status)}">
                        ${status}
                    </span>

                </td>

                <td>

                    <button
                        type="button"
                        class="btn btn-outline btn-small admin-view-button"
                        data-complaint-id="${id}">

                        <i class="fa-regular fa-eye"></i>

                        View

                    </button>

                </td>

            </tr>

        `;

    }).join("");

}


/* ==========================================================
   20. OPEN ADMIN COMPLAINT MODAL
========================================================== */

function openComplaintModal(complaintId) {

    if (state.role !== "Admin") return;

    const complaint = state.adminComplaints.find(
        item => item.complaint_id === complaintId
    );

    if (!complaint) {

        notify("Complaint not found. Refresh the table.", "error");
        return;

    }

    state.selectedComplaint = complaint;

    // textContent prevents complaint text from executing as HTML.
    $("#modal-complaint-title").textContent =
        complaint.title || "Untitled complaint";

    $("#modal-complaint-description").textContent =
        complaint.description || "No description provided.";

    $("#modal-complaint-category").textContent =
        complaint.category || "Uncategorized";

    $("#modal-complaint-date").textContent =
        formatDate(complaint.created_at);

    $("#modal-student-id").textContent =
        complaint.student_id || "Unavailable";

    $("#modal-complaint-id").textContent =
        complaint.complaint_id;

    $("#modal-status-select").value =
        complaint.status || "Pending";

    show($("#admin-complaint-modal"));

    document.body.style.overflow = "hidden";

    $("#admin-modal-close").focus();

}


/* ==========================================================
   21. CLOSE ADMIN COMPLAINT MODAL
========================================================== */

function closeComplaintModal() {

    hide($("#admin-complaint-modal"));

    document.body.style.overflow = "";

    state.selectedComplaint = null;

}


/* ==========================================================
   22. ADMIN: SAVE STATUS FROM MODAL
========================================================== */

async function saveComplaintStatus() {

    if (state.role !== "Admin") {

        notify("Administrator access is required.", "error");
        return;

    }

    const complaint = state.selectedComplaint;

    if (!complaint) return;

    const newStatus = $("#modal-status-select").value;

    const allowedStatuses = [
        "Pending",
        "In Progress",
        "Approved",
        "Completed"
    ];

    if (!allowedStatuses.includes(newStatus)) {

        notify("Please select a valid status.", "error");
        return;

    }

    if (newStatus === complaint.status) {

        notify(
            "This complaint already has the selected status.",
            "info"
        );

        return;

    }

    const button = $("#admin-modal-save");

    setButtonLoading(button, true, "Saving...");

    try {

        const result = await apiRequest("PUT", {

            complaint_id: complaint.complaint_id,

            status: newStatus

        });

        if (state.role !== "Admin") return;

        // Update the displayed record using the real Lambda response.
        const updatedComplaint = result.complaint;

        const index = state.adminComplaints.findIndex(
            item => item.complaint_id === complaint.complaint_id
        );

        if (index !== -1 && updatedComplaint) {
            state.adminComplaints[index] = updatedComplaint;
        }

        closeComplaintModal();

        updateAdminStatistics();
        renderAdminComplaints();

        notify(
            `Complaint status changed to ${newStatus}.`,
            "success",
            "Status Updated"
        );

        // Refresh from DynamoDB to confirm persisted information.
        await loadAdminComplaints();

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


/* ==========================================================
   23. ORIGINAL ADMIN UPDATE FORM

   Kept for compatibility with our existing HTML.
========================================================== */

async function handleAdminUpdate(event) {

    event.preventDefault();

    if (state.role !== "Admin") return;

    const complaintId = $("#admin-complaint-id").value.trim();
    const status = $("#admin-status").value;

    const uuidPattern =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(complaintId)) {

        notify("Enter a valid complaint UUID.", "error");
        return;

    }

    if (!status) {

        notify("Select a complaint status.", "error");
        return;

    }

    const button = $("#admin-update-button");

    setButtonLoading(button, true, "Updating...");

    try {

        const result = await apiRequest("PUT", {
            complaint_id: complaintId,
            status
        });

        displayAdminResult(result.complaint);

        $("#admin-update-form").reset();

        notify(
            "Complaint status updated successfully.",
            "success"
        );

        await loadAdminComplaints();

    } catch (error) {

        if (error.message !== "Session expired.") {
            notify(error.message, "error", "Update Failed");
        }

    } finally {

        setButtonLoading(button, false);

    }

}

function displayAdminResult(complaint) {

    if (!complaint) return;

    show($("#admin-update-result"));

    const container = $("#admin-result-content");

    container.replaceChildren();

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
        container.appendChild(row);

    });

}


/* ==========================================================
   24. PASSWORD VISIBILITY
========================================================== */

function togglePasswordVisibility() {

    const input = $("#login-password");

    const button = $("#toggle-password");

    const icon = button.querySelector("i");

    const isHidden = input.type === "password";

    input.type = isHidden ? "text" : "password";

    icon.className = isHidden
        ? "fa-regular fa-eye-slash"
        : "fa-regular fa-eye";

    button.setAttribute(
        "aria-label",
        isHidden ? "Hide password" : "Show password"
    );

}


/* ==========================================================
   25. MOBILE NAVIGATION
========================================================== */

function openMobileSidebar() {

    $("#sidebar").classList.add("open");
    show($("#sidebar-overlay"));

}

function closeMobileSidebar() {

    $("#sidebar").classList.remove("open");
    hide($("#sidebar-overlay"));

}


/* ==========================================================
   26. LOGOUT
========================================================== */

function logout(showNotification = true) {

    closeComplaintModal();

    state.idToken = null;
    state.accessToken = null;
    state.refreshToken = null;
    state.expiresAt = null;

    state.user = null;
    state.role = null;

    state.complaints = [];
    state.adminComplaints = [];

    state.selectedComplaint = null;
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


/* ==========================================================
   27. EVENT LISTENERS
========================================================== */

function initializeEventListeners() {

    // Login

    $("#login-form").addEventListener(
        "submit",
        handleLogin
    );

    $("#toggle-password").addEventListener(
        "click",
        togglePasswordVisibility
    );


    // Student complaint form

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


    // Existing Admin update form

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


    // Student refresh

    $("#refresh-complaints").addEventListener(
        "click",
        loadComplaints
    );


    // Admin refresh

    $("#admin-refresh-button").addEventListener(
        "click",
        loadAdminComplaints
    );


    // Admin search

    $("#admin-search").addEventListener(
        "input",
        renderAdminComplaints
    );


    // Admin status filter

    $("#admin-status-filter").addEventListener(
        "change",
        renderAdminComplaints
    );


    // Admin complaint View buttons

    $("#admin-complaints-body").addEventListener(
        "click",
        event => {

            const button = event.target.closest(
                ".admin-view-button"
            );

            if (!button) return;

            openComplaintModal(
                button.dataset.complaintId
            );

        }
    );


    // Admin modal controls

    $("#admin-modal-close").addEventListener(
        "click",
        closeComplaintModal
    );

    $("#admin-modal-cancel").addEventListener(
        "click",
        closeComplaintModal
    );

    $("#admin-modal-save").addEventListener(
        "click",
        saveComplaintStatus
    );

    $("#admin-complaint-modal").addEventListener(
        "click",
        event => {

            if (event.target.id === "admin-complaint-modal") {
                closeComplaintModal();
            }

        }
    );


    // Close modal using Escape

    document.addEventListener("keydown", event => {

        if (
            event.key === "Escape" &&
            !$("#admin-complaint-modal").classList.contains("hidden")
        ) {

            closeComplaintModal();

        }

    });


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


/* ==========================================================
   28. START CAMPUSRESOLVE
========================================================== */

document.addEventListener("DOMContentLoaded", () => {

    initializeEventListeners();

    updateCharacterCounter();

    console.log(
        "CampusResolve Neon Noir initialized successfully."
    );

});