const isLocalHost =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";

// Automatically uses localhost on Mac Live Server and your Render URL once deployed
const API_BASE = isLocalHost
  ? "http://localhost:5001/api"
  : "https://<your-render-service>.onrender.com/api";

// localStorage stores ONLY the JWT token — never student profiles, jobs, or applications
function getToken() {
  return localStorage.getItem("token");
}

function setToken(token) {
  localStorage.setItem("token", token);
}

function clearToken() {
  localStorage.removeItem("token");
}

function logout() {
  clearToken();
  window.location.href = "index.html";
}

// Helper to escape user-entered text before inserting it into template-literal HTML (prevents XSS)
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Allow only http/https links so a malicious "javascript:" URL can never run
function safeUrl(value) {
  const url = String(value ?? "").trim();
  if (url.startsWith("https://") || url.startsWith("http://")) {
    return url;
  }
  return "#";
}

// Reusable wrapper around fetch() that attaches Content-Type and "Authorization: Bearer <token>"
async function apiFetch(path, options = {}) {
  const { redirectOn401 = true, headers = {}, ...rest } = options;
  const token = getToken();

  const requestHeaders = {
    "Content-Type": "application/json",
    ...headers,
  };

  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...rest,
      headers: requestHeaders,
    });
  } catch (err) {
    throw new Error(
      isLocalHost
        ? "Cannot reach backend server. Make sure 'npm run dev' is running on http://localhost:5001."
        : "Cannot reach backend server. If the server was sleeping, please wait 30-60 seconds and try again."
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch (err) {
    data = null;
  }

  if (response.status === 401 && redirectOn401) {
    clearToken();
    window.location.href = "index.html";
    throw new Error(data?.error || "Session expired. Please log in again.");
  }

  if (!response.ok) {
    throw new Error(data?.error || `Request failed (HTTP ${response.status})`);
  }

  return data;
}