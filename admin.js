let jobs = [];
let allApplications = [];
let students = [];

const welcomeAdmin = document.getElementById("welcomeAdmin");
const statusMessage = document.getElementById("statusMessage");
const errorMessage = document.getElementById("errorMessage");
const postJobForm = document.getElementById("postJobForm");
const jobsTableBody = document.getElementById("jobsTableBody");
const applicationsTableBody = document.getElementById("applicationsTableBody");
const studentsTableBody = document.getElementById("studentsTableBody");
const statusFilter = document.getElementById("statusFilter");

document.getElementById("logoutBtn").addEventListener("click", logout);

function showMessage(msg) {
  errorMessage.textContent = "";
  statusMessage.textContent = msg;
}

function showError(msg) {
  statusMessage.textContent = "";
  errorMessage.textContent = msg;
}

function updateStats() {
  document.getElementById("statStudents").textContent = String(students.length);
  document.getElementById("statJobs").textContent = String(jobs.length);
  document.getElementById("statApps").textContent = String(allApplications.length);
  document.getElementById("statSelected").textContent = String(
    allApplications.filter((a) => a.status === "Selected").length
  );
}

function renderJobs() {
  if (jobs.length === 0) {
    jobsTableBody.innerHTML = `<tr><td colspan="6">No jobs posted yet.</td></tr>`;
    return;
  }

  jobsTableBody.innerHTML = jobs
    .map(
      (job) => `
      <tr>
        <td>${escapeHtml(job.company)}</td>
        <td>${escapeHtml(job.role)}</td>
        <td>${escapeHtml(job.package)}</td>
        <td>${escapeHtml(job.minCGPA)}</td>
        <td>${escapeHtml((job.branches || []).join(", "))}</td>
        <td>
          <button type="button" class="delete-job-btn" data-job-id="${escapeHtml(job._id)}">
            Delete
          </button>
        </td>
      </tr>
    `
    )
    .join("");

  document.querySelectorAll(".delete-job-btn").forEach((btn) => {
    btn.addEventListener("click", () => handleDeleteJob(btn.dataset.jobId));
  });
}

function renderApplications(appsToShow) {
  if (appsToShow.length === 0) {
    applicationsTableBody.innerHTML = `<tr><td colspan="5">No matching applications.</td></tr>`;
    return;
  }

  const statuses = ["Applied", "Shortlisted", "Selected", "Rejected"];

  applicationsTableBody.innerHTML = appsToShow
    .map((app) => {
      const studentName = app.student ? app.student.name : "Deleted Student";
      const studentMeta = app.student
        ? `${app.student.branch || "—"} / ${app.student.cgpa ?? "—"}`
        : "—";
      const jobText = app.job
        ? `${app.job.role} (${app.job.company})`
        : "Deleted Job";

      const resumeHref = app.student?.resumeLink
        ? safeUrl(app.student.resumeLink)
        : "#";
      const resumeCell =
        resumeHref !== "#"
          ? `<a href="${escapeHtml(resumeHref)}" target="_blank" rel="noopener noreferrer">View</a>`
          : "—";

      const optionsHtml = statuses
        .map(
          (st) =>
            `<option value="${st}" ${app.status === st ? "selected" : ""}>${st}</option>`
        )
        .join("");

      return `
        <tr>
          <td>${escapeHtml(studentName)}</td>
          <td>${escapeHtml(studentMeta)}</td>
          <td>${resumeCell}</td>
          <td>${escapeHtml(jobText)}</td>
          <td>
            <select class="status-select" data-app-id="${escapeHtml(app._id)}">
              ${optionsHtml}
            </select>
          </td>
        </tr>
      `;
    })
    .join("");

  document.querySelectorAll(".status-select").forEach((select) => {
    select.addEventListener("change", () =>
      handleStatusChange(select.dataset.appId, select.value)
    );
  });
}

