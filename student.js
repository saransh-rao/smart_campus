let currentUser = null;
let jobs = [];
let myApplications = [];

const welcomeUser = document.getElementById("welcomeUser");
const statusMessage = document.getElementById("statusMessage");
const errorMessage = document.getElementById("errorMessage");
const profileForm = document.getElementById("profileForm");
const jobsList = document.getElementById("jobsList");
const applicationsTableBody = document.getElementById("applicationsTableBody");

document.getElementById("logoutBtn").addEventListener("click", logout);

function showMessage(msg) {
  errorMessage.textContent = "";
  statusMessage.textContent = msg;
}

function showError(msg) {
  statusMessage.textContent = "";
  errorMessage.textContent = msg;
}

function fillProfileForm(user) {
  welcomeUser.textContent = `Logged in as ${user.name}`;
  document.getElementById("profileName").value = user.name || "";
  document.getElementById("profileEmail").value = user.email || "";
  document.getElementById("profileRollNo").value = user.rollNo || "";
  document.getElementById("profileBranch").value = user.branch || "";
  document.getElementById("profileCgpa").value = user.cgpa ?? 0;
  document.getElementById("profileSkills").value = (user.skills || []).join(", ");
  document.getElementById("profileResume").value = user.resumeLink || "";
}

function isStudentEligible(job) {
  const branch = String(currentUser?.branch || "").trim().toUpperCase();
  const cgpa = Number(currentUser?.cgpa ?? 0);
  const allowedBranches = (job.branches || []).map((b) =>
    String(b).trim().toUpperCase()
  );

  const branchOk = branch !== "" && allowedBranches.includes(branch);
  const cgpaOk = cgpa >= Number(job.minCGPA);
  return branchOk && cgpaOk;
}

function hasAppliedToJob(jobId) {
  return myApplications.some((app) => app.job && app.job._id === jobId);
}

function renderJobs() {
  if (jobs.length === 0) {
    jobsList.textContent = "No job openings posted yet.";
    return;
  }

  jobsList.innerHTML = jobs
    .map((job) => {
      const eligible = isStudentEligible(job);
      const applied = hasAppliedToJob(job._id);

      let badgeText = eligible ? "Eligible" : "Not Eligible";
      let btnLabel = "Apply";
      let disabledAttr = "";

      if (applied) {
        badgeText = "Applied";
        btnLabel = "Already Applied";
        disabledAttr = "disabled";
      } else if (!eligible) {
        btnLabel = "Not Eligible";
        disabledAttr = "disabled";
      }

      return `
        <article class="job-card">
          <h3>${escapeHtml(job.role)} — ${escapeHtml(job.company)}</h3>
          <p><strong>Package:</strong> ${escapeHtml(job.package)}</p>
          <p><strong>Min CGPA:</strong> ${escapeHtml(job.minCGPA)}</p>
          <p><strong>Branches:</strong> ${escapeHtml((job.branches || []).join(", "))}</p>
          <p><strong>Status:</strong> ${escapeHtml(badgeText)}</p>
          <button type="button" class="apply-btn" data-job-id="${escapeHtml(job._id)}" ${disabledAttr}>
            ${escapeHtml(btnLabel)}
          </button>
        </article>
      `;
    })
    .join("");

  // Attach click handlers safely via event listeners instead of inline onclick strings
  document.querySelectorAll(".apply-btn").forEach((button) => {
    button.addEventListener("click", () => handleApply(button));
  });
}

function renderApplications() {
  if (myApplications.length === 0) {
    applicationsTableBody.innerHTML = `<tr><td colspan="5">You have not applied to any jobs yet.</td></tr>`;
    return;
  }

  applicationsTableBody.innerHTML = myApplications
    .map((app) => {
      // app.job can be null if an Admin deleted the job after the student applied
      const company = app.job ? app.job.company : "Job Removed";
      const role = app.job ? app.job.role : "—";
      const pkg = app.job ? app.job.package : "—";
      const dateStr = app.createdAt
        ? new Date(app.createdAt).toLocaleDateString()
        : "—";

      return `
        <tr>
          <td>${escapeHtml(company)}</td>
          <td>${escapeHtml(role)}</td>
          <td>${escapeHtml(pkg)}</td>
          <td>${escapeHtml(dateStr)}</td>
          <td>${escapeHtml(app.status)}</td>
        </tr>
      `;
    })
    .join("");
}

async function handleApply(button) {
  const jobId = button.dataset.jobId;
  button.disabled = true;
  button.textContent = "Applying...";

  try {
    // Send ONLY { jobId } — backend reads studentId safely from req.user._id
    await apiFetch("/applications", {
      method: "POST",
      body: JSON.stringify({ jobId }),
    });

    myApplications = await apiFetch("/applications/mine");
    renderJobs();
    renderApplications();
    showMessage("Application submitted successfully!");
  } catch (err) {
    showError(err.message);
    renderJobs();
  }
}

profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const btn = document.getElementById("saveProfileBtn");
  btn.disabled = true;
  btn.textContent = "Saving...";

  try {
    const rawSkills = document.getElementById("profileSkills").value;
    const skills = rawSkills
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const data = await apiFetch("/auth/me", {
      method: "PATCH",
      body: JSON.stringify({
        name: document.getElementById("profileName").value.trim(),
        rollNo: document.getElementById("profileRollNo").value.trim(),
        branch: document.getElementById("profileBranch").value.trim().toUpperCase(),
        cgpa: Number(document.getElementById("profileCgpa").value),
        skills,
        resumeLink: document.getElementById("profileResume").value.trim(),
      }),
    });

    currentUser = data.user;
    fillProfileForm(currentUser);
    renderJobs(); // Recalculate eligibility badges immediately
    showMessage("Profile saved to MongoDB Atlas!");
  } catch (err) {
    showError(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Save Profile";
  }
});

async function initStudentDashboard() {
  if (!getToken()) {
    window.location.href = "index.html";
    return;
  }

  try {
    const meData = await apiFetch("/auth/me");
    currentUser = meData.user;

    if (currentUser.role === "admin") {
      window.location.href = "admin.html";
      return;
    }

    fillProfileForm(currentUser);

    // Fetch jobs and student's own applications in parallel for faster loading
    const [jobsData, appsData] = await Promise.all([
      apiFetch("/jobs"),
      apiFetch("/applications/mine"),
    ]);

    jobs = jobsData;
    myApplications = appsData;
    renderJobs();
    renderApplications();
  } catch (err) {
    showError(err.message);
    jobsList.textContent = "Could not load jobs.";
    applicationsTableBody.innerHTML = `<tr><td colspan="5">Could not load applications.</td></tr>`;
  }
}

initStudentDashboard();