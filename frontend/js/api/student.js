import { BASE_URL } from "../api/config.js";
import { getAuthHeaders } from "../api/config.js";
import { fetchPage, fetchAllPages } from "./pagination.js";

// Uma página de alunos: { count, next, previous, results }
// `search` filtra no backend por nome ou e-mail (?search=...)
export async function getStudents(page = 1, { search = "", pageSize } = {}){

    const params = new URLSearchParams({ page });
    if (search)   params.set("search", search);
    if (pageSize) params.set("page_size", pageSize);

    return fetchPage(`${BASE_URL}/students/?${params}`, "Erro buscar estudante");
}

// Todos os alunos (percorre todas as páginas). Use quando precisar da lista
// completa, por exemplo para escolher um aluno num <select>.
export async function getAllStudents(){
    return fetchAllPages(`${BASE_URL}/students/`, "Erro buscar estudante");
}

export async function postStudents(student){

    const response = await fetch(`${BASE_URL}/students/`, 
    {
        method: "POST", 
        headers: getAuthHeaders(), 
        body: JSON.stringify(student)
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

export async function updateStudent(student_id, student){

    const response = await fetch(`${BASE_URL}/students/${student_id}/`, 
        {
            method: 'PATCH', 
            headers: getAuthHeaders(), 
            body: JSON.stringify(student)
        }
    )

    const data = await response.json();

    if (!response.ok) {
        console.error("Erro da API:", data);
        throw new Error(
            `Erro ao atualizar estudante (${response.status}): ${JSON.stringify(data)}`
        );
    }

    return data;
}

export async function deleteStudent(student_id, student){
    
    const response = await fetch(`${BASE_URL}/students/${student_id}/`, 
        {
            method: "DELETE", 
            headers: getAuthHeaders(), 
            body: JSON.stringify(student)
        }
    ); 

    const data = await response.json();

    if (!response.ok) {
        console.error("Erro da API:", data);
        throw new Error(
            `Erro ao excluir alunos (${response.status}): ${JSON.stringify(data)}`
        );
    }

    return data;
}