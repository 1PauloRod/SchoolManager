// Home do aluno: mostra a turma, professores, disciplinas, grade e colegas.

import { requireAuth, logout, getMyStudent, getMe } from "../api/auth.js";
import { saveUser } from "../api/session.js";
import {
    getClasses,
    getClassStudents,
    getClassTeachers,
    getClassSubjects,
    getClassSchedules
} from "../api/class.js";
import { container, el, sectionTitle, emptyState } from "../utils.js";
import { buildScheduleGrid } from "./schedule.js";

const user = requireAuth("student");

if (user) {
    document.getElementById("logout").addEventListener("click", logout);
    loadHome();
}

// ------------------------------------------------------------
// Carregamento
// ------------------------------------------------------------

async function loadHome() {
    try {
        const student = await getMyStudent();

        if (student?.name) {
            document.getElementById("userName").textContent = student.name;
            saveUser({ ...user, name: student.name, email: student.email });
        }

        const classs = await findMyClass(student);

        if (!classs) {
            renderWithoutClass(student);
            return;
        }

        const [classmates, teachers, subjects, schedules] = await Promise.all([
            getClassStudents(classs.id),
            getClassTeachers(classs.id),
            getClassSubjects(classs.id),
            getClassSchedules(classs.id)
        ]);

        renderHome({ student, classs, classmates, teachers, subjects, schedules });
    } catch (err) {
        console.error("Erro ao carregar home do aluno:", err);

        container.innerHTML = "";
        container.appendChild(emptyState("Não foi possível carregar seus dados. Tente novamente mais tarde."));
    }
}

// Descobre a turma do aluno. O backend pode devolver o id em campos
// diferentes, então tentamos alguns e, por fim, o nome da turma.
async function findMyClass(student) {
    const classes = await getClasses();

    const id = student.class_id ?? student.school_class ?? student.classroom ?? student.class;

    let found = id != null && typeof id !== "object"
        ? classes.find(c => c.id == id)
        : null;

    if (!found && student.class_name) {
        found = classes.find(c => c.name === student.class_name);
    }

    return found ?? null;
}

// ------------------------------------------------------------
// Renderização
// ------------------------------------------------------------

function firstName(name = "") {
    return name.trim().split(/\s+/)[0] || "aluno";
}

function initials(name = "") {
    return name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(part => part[0]?.toUpperCase() ?? "")
        .join("") || "?";
}

function statCard(label, value) {
    const card = el("div", "stat-card");
    card.append(el("span", "stat-value", value), el("span", "stat-label", label));
    return card;
}

function profileCard(student, classs) {
    const card = el("section", "profile-card");

    const avatar = el("div", "avatar large", initials(student.name));

    const info = el("div", "profile-info");
    info.append(
        el("p", "profile-greeting", `Olá, ${firstName(student.name)}!`),
        el("h2", "profile-class", classs ? classs.name : "Sem turma"),
        el("p", "profile-meta", [student.email, student.status].filter(Boolean).join(" · "))
    );

    card.append(avatar, info);
    return card;
}

function renderWithoutClass(student) {
    container.innerHTML = "";
    container.appendChild(profileCard(student, null));
    container.appendChild(emptyState("Você ainda não foi matriculado em uma turma. Procure a secretaria."));
}

function renderHome({ student, classs, classmates, teachers, subjects, schedules }) {
    container.innerHTML = "";

    container.appendChild(profileCard(student, classs));

    const stats = el("div", "stats");
    stats.append(
        statCard("Professores", teachers.length),
        statCard("Disciplinas", subjects.length),
        statCard("Colegas", Math.max(classmates.length - 1, 0))
    );
    container.appendChild(stats);

    // Quem dá qual disciplina, a partir da grade
    const teachersBySubject = new Map();
    schedules.forEach(({ subject_name, teacher_name }) => {
        if (!subject_name || !teacher_name) return;
        if (!teachersBySubject.has(subject_name)) teachersBySubject.set(subject_name, new Set());
        teachersBySubject.get(subject_name).add(teacher_name);
    });

    // --- Professores ---
    container.appendChild(sectionTitle("Professores", teachers.length));

    if (teachers.length === 0) {
        container.appendChild(emptyState("Nenhum professor nesta turma ainda."));
    } else {
        const grid = el("div", "info-grid");

        teachers.forEach(teacher => {
            const card = el("div", "info-card");
            const text = el("div", "info-text");

            text.append(
                el("p", "item-title", teacher.name),
                el("p", "item-meta", teacher.specialty || "Professor")
            );

            if (teacher.email) text.appendChild(el("p", "item-meta", teacher.email));

            card.append(el("div", "avatar", initials(teacher.name)), text);
            grid.appendChild(card);
        });

        container.appendChild(grid);
    }

    // --- Disciplinas ---
    container.appendChild(sectionTitle("Disciplinas", subjects.length));

    if (subjects.length === 0) {
        container.appendChild(emptyState("Nenhuma disciplina nesta turma ainda."));
    } else {
        const grid = el("div", "info-grid");

        subjects.forEach(subject => {
            const card = el("div", "info-card");
            const text = el("div", "info-text");

            text.appendChild(el("p", "item-title", subject.subject_name));

            const names = teachersBySubject.get(subject.subject_name);
            text.appendChild(
                el("p", "item-meta", names ? `Prof. ${[...names].join(", ")}` : "Professor a definir")
            );

            card.append(el("div", "avatar square", initials(subject.subject_name)), text);
            grid.appendChild(card);
        });

        container.appendChild(grid);
    }

    // --- Grade de horários ---
    container.appendChild(sectionTitle("Grade de horários"));

    if (schedules.length === 0) {
        container.appendChild(emptyState("A grade de horários ainda não foi montada."));
    } else {
        container.appendChild(buildScheduleGrid(schedules));
    }

    // --- Colegas (só nomes) ---
    const mates = classmates.filter(mate => mate.id != student.id);

    container.appendChild(sectionTitle("Colegas de turma", mates.length));

    if (mates.length === 0) {
        container.appendChild(emptyState("Você ainda não tem colegas nesta turma."));
    } else {
        const chips = el("div", "chips");
        mates.forEach(mate => chips.appendChild(el("span", "chip", mate.name)));
        container.appendChild(chips);
    }
}
