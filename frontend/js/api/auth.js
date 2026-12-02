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
import { getTeachers } from "./teacher.js";

// ATENÇÃO: confira estas rotas com o seu backend (accounts/urls.py e students/urls.py).
// Se o login der "Rota ... não encontrada", é aqui que se corrige.
const ENDPOINTS = {
    login:     "/accounts/login/",     // POST { email, password }  -> { access | token, user? }
    register:  "/accounts/register/",  // POST { name, email, cpf, password }
    me:        "/accounts/me/",        // GET  -> { id, name, email, role }
    myStudent: "/students/me/"         // GET  -> aluno logado (com class_name)
};

const PUBLIC_HEADERS = { "Content-type": "application/json" };

// ------------------------------------------------------------
// Erros da API (DRF: { detail } ou { campo: ["msg"] })
// ------------------------------------------------------------

function flattenMessages(value) {
    if (typeof value === "string") return [value];
    if (Array.isArray(value)) return value.flatMap(flattenMessages);
    if (value && typeof value === "object") return Object.values(value).flatMap(flattenMessages);
    return [];
}

function extractError(data, fallback) {
    if (!data || typeof data !== "object") return fallback;

    // Formato do custom_exception_handler: { error: { message, details } }
    if (data.error) {
        const details = flattenMessages(data.error.details);
        if (details.length) return details.join(" ");
        if (typeof data.error.message === "string") return data.error.message;
    }

    if (typeof data.detail === "string") return data.detail;

    const messages = flattenMessages(data);
    return messages.length ? messages.join(" ") : fallback;
}

// ------------------------------------------------------------
// Perfil / redirecionamento
// ------------------------------------------------------------

const ROLES = ["admin", "teacher", "student"];

const HOME_BY_ROLE = {
    admin:   "admin.html",
    teacher: "teacher.html",
    student: "student.html"
};

// Sempre devolve um dos três perfis; qualquer valor desconhecido vira "student".
export function getRole(user) {
    if (!user) return "student";
    if (ROLES.includes(user.role)) return user.role;
    return user.is_staff || user.is_superuser ? "admin" : "student";
}

export function homeFor(user) {
    return HOME_BY_ROLE[getRole(user)];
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
// Requisições
// ------------------------------------------------------------

// Faz a chamada e devolve { response, data }. Se o servidor nem responder,
// explica isso em vez de deixar o "Failed to fetch" do navegador.
async function send(path, { method = "GET", body, auth = false } = {}) {
    const url = `${BASE_URL}${path}`;

    let response;

    try {
        response = await fetch(url, {
            method,
            headers: auth ? getAuthHeaders() : PUBLIC_HEADERS,
            ...(body && { body: JSON.stringify(body) })
        });
    } catch (err) {
        console.error(`Sem resposta de ${method} ${url}:`, err);
        throw new Error(`Não foi possível conectar ao servidor (${BASE_URL}). O backend está rodando?`);
    }

    const data = await response.json().catch(() => ({}));

    return { response, data };
}

// Erro com mensagem clara; 404/405 quase sempre é rota errada em ENDPOINTS.
function requestError(method, path, response, data, fallback) {
    let message = extractError(data, fallback);

    if (response.status === 404 || response.status === 405) {
        message = `Rota ${method} ${path} não encontrada no backend (HTTP ${response.status}). ` +
                  "Confira ENDPOINTS em js/api/auth.js.";
    }

    console.error(`${method} ${BASE_URL}${path} -> HTTP ${response.status}`, data);

    const error = new Error(message);
    error.status = response.status;
    return error;
}

// ------------------------------------------------------------
// Chamadas
// ------------------------------------------------------------

export async function login(email, password) {
    const { response, data } = await send(ENDPOINTS.login, {
        method: "POST",
        body: { email, password }
    });

    if (!response.ok) {
        throw requestError("POST", ENDPOINTS.login, response, data, "E-mail ou senha inválidos.");
    }

    const token = data.access ?? data.token ?? data.access_token;

    if (!token) {
        throw new Error("A resposta do login não trouxe o token (esperado: access, token ou access_token).");
    }

    saveSession(token, data.user ?? null);

    return data.user ?? await getMe();
}

export async function register(payload) {
    const { response, data } = await send(ENDPOINTS.register, {
        method: "POST",
        body: payload
    });

    if (!response.ok) {
        throw requestError("POST", ENDPOINTS.register, response, data, "Não foi possível criar a conta.");
    }

    return data;
}

export async function getMe() {
    const { response, data } = await send(ENDPOINTS.me, { auth: true });

    if (!response.ok) {
        throw requestError("GET", ENDPOINTS.me, response, data, "Não foi possível carregar o usuário.");
    }

    saveUser(data);
    return data;
}

// Token vencido ou inválido: volta para o login.
async function withSession(action) {
    try {
        return await action();
    } catch (err) {
        if (err.status === 401) logout();
        throw err;
    }
}

// Aluno logado, direto do backend (GET /students/me/).
export function getMyStudent() {
    return withSession(async () => {
        const { response, data } = await send(ENDPOINTS.myStudent, { auth: true });

        if (!response.ok) {
            throw requestError("GET", ENDPOINTS.myStudent, response, data, "Não foi possível carregar seus dados.");
        }

        return data;
    });
}

// Acha o registro do usuário logado numa lista com busca (?search=).
// O e-mail é único, então comparamos exatamente para ignorar parecidos.
async function findByEmail(getPage, email) {
    const page = await getPage(1, { search: email });
    const wanted = email.trim().toLowerCase();

    return page.results.find(item => (item.email ?? "").trim().toLowerCase() === wanted) ?? null;
}

// Professor logado: usa getMe() e procura o professor pelo e-mail.
export function getMyTeacher() {
    return withSession(async () => {
        const me = await getMe();
        const teacher = await findByEmail(getTeachers, me.email);

        if (!teacher) throw new Error("Cadastro de professor não encontrado para este usuário.");

        return teacher;
    });
}
