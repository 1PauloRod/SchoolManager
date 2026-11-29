import { login, homeFor } from "../api/auth.js";
import { getAccessToken, getUser } from "../api/session.js";

// Já está logado? Vai direto para o painel.
if (getAccessToken() && getUser()) {
    window.location.replace(homeFor(getUser()));
}

const form      = document.getElementById("loginForm");
const emailEl   = document.getElementById("email");
const passEl    = document.getElementById("password");
const submitBtn = document.getElementById("submit");
const errorBox  = document.getElementById("formError");

function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = !message;
}

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("");

    const email = emailEl.value.trim();
    const password = passEl.value;

    if (!email || !password) {
        showError("Informe e-mail e senha.");
        return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Entrando...";

    try {
        const user = await login(email, password);
        window.location.replace(homeFor(user));
    } catch (err) {
        console.error("Erro no login:", err);
        showError(err.message);
        submitBtn.disabled = false;
        submitBtn.textContent = "Entrar";
    }
});
