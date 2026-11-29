// Autenticação. Se os endpoints do seu backend forem diferentes,
// ajuste só as constantes abaixo (e o formato do token em login()).

import { BASE_URL, getAuthHeaders } from "./config.js";
import {
    getAccessToken,
    getUser,
    saveSession,
    saveUser,
    clearSession
} from "./session.js";

const ENDPOINTS = {
    login:    "/accounts/login/",      // POST { email, password }  -> { access | token, user? }
    register: "/accounts/register/",   // POST { name, email, cpf, password }
    me:       "/accounts/me/",         // GET  -> { id, name, email, role }
    myStudent: "/students/me/"     // GET  -> aluno logado (com turma)
};

const PUBLIC_HEADERS = { "Content-type": "application/json" };

// ------------------------------------------------------------
// Erros da API (DRF: { detail } ou { campo: ["msg"] })
// ------------------------------------------------------------

function extractError(data, fallback) {
    if (!data || typeof data !== "object") return fallback;
    if (typeof data.detail === "string") return data.detail;

    const messages = Object.values(data).flat().filter(m => typeof m === "string");
    return messages.length ? messages.join(" ") : fallback;
}

// ------------------------------------------------------------
// Perfil / redirecionamento
// ------------------------------------------------------------

export function getRole(user) {
    if (!user) return "student";

    if (
        user.role === "admin" ||
        user.is_staff ||
        user.is_superuser
    ) {
        return "admin";
    }

    return "student";
}

export function homeFor(user) {
    return getRole(user) === "admin" ? "admin.html" : "student.html";
}

// Chame no topo de cada página protegida.
// Retorna o usuário, ou null depois de redirecionar.
export function requireAuth(role) {
    if (!getAccessToken()) {
        window.location.replace("login.html");
        return null;
    }

    const user = getUser();

    if (role && user && getRole(user) !== role) {
        window.location.replace(homeFor(user));
        return null;
    }

    return user ?? {};
}

export function logout() {
    clearSession();
    window.location.replace("login.html");
}

// ------------------------------------------------------------
// Chamadas
// ------------------------------------------------------------

export async function login(email, password) {
    const response = await fetch(`${BASE_URL}${ENDPOINTS.login}`, {
        method: "POST",
        headers: PUBLIC_HEADERS,
        body: JSON.stringify({ email, password })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(extractError(data, "E-mail ou senha inválidos."));
    }

    const token = data.access ?? data.token ?? data.access_token;

    if (!token) {
        throw new Error("A resposta do login não trouxe o token.");
    }

    saveSession(token, data.user ?? null);

    const user = data.user ?? await getMe();
    return user;
}

export async function register(payload) {
    const response = await fetch(`${BASE_URL}${ENDPOINTS.register}`, {
        method: "POST",
        headers: PUBLIC_HEADERS,
        body: JSON.stringify(payload)
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(extractError(data, "Não foi possível criar a conta."));
    }

    return data;
}

export async function getMe() {
    const response = await fetch(`${BASE_URL}${ENDPOINTS.me}`, {
        method: "GET",
        headers: getAuthHeaders()
    });

    if (!response.ok) throw new Error("Não foi possível carregar o usuário.");

    const user = await response.json();
    saveUser(user);
    return user;
}

export async function getMyStudent() {
    const response = await fetch(`${BASE_URL}${ENDPOINTS.myStudent}`, {
        method: "GET",
        headers: getAuthHeaders()
    });

    if (response.status === 401) {
        logout();
        throw new Error("Sessão expirada.");
    }

    if (!response.ok) throw new Error("Não foi possível carregar seus dados.");

    return response.json();
}