function renderStudents() {
  if (students.length === 0) {
    studentsTableBody.innerHTML = `<tr><td colspan="6">No registered students yet.</td></tr>`;
    return;
  }

  studentsTableBody.innerHTML = students
    .map(
      (s) => `
      <tr>
        <td>${escapeHtml(s.name)}</td>
        <td>${escapeHtml(s.email)}</td>
        <td>${escapeHtml(s.rollNo || "—")}</td>
        <td>${escapeHtml(s.branch || "—")}</td>
        <td>${escapeHtml(s.cgpa ?? 0)}</td>
        <td>
          <button type="button" class="delete-student-btn" data-user-id="${escapeHtml(s._id)}">
            Delete
          </button>
        </td>
      </tr>
    `
    )
    .join("");

  document.querySelectorAll(".delete-student-btn").forEach((btn) => {
    btn.addEventListener("click", () => handleDeleteStudent(btn.dataset.userId));
  });
}

async function fetchFilteredApplications() {
  const chosen = statusFilter.value;
  const query =
    chosen === "All" ? "" : `?status=${encodeURIComponent(chosen)}`;
  const filtered = await apiFetch(`/applications${query}`);
  renderApplications(filtered);
}

statusFilter.addEventListener("change", async () => {
  try {
    await fetchFilteredApplications();
  } catch (err) {
    showError(err.message);
  }
});

postJobForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const btn = document.getElementById("postJobBtn");
  btn.disabled = true;
  btn.textContent = "Posting...";

  try {
    const branches = document
      .getElementById("jobBranches")
      .value.split(",")
      .map((b) => b.trim().toUpperCase())
      .filter(Boolean);

    await apiFetch("/jobs", {
      method: "POST",
      body: JSON.stringify({
        company: document.getElementById("jobCompany").value.trim(),
        role: document.getElementById("jobRole").value.trim(),
        package: document.getElementById("jobPackage").value.trim(),
        minCGPA: Number(document.getElementById("jobMinCgpa").value),
        branches,
      }),
    });

    postJobForm.reset();
    jobs = await apiFetch("/jobs");
    renderJobs();
    updateStats();
    showMessage("Job posted to MongoDB Atlas!");
  } catch (err) {
    showError(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Post Job";
  }
});

async function handleDeleteJob(jobId) {
  if (!window.confirm("Delete this job posting? Existing applications remain safe.")) {
    return;
  }

  try {
    await apiFetch(`/jobs/${encodeURIComponent(jobId)}`, { method: "DELETE" });
    jobs = await apiFetch("/jobs");
    allApplications = await apiFetch("/applications");
    renderJobs();
    await fetchFilteredApplications();
    updateStats();
    showMessage("Job deleted.");
  } catch (err) {
    showError(err.message);
  }
}

async function handleStatusChange(appId, newStatus) {
  try {
    await apiFetch(`/applications/${encodeURIComponent(appId)}`, {
      method: "PATCH",
      body: JSON.stringify({ status: newStatus }),
    });

    allApplications = await apiFetch("/applications");
    await fetchFilteredApplications();
    updateStats();
    showMessage(`Application status updated to ${newStatus}.`);
  } catch (err) {
    showError(err.message);
    await fetchFilteredApplications(); // Revert dropdown on failure
  }
}

async function handleDeleteStudent(userId) {
  if (!window.confirm("Permanently delete this student account?")) {
    return;
  }

  try {
    await apiFetch(`/users/${encodeURIComponent(userId)}`, { method: "DELETE" });
    students = await apiFetch("/users?role=student");
    allApplications = await apiFetch("/applications");
    renderStudents();
    await fetchFilteredApplications();
    updateStats();
    showMessage("Student deleted.");
  } catch (err) {
    showError(err.message);
  }
}

async function initAdminDashboard() {
  if (!getToken()) {
    window.location.href = "index.html";
    return;
  }

  try {
    const meData = await apiFetch("/auth/me");
    if (meData.user.role !== "admin") {
      clearToken();
      window.location.href = "index.html";
      return;
    }

    welcomeAdmin.textContent = `Logged in as ${meData.user.name} (Admin)`;

    const [jobsData, appsData, studentsData] = await Promise.all([
      apiFetch("/jobs"),
      apiFetch("/applications"),
      apiFetch("/users?role=student"),
    ]);

    jobs = jobsData;
    allApplications = appsData;
    students = studentsData;

    renderJobs();
    renderApplications(allApplications);
    renderStudents();
    updateStats();
  } catch (err) {
    showError(err.message);
  }
}

initAdminDashboard();