import { BASE_URL } from "../api/config.js";
import { getAuthHeaders } from "../api/config.js";
import { fetchPage, fetchAllPages } from "./pagination.js";


// Uma página de professores: { count, next, previous, results }
// `search` filtra no backend (?search=...)
export async function getTeachers(page = 1, { search = "", pageSize } = {}){

    const params = new URLSearchParams({ page });
    if (search)   params.set("search", search);
    if (pageSize) params.set("page_size", pageSize);

    return fetchPage(`${BASE_URL}/teachers/?${params}`, "Erro ao buscar professor.");
}

// Todos os professores (percorre todas as páginas), para usar em <select>.
export async function getAllTeachers(){
    return fetchAllPages(`${BASE_URL}/teachers/`, "Erro ao buscar professor.");
}

export async function postTeachers(teacher){

    const response = await fetch(`${BASE_URL}/teachers/`, 
    {
        method: "POST", 
        headers: getAuthHeaders(), 
        body: JSON.stringify(teacher)
    })

    const data = await response.json();

    if (!response.ok) {
        console.error("Erro da API:", data);
        throw new Error(
            `Erro ao cadastrar estudante (${response.status}): ${JSON.stringify(data)}`
        );
    }

    return data;
}

export async function deleteTeacher(teacher_id, teacher){

    const response = await fetch(`${BASE_URL}/teachers/${teacher_id}/`, 
    {
        method: "DELETE", 
        headers: getAuthHeaders(), 
        body: JSON.stringify(teacher)
    })

    const data = await response.json();

    if (!response.ok) {
        console.error("Erro da API:", data);
        throw new Error(
            `Erro ao deletar professor (${response.status}): ${JSON.stringify(data)}`
        );
    }

    return data;
}

export async function updateTeacher(teacher_id, teacher){

    const response = await fetch(`${BASE_URL}/teachers/${teacher_id}/`, 
        {
            method: "PATCH", 
            headers: getAuthHeaders(), 
            body: JSON.stringify(teacher)
        }
    )

    const data = await response.json();

    if (!response.ok) {
        console.error("Erro da API:", data);
        throw new Error(
            `Erro ao editar professor (${response.status}): ${JSON.stringify(data)}`
        );
    }

    return data;
}