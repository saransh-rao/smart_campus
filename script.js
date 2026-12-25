const rawBase =
  typeof API_BASE !== "undefined" ? API_BASE : "http://localhost:5001/api";
const cleanBase = rawBase.replace(/\/+$/, "");
const BASE_URL = cleanBase.endsWith("/api") ? cleanBase : `${cleanBase}/api`;

function saveAuthToken(token) {
  if (typeof setToken === "function") {
    setToken(token);
  } else {
    localStorage.setItem("token", token);
  }
}

const loginTab = document.getElementById("loginTab");
const signupTab = document.getElementById("signupTab");
const formTitle = document.getElementById("formTitle");
const authForm = document.getElementById("authForm");
const nameGroup = document.getElementById("nameGroup");
const fullNameInput = document.getElementById("fullName");
const userIdInput = document.getElementById("userId");
const passwordInput = document.getElementById("password");
const roleSelect = document.getElementById("role");
const submitBtn = document.getElementById("submitBtn");
const message = document.getElementById("message");

let isSignup = false;

function showMessage(text, type = "") {
  message.textContent = text;
  message.className = type ? `message ${type}` : "message";
}

function switchMode(signupMode, keepMessage = false) {
  isSignup = signupMode;
  loginTab.classList.toggle("active", !isSignup);
  signupTab.classList.toggle("active", isSignup);
  formTitle.textContent = isSignup ? "Signup" : "Login";
  submitBtn.textContent = isSignup ? "Sign Up" : "Login";
  nameGroup.style.display = isSignup ? "block" : "none";

  if (!keepMessage) {
    showMessage("");
  }
}

loginTab.addEventListener("click", () => switchMode(false));
signupTab.addEventListener("click", () => switchMode(true));

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const fullName = fullNameInput.value.trim();
  const email = userIdInput.value.trim().toLowerCase();
  const password = passwordInput.value;
  const selectedRole = roleSelect.value;

  if (isSignup && !fullName) {
    showMessage("Please enter your full name.", "error");
    return;
  }

  if (!email || !email.includes("@")) {
    showMessage("Please enter a valid email address (e.g., name@campus.edu).", "error");
    return;
  }

  if (!password || password.length < 6) {
    showMessage("Password must be at least 6 characters long.", "error");
    return;
  }

  if (!selectedRole) {
    showMessage("Please select a role (Student or Admin).", "error");
    return;
  }

  if (isSignup && selectedRole === "admin") {
    showMessage(
      "Admin registration is restricted. Please sign up as a Student or contact the placement cell.",
      "error"
    );
    return;
  }

  const endpoint = isSignup
    ? `${BASE_URL}/auth/signup`
    : `${BASE_URL}/auth/login`;
  const payload = isSignup
    ? { name: fullName, email, password }
    : { email, password };

  submitBtn.disabled = true;
  showMessage(isSignup ? "Creating account..." : "Logging in...", "");

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      showMessage(
        data.error || data.message || `Request failed (${res.status}). Please try again.`,
        "error"
      );
      return;
    }

    if (isSignup) {
      if (data.token) {
        saveAuthToken(data.token);
        showMessage("Account created successfully! Redirecting...", "success");
        setTimeout(() => {
          window.location.href = "student.html";
        }, 500);
      } else {
        passwordInput.value = "";
        switchMode(false, true);
        showMessage("Account created successfully! Please log in to continue.", "success");
      }
      return;
    }

    if (data.user && data.user.role !== selectedRole) {
      showMessage(
        `This account is registered as "${data.user.role}". Please select the matching role.`,
        "error"
      );
      return;
    }

    if (!data.token) {
      showMessage("Authentication error: No token received from server.", "error");
      return;
    }

    saveAuthToken(data.token);
    showMessage("Login successful! Redirecting...", "success");

    setTimeout(() => {
      window.location.href =
        data.user.role === "admin" ? "admin.html" : "student.html";
    }, 500);
  } catch (err) {
    showMessage(
      "Unable to connect to the server. Please make sure the backend is running.",
      "error"
    );
  } finally {
    submitBtn.disabled = false;
  }
});