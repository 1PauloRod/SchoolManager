// Guarda token e usuário logado no navegador (localStorage).

const TOKEN_KEY = "escola.token";
const USER_KEY  = "escola.user";

export function getAccessToken() {
    try {
        return localStorage.getItem(TOKEN_KEY);
    } catch {
        return null;
    }
}

export function getUser() {
    try {
        return JSON.parse(localStorage.getItem(USER_KEY));
    } catch {
        return null;
    }
}

export function saveSession(token, user) {
    try {
        localStorage.setItem(TOKEN_KEY, token);
        if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch (err) {
        console.error("Não foi possível salvar a sessão:", err);
    }
}

export function saveUser(user) {
    try {
        localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch (err) {
        console.error("Não foi possível salvar o usuário:", err);
    }
}

export function clearSession() {
    try {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
    } catch {
        /* ignore */
    }
}
