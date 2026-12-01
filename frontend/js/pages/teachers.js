import {
    getTeachers,
    postTeachers,
    deleteTeacher,
    updateTeacher
} from "../api/teacher.js";
import {
    container,
    button,
    textInput,
    cpfInput,
    pageHeader,
    emptyState,
    listItem,
    joinMeta,
    renderForm
} from "../utils.js";
import { createPagedList, pagerFor, emptyMessage } from "../pagedList.js";

const list = createPagedList({
    getPage: getTeachers,
    render: renderTeachers,
    label: "professores"
});

export const fetchTeachers  = list.load;     // fetchTeachers(página?)
export const searchTeachers = list.search;   // searchTeachers("termo")

// A API pode devolver uma turma (class_name) ou várias (class_names)
function classesOf(teacher) {
    return Array.isArray(teacher.class_names)
        ? teacher.class_names.join(", ")
        : teacher.class_name;
}

function renderTeachers(data, state) {
    const teachers = data.results;

    container.innerHTML = "";

    container.appendChild(
        pageHeader(
            `Professores (${data.count})`,
            button("Cadastrar professor", renderAddTeacher, "primary")
        )
    );

    if (teachers.length === 0) {
        container.appendChild(emptyState(
            emptyMessage(state, "Nenhum professor encontrado para", "Nenhum professor cadastrado.")
        ));
        return;
    }

    teachers.forEach((teacher) => {
        const btnUpdate = button("Editar", () => renderEditTeacher(teacher));

        const btnDelete = button("Deletar", async () => {
            if (!confirm(`Remover o professor ${teacher.name}?`)) return;

            try {
                await deleteTeacher(teacher.id, teacher);
                fetchTeachers();
                alert("Professor removido com sucesso.");
            } catch (err) {
                console.error(err);
                alert("Não foi possível excluir professor.");
            }
        }, "danger");

        container.appendChild(
            listItem(
                {
                    title: teacher.name,
                    meta: joinMeta(
                        teacher.email,
                        teacher.specialty,
                        classesOf(teacher)
                    )
                },
                btnUpdate,
                btnDelete
            )
        );
    });

    const bar = pagerFor(data, state, fetchTeachers);
    if (bar) container.appendChild(bar);
}

function renderAddTeacher() {
    const inputName      = textInput("Nome");
    const inputEmail     = textInput("Email");
    const inputCpf       = cpfInput();
    const inputSpecialty = textInput("Especialidade");

    renderForm({
        title: "Cadastrar professor",
        fields: [
            { label: "Nome",          input: inputName },
            { label: "Email",         input: inputEmail },
            { label: "CPF",           input: inputCpf },
            { label: "Especialidade", input: inputSpecialty }
        ],
        onCancel: fetchTeachers,
        onSave: async () => {
            try {
                await postTeachers({
                    name: inputName.value,
                    email: inputEmail.value,
                    cpf: inputCpf.value,
                    specialty: inputSpecialty.value
                });

                await fetchTeachers();
                alert("Professor cadastrado com sucesso!");
            } catch (err) {
                console.error("Erro ao cadastrar professor:", err);
                alert(err.message);
            }
        }
    });
}

function renderEditTeacher(teacher) {
    const inputName      = textInput("Nome", teacher.name);
    const inputEmail     = textInput("Email", teacher.email);
    const inputCpf       = cpfInput(teacher.cpf);
    const inputSpecialty = textInput("Especialidade", teacher.specialty);

    renderForm({
        title: "Editar professor",
        fields: [
            { label: "Nome",          input: inputName },
            { label: "Email",         input: inputEmail },
            { label: "CPF",           input: inputCpf },
            { label: "Especialidade", input: inputSpecialty }
        ],
        onCancel: fetchTeachers,
        onSave: async () => {
            try {
                await updateTeacher(teacher.id, {
                    name: inputName.value,
                    email: inputEmail.value,
                    cpf: inputCpf.value,
                    specialty: inputSpecialty.value
                });

                await fetchTeachers();
                alert("Professor atualizado com sucesso!");
            } catch (err) {
                console.error("Erro ao atualizar professor:", err);
                alert(err.message);
            }
        }
    });
}
