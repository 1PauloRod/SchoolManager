import { register } from "../api/auth.js";
import { formatCpf } from "../utils.js";

const form      = document.getElementById("registerForm");
const nameEl    = document.getElementById("name");
const emailEl   = document.getElementById("email");
const cpfEl     = document.getElementById("cpf");
const passEl    = document.getElementById("password");
const confirmEl = document.getElementById("confirm");
const submitBtn = document.getElementById("submit");
const errorBox  = document.getElementById("formError");
const okBox     = document.getElementById("formSuccess");

cpfEl.addEventListener("input", () => {
    cpfEl.value = formatCpf(cpfEl.value);
});

function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = !message;
}

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("");
    okBox.hidden = true;

    const name = nameEl.value.trim();
    const email = emailEl.value.trim();
    const cpf = cpfEl.value;
    const password = passEl.value;

    if (!name || !email || !cpf || !password) {
        showError("Preencha todos os campos.");
        return;
    }

    if (cpf.replace(/\D/g, "").length !== 11) {
        showError("CPF inválido.");
        return;
    }

    if (password.length < 8) {
        showError("A senha deve ter pelo menos 8 caracteres.");
        return;
    }

    if (password !== confirmEl.value) {
        showError("As senhas não conferem.");
        return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Criando conta...";

    try {
        await register({ name, email, cpf, password });

        okBox.textContent = "Conta criada! Redirecionando para o login...";
        okBox.hidden = false;

        setTimeout(() => window.location.replace("login.html"), 1200);
    } catch (err) {
        console.error("Erro no cadastro:", err);
        showError(err.message);
        submitBtn.disabled = false;
        submitBtn.textContent = "Criar conta";
    }
});
