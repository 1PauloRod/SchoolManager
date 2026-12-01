// Ponto de entrada da página admin: liga os botões do menu às seções.

import { closeModals, container, searchInput } from "../utils.js";
import { requireAuth, logout } from "../api/auth.js";
import { fetchStudents, searchStudents } from "./students.js";
import { fetchTeachers, searchTeachers } from "./teachers.js";
import { fetchClasses, searchClasses } from "./classes.js";
import { fetchSubjects } from "./subjects.js";

// `search` (opcional): busca feita no backend. Sem ele, a busca só filtra
// os itens que já estão na tela (filterItems).
const sections = [
    { buttonId: "btnStudents", load: fetchStudents, search: searchStudents, searchPlaceholder: "Buscar aluno..." },
    { buttonId: "btnTeachers", load: fetchTeachers, search: searchTeachers, searchPlaceholder: "Buscar professor..." },
    { buttonId: "btnClasses",  load: fetchClasses,  search: searchClasses,  searchPlaceholder: "Buscar turma..." },
    { buttonId: "btnSubjects", load: fetchSubjects, searchPlaceholder: "Buscar disciplina..." }
];

function setActiveButton(activeButton) {
    sections.forEach(({ buttonId }) => {
        document.getElementById(buttonId).classList.toggle("active", buttonId === activeButton.id);
    });
}

// Filtra os itens exibidos (.list-item) pelo texto digitado na busca.
function filterItems() {
    const term = searchInput.value.trim().toLowerCase();

    container.querySelectorAll(".list-item").forEach((item) => {
        const matches = item.textContent.toLowerCase().includes(term);
        item.hidden = !matches;
    });
}

const SEARCH_DELAY = 300;   // ms de espera depois da última tecla

let activeSection = sections[0];
let searchTimer;

function renderHome() {
    sections.forEach((section) => {
        const btn = document.getElementById(section.buttonId);

        btn.addEventListener("click", async () => {
            closeModals();
            setActiveButton(btn);

            activeSection = section;
            clearTimeout(searchTimer);

            searchInput.value = "";
            searchInput.placeholder = section.searchPlaceholder;

            // Seções com busca no backend zeram o termo e voltam à página 1
            await (section.search ? section.search("") : section.load(1));
        });
    });

    searchInput.addEventListener("input", () => {
        if (!activeSection.search) {
            filterItems();
            return;
        }

        clearTimeout(searchTimer);
        searchTimer = setTimeout(
            () => activeSection.search(searchInput.value),
            SEARCH_DELAY
        );
    });

    document.getElementById("logout").addEventListener("click", logout);

    // Abre a primeira seção por padrão
    document.getElementById(sections[0].buttonId).click();
}

// Só renderiza se houver sessão de administrador
if (requireAuth("admin")) {
    renderHome();
}
