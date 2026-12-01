// Helpers para endpoints paginados do DRF.
// Formato esperado: { count, next, previous, results: [...] }
// Se o endpoint ainda devolver um array simples, ele é tratado como página única.

import { getAuthHeaders } from "./config.js";

export function normalizePage(data) {
    if (Array.isArray(data)) {
        return { count: data.length, next: null, previous: null, results: data };
    }

    return { results: [], count: 0, next: null, previous: null, ...data };
}

// Busca uma página. Em caso de erro, o Error leva o status HTTP em `error.status`
// (o DRF responde 404 para páginas que não existem).
export async function fetchPage(url, errorMessage = "Erro ao buscar dados.") {
    const response = await fetch(url, {
        method: "GET",
        headers: getAuthHeaders()
    });

    if (!response.ok) {
        const error = new Error(errorMessage);
        error.status = response.status;
        throw error;
    }

    return normalizePage(await response.json());
}

// Segue o campo `next` até acabar e junta todos os resultados.
export async function fetchAllPages(url, errorMessage) {
    const all = [];
    let next = url;

    while (next) {
        const page = await fetchPage(next, errorMessage);
        all.push(...page.results);
        next = page.next;
    }

    return all;
}
