// Lista paginada com busca no backend, reutilizada por Alunos, Professores e Turmas.
//
//   const list = createPagedList({ getPage, render, label });
//   list.load(page)   -> carrega uma página (sem número, recarrega a atual)
//   list.search(term) -> busca no backend, a partir da página 1
//
// `getPage(page, { search })` deve devolver { count, next, previous, results }.
// `render(data, { page, pageSize, search })` desenha a tela.

import { paginationBar } from "./utils.js";

export function createPagedList({ getPage, render, label }) {
    let currentPage = 1;
    let currentSearch = "";
    let pageSize = 0;        // descoberto numa página cheia (a que tem `next`)
    let lastRequest = 0;     // descarta respostas antigas (digitação rápida)

    // `page` pode vir como clique de botão (ex.: onCancel), então só aceito número.
    async function load(page) {
        const target = Number.isInteger(page) ? page : currentPage;
        const request = ++lastRequest;

        try {
            const data = await getPage(target, { search: currentSearch });

            if (request !== lastRequest) return;   // chegou uma busca mais nova

            currentPage = target;
            if (data.next) pageSize = Math.max(pageSize, data.results.length);

            render(data, { page: currentPage, pageSize, search: currentSearch });
        } catch (err) {
            if (request !== lastRequest) return;

            // Apagou o último item da última página: volta uma página
            if (target > 1 && err.status === 404) {
                return load(target - 1);
            }

            console.error(`Erro ao buscar ${label}: `, err);
        }
    }

    function search(term = "") {
        currentSearch = term.trim();
        return load(1);
    }

    return { load, search };
}

// Barra "Anterior / Página X de Y / Próxima" (ou null se só há uma página).
export function pagerFor(data, state, onPage) {
    return paginationBar({
        page: state.page,
        pageSize: state.pageSize,
        count: data.count,
        hasPrevious: Boolean(data.previous),
        hasNext: Boolean(data.next),
        onPage
    });
}

// Mensagem de lista vazia, diferente quando há uma busca ativa.
export function emptyMessage(state, searchText, emptyText) {
    return state.search ? `${searchText} "${state.search}".` : emptyText;
}
