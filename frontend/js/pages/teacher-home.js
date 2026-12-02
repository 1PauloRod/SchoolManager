// Home do professor: suas turmas, disciplinas e a grade semanal.

import { requireAuth, logout, getMyTeacher } from "../api/auth.js";
import { saveUser } from "../api/session.js";
import { getAllClasses, getClassSchedules } from "../api/class.js";
import { container, el, sectionTitle, emptyState } from "../utils.js";
import { buildScheduleGrid } from "./schedule.js";

const user = requireAuth("teacher");

if (user) {
    document.getElementById("logout").addEventListener("click", logout);
    loadHome();
}

// ------------------------------------------------------------
// Carregamento
// ------------------------------------------------------------

async function loadHome() {
    try {
        const teacher = await getMyTeacher();

        if (teacher?.name) {
            document.getElementById("userName").textContent = teacher.name;
            saveUser({ ...user, name: teacher.name, email: teacher.email });
        }

        const myClasses = await findMyClasses(teacher);

        // Aulas deste professor em cada turma (a grade da turma traz todos os professores)
        const entries = await Promise.all(
            myClasses.map(async (classs) => {
                const schedules = await getClassSchedules(classs.id);

                return {
                    classs,
                    lessons: schedules
                        .filter(lesson => isMine(lesson, teacher))
                        .map(lesson => ({ ...lesson, class_name: classs.name }))
                };
            })
        );

        // Se as turmas vieram de uma varredura geral, só ficam as que têm aula dele
        const hasClassInfo = classNamesOf(teacher).length > 0;
        const visible = hasClassInfo ? entries : entries.filter(entry => entry.lessons.length > 0);

        renderHome(teacher, visible);
    } catch (err) {
        console.error("Erro ao carregar home do professor:", err);

        container.innerHTML = "";
        container.appendChild(emptyState("Não foi possível carregar seus dados. Tente novamente mais tarde."));
    }
}

// O serializer pode devolver uma turma (class_name) ou várias (class_names)
function classNamesOf(teacher) {
    if (Array.isArray(teacher.class_names)) return teacher.class_names.filter(Boolean);
    return teacher.class_name ? [teacher.class_name] : [];
}

function isMine(lesson, teacher) {
    if (lesson.teacher_id != null) return lesson.teacher_id == teacher.id;
    return lesson.teacher_name === teacher.name;
}

// Turmas do professor: pelos nomes que o cadastro dele informa; se não informar
// nenhum, olha a grade de todas as turmas e fica com as que ele aparece.
async function findMyClasses(teacher) {
    const allClasses = await getAllClasses();
    const names = classNamesOf(teacher);

    if (names.length === 0) return allClasses;

    return allClasses.filter(classs => names.includes(classs.name));
}

// ------------------------------------------------------------
// Renderização
// ------------------------------------------------------------

function firstName(name = "") {
    return name.trim().split(/\s+/)[0] || "professor";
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

function renderHome(teacher, entries) {
    container.innerHTML = "";

    const allLessons = entries.flatMap(entry => entry.lessons);
    const subjects = new Set(allLessons.map(lesson => lesson.subject_name));

    // --- Perfil ---
    const profile = el("section", "profile-card");
    const info = el("div", "profile-info");

    info.append(
        el("p", "profile-greeting", `Olá, ${firstName(teacher.name)}!`),
        el("h2", "profile-class", teacher.specialty || "Professor"),
        el("p", "profile-meta", [teacher.email, teacher.status].filter(Boolean).join(" · "))
    );

    profile.append(el("div", "avatar large", initials(teacher.name)), info);
    container.appendChild(profile);

    // --- Números ---
    const stats = el("div", "stats");
    stats.append(
        statCard("Turmas", entries.length),
        statCard("Disciplinas", subjects.size),
        statCard("Aulas por semana", allLessons.length)
    );
    container.appendChild(stats);

    // --- Turmas ---
    container.appendChild(sectionTitle("Minhas turmas", entries.length));

    if (entries.length === 0) {
        container.appendChild(emptyState("Você ainda não foi vinculado a nenhuma turma."));
    } else {
        const grid = el("div", "info-grid");

        entries.forEach(({ classs, lessons }) => {
            const card = el("div", "info-card");
            const text = el("div", "info-text");

            const taught = [...new Set(lessons.map(lesson => lesson.subject_name))];

            text.append(
                el("p", "item-title", classs.name),
                el("p", "item-meta", taught.length ? taught.join(", ") : "Sem aulas na grade"),
                el("p", "item-meta", `${lessons.length} aulas por semana`)
            );

            card.append(el("div", "avatar square", initials(classs.name)), text);
            grid.appendChild(card);
        });

        container.appendChild(grid);
    }

    // --- Grade semanal (todas as turmas juntas; a 2ª linha mostra a turma) ---
    container.appendChild(sectionTitle("Minha grade semanal"));

    if (allLessons.length === 0) {
        container.appendChild(emptyState("Você ainda não tem aulas na grade."));
    } else {
        container.appendChild(buildScheduleGrid(allLessons, lesson => lesson.class_name));
    }
}
