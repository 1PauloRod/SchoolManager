"""
Povoa o banco com uma escola completa, COM PROFESSORES COMPARTILHADOS
entre turmas (requer Teacher.classes como ManyToMany).

Diferença para o seed_school: aqui um professor de Matemática, por exemplo,
dá aula em várias turmas. O script respeita duas regras:

  * carga máxima por professor (--max-load, padrão 20 aulas/semana);
  * nenhum professor em duas turmas no mesmo dia e horário.

O que é criado:
  * todas as disciplinas, níveis (1º ano a 3ª série) e turmas
  * professores por especialidade, reaproveitados entre as turmas
  * alunos matriculados, mais alguns alunos e professores SEM turma
  * grade de horários completa (25 aulas/semana por turma, turno da manhã)
  * um administrador

É idempotente: rodar de novo só completa o que falta.

Uso:
    python manage.py seed_school_shared
    python manage.py seed_school_shared --sections A,B,C --max-load 18
    python manage.py seed_school_shared --reset --yes     # apaga e recria

Logins criados (senha padrão: Senha@1234):
    admin@escola.test        (admin)
    professor@escola.test    (professor de Matemática, em várias turmas)
    aluno@escola.test        (aluno)
"""

import random
import re
import unicodedata
from collections import defaultdict
from datetime import date, time

from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Count

from accounts.models import User
from classes.models import Class, ClassSchedule, ClassSubject, SchoolLevel
from students.models import Student
from subjects.models import Subject
from teachers.models import Teacher

# Quantos nós o solver explora por tentativa antes de recomeçar com outra ordem.
MAX_NODES = 4000
MAX_ATTEMPTS = 30

EMAIL_DOMAIN = "escola.test"

ADMIN_EMAIL = f"admin@{EMAIL_DOMAIN}"
FIXED_TEACHER_EMAIL = f"professor@{EMAIL_DOMAIN}"
FIXED_STUDENT_EMAIL = f"aluno@{EMAIL_DOMAIN}"

# ----------------------------------------------------------------------
# Disciplinas: (código, nome, carga horária anual)
# ----------------------------------------------------------------------

SUBJECTS = [
    ("PORT", "Língua Portuguesa", 160),
    ("MAT",  "Matemática",        160),
    ("CIE",  "Ciências",           80),
    ("HIST", "História",           80),
    ("GEO",  "Geografia",          80),
    ("ART",  "Artes",              40),
    ("EDF",  "Educação Física",    80),
    ("ING",  "Inglês",             80),
    ("ESP",  "Espanhol",           40),
    ("RED",  "Redação",            40),
    ("LIT",  "Literatura",         80),
    ("FIS",  "Física",             80),
    ("QUI",  "Química",            80),
    ("BIO",  "Biologia",           80),
    ("FIL",  "Filosofia",          40),
    ("SOC",  "Sociologia",         40),
]

# ----------------------------------------------------------------------
# Etapas. Cada professor é (especialidade, [códigos das disciplinas que dá]).
# A lista de professores define também o currículo da etapa.
# ----------------------------------------------------------------------

STAGES = {
    "FUNDAMENTAL_1": {
        "capacity": 25,
        "age_offset": 5,       # idade = offset + ano  (1º ano = 6 anos)
        "teachers": [
            ("Pedagogia",        ["PORT", "MAT", "CIE", "HIST", "GEO"]),
            ("Artes",            ["ART"]),
            ("Educação Física",  ["EDF"]),
            ("Inglês",           ["ING"]),
        ],
    },
    "FUNDAMENTAL_2": {
        "capacity": 30,
        "age_offset": 5,       # 6º ano = 11 anos
        "teachers": [
            ("Língua Portuguesa", ["PORT", "RED"]),
            ("Matemática",        ["MAT"]),
            ("Ciências",          ["CIE"]),
            ("História",          ["HIST"]),
            ("Geografia",         ["GEO"]),
            ("Inglês",            ["ING"]),
            ("Artes",             ["ART"]),
            ("Educação Física",   ["EDF"]),
        ],
    },
    "HIGH_SCHOOL": {
        "capacity": 35,
        "age_offset": 14,      # 1ª série = 15 anos
        "teachers": [
            ("Língua Portuguesa",     ["PORT", "LIT", "RED"]),
            ("Matemática",            ["MAT"]),
            ("Física",                ["FIS"]),
            ("Química",               ["QUI"]),
            ("Biologia",              ["BIO"]),
            ("História",              ["HIST"]),
            ("Geografia",             ["GEO"]),
            ("Filosofia e Sociologia", ["FIL", "SOC"]),
            ("Línguas Estrangeiras",  ["ING", "ESP"]),
            ("Educação Física",       ["EDF"]),
        ],
    },
}

LEVELS = (
    [("FUNDAMENTAL_1", y, f"{y}º ano") for y in range(1, 6)]
    + [("FUNDAMENTAL_2", y, f"{y}º ano") for y in range(6, 10)]
    + [("HIGH_SCHOOL", y, f"{y}ª série") for y in range(1, 4)]
)

# Mesmos horários do front (turno da manhã), de segunda a sexta.
MORNING_SLOTS = [
    (time(7, 50),  time(8, 40)),
    (time(8, 40),  time(9, 30)),
    (time(9, 30),  time(10, 20)),
    (time(10, 20), time(11, 10)),
    (time(11, 10), time(12, 0)),
]
WEEKDAYS = [1, 2, 3, 4, 5]
WEEK_SLOTS = len(MORNING_SLOTS) * len(WEEKDAYS)   # 25 aulas por semana

# ----------------------------------------------------------------------
# Nomes
# ----------------------------------------------------------------------

FIRST_NAMES = [
    "Ana", "Beatriz", "Camila", "Daniela", "Eduarda", "Fernanda", "Gabriela",
    "Helena", "Isabela", "Julia", "Larissa", "Mariana", "Natália", "Olivia",
    "Patrícia", "Rafaela", "Sofia", "Tatiane", "Valentina", "Yasmin",
    "Arthur", "Bruno", "Caio", "Davi", "Eduardo", "Felipe", "Gabriel",
    "Henrique", "Igor", "João", "Lucas", "Matheus", "Nicolas", "Otávio",
    "Pedro", "Rafael", "Samuel", "Thiago", "Vinícius", "Rodrigo",
]

LAST_NAMES = [
    "Silva", "Santos", "Oliveira", "Souza", "Rodrigues", "Ferreira", "Alves",
    "Pereira", "Lima", "Gomes", "Costa", "Ribeiro", "Martins", "Carvalho",
    "Almeida", "Lopes", "Soares", "Fernandes", "Vieira", "Barbosa",
    "Rocha", "Dias", "Nascimento", "Andrade", "Moreira", "Nunes", "Marques",
    "Machado", "Mendes", "Freitas", "Cardoso", "Ramos", "Gonçalves", "Teixeira",
]


def ascii_slug(text):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z]", "", text.lower())


def cpf_check_digits(nine_digits):
    """Calcula os 2 dígitos verificadores de um CPF (string de 9 dígitos)."""
    digits = [int(d) for d in nine_digits]

    for size in (9, 10):
        total = sum(d * w for d, w in zip(digits, range(size + 1, 1, -1)))
        check = (total * 10) % 11 % 10
        digits.append(check)

    return "".join(str(d) for d in digits[9:])


class Command(BaseCommand):
    help = "Povoa o banco com escola completa e professores compartilhados entre turmas."

    def add_arguments(self, parser):
        parser.add_argument("--sections", default="A",
                            help="Turmas por nível, separadas por vírgula. Ex.: A,B,C (padrão: A)")
        parser.add_argument("--students-per-class", type=int, default=20,
                            help="Alunos matriculados em cada turma (padrão: 20)")
        parser.add_argument("--max-load", type=int, default=20,
                            help="Máximo de aulas por semana de cada professor (padrão: 20)")
        parser.add_argument("--unassigned-students", type=int, default=10,
                            help="Alunos sem turma, para testar a matrícula (padrão: 10)")
        parser.add_argument("--unassigned-teachers", type=int, default=3,
                            help="Professores sem turma (padrão: 3)")
        parser.add_argument("--password", default="Senha@1234",
                            help="Senha de todos os usuários criados (padrão: Senha@1234)")
        parser.add_argument("--seed", type=int, default=42,
                            help="Semente aleatória (padrão: 42)")
        parser.add_argument("--reset", action="store_true",
                            help="Apaga disciplinas, turmas, grades e usuários @escola.test antes de criar")
        parser.add_argument("--yes", action="store_true",
                            help="Não pedir confirmação no --reset")

    # ------------------------------------------------------------------

    def handle(self, *args, **opts):
        sections = [s.strip().upper() for s in opts["sections"].split(",") if s.strip()]

        if not sections:
            raise CommandError("Informe ao menos uma turma em --sections (ex.: A).")

        if opts["max_load"] < 1:
            raise CommandError("--max-load deve ser pelo menos 1.")

        self.rng = random.Random(opts["seed"])
        self.password_hash = make_password(opts["password"])
        self.password = opts["password"]
        self.max_load = opts["max_load"]
        self.sequence = 0
        self.stats = {
            "subjects": 0, "levels": 0, "classes": 0, "teachers": 0,
            "students": 0, "schedules": 0, "admin": 0,
        }

        if opts["reset"]:
            self.reset(opts["yes"])

        self.fixed_teacher_pending = not User.objects.filter(email=FIXED_TEACHER_EMAIL).exists()
        self.fixed_student_pending = not User.objects.filter(email=FIXED_STUDENT_EMAIL).exists()

        with transaction.atomic():
            self.load_teacher_state()
            self.create_admin()
            subjects = self.create_subjects()
            levels = self.create_levels()

            for level in levels:
                for section in sections:
                    self.create_class(level, section, subjects, opts["students_per_class"])

            self.create_unassigned_teachers(opts["unassigned_teachers"])
            self.create_unassigned_students(opts["unassigned_students"], levels)

        self.print_summary()

    # ------------------------------------------------------------------
    # Reset
    # ------------------------------------------------------------------

    def reset(self, assume_yes):
        if not assume_yes:
            answer = input(
                "Isso apaga TODAS as disciplinas, turmas e grades, e os usuários "
                f"@{EMAIL_DOMAIN}. Continuar? [s/N] "
            )
            if answer.strip().lower() not in ("s", "sim", "y", "yes"):
                raise CommandError("Cancelado.")

        with transaction.atomic():
            ClassSchedule.objects.all().delete()
            ClassSubject.objects.all().delete()
            User.objects.filter(email__endswith=f"@{EMAIL_DOMAIN}").delete()  # leva Student/Teacher junto
            Class.objects.all().delete()
            SchoolLevel.objects.all().delete()
            Subject.objects.all().delete()

        self.stdout.write(self.style.WARNING("Dados anteriores apagados."))

    # ------------------------------------------------------------------
    # Estado dos professores (carga e horários ocupados), lido do banco
    # ------------------------------------------------------------------

    def load_teacher_state(self):
        self.loads = defaultdict(int)     # id do professor -> aulas por semana
        self.busy = defaultdict(set)      # id do professor -> {(dia, hora_inicio)}
        self.pool = defaultdict(list)     # especialidade   -> professores ativos

        rows = ClassSchedule.objects.filter(
            teacher__teacher_id__email__endswith=f"@{EMAIL_DOMAIN}"
        ).values_list("teacher_id", "weekday", "start_time")

        for teacher_pk, weekday, start in rows:
            self.loads[teacher_pk] += 1
            self.busy[teacher_pk].add((weekday, start))

        teachers = Teacher.objects.filter(
            status="activate", teacher_id__email__endswith=f"@{EMAIL_DOMAIN}"
        ).order_by("id")

        for teacher in teachers:
            self.pool[teacher.specialty].append(teacher)

    # ------------------------------------------------------------------
    # Usuários
    # ------------------------------------------------------------------

    def next_cpf(self):
        while True:
            base = "".join(str(self.rng.randint(0, 9)) for _ in range(9))

            if len(set(base)) == 1:      # 111111111 etc. são inválidos
                continue

            raw = base + cpf_check_digits(base)
            cpf = f"{raw[:3]}.{raw[3:6]}.{raw[6:9]}-{raw[9:]}"

            if not User.objects.filter(cpf=cpf).exists():
                return cpf

    def random_name(self):
        first = self.rng.choice(FIRST_NAMES)
        last1, last2 = self.rng.sample(LAST_NAMES, 2)
        return first, f"{first} {last1} {last2}", last1

    def random_birthday(self, age_min, age_max=None):
        age = age_min if age_max is None else self.rng.randint(age_min, age_max)
        year = date.today().year - age - self.rng.randint(0, 1)
        return date(year, self.rng.randint(1, 12), self.rng.randint(1, 28))

    def make_user(self, role, birthday, fixed_email=None):
        """Cria um usuário novo, com e-mail e CPF ainda não usados."""
        first, name, last = self.random_name()

        if fixed_email:
            email = fixed_email
        else:
            while True:
                self.sequence += 1
                email = f"{ascii_slug(first)}.{ascii_slug(last)}{self.sequence}@{EMAIL_DOMAIN}"
                if not User.objects.filter(email=email).exists():
                    break

        return User.objects.create(
            email=email,
            name=name,
            cpf=self.next_cpf(),
            birthday=birthday,
            role=role,
            password=self.password_hash,
            is_active=True,
        )

    def create_admin(self):
        user, created = User.objects.get_or_create(
            email=ADMIN_EMAIL,
            defaults={
                "name": "Administrador da Escola",
                "cpf": self.next_cpf(),
                "birthday": date(1985, 5, 20),
                "role": "admin",
                "password": self.password_hash,
                "is_staff": True,
                "is_superuser": True,
                "is_active": True,
            },
        )
        if created:
            self.stats["admin"] += 1

    def create_teacher(self, specialty, status="activate"):
        fixed = None
        if self.fixed_teacher_pending and specialty == "Matemática":
            fixed = FIXED_TEACHER_EMAIL
            self.fixed_teacher_pending = False

        user = self.make_user("teacher", self.random_birthday(25, 60), fixed)
        teacher = Teacher.objects.create(
            teacher_id=user,
            status=status,
            specialty=specialty,
        )
        self.stats["teachers"] += 1

        if status == "activate":
            self.pool[specialty].append(teacher)     # fica disponível para as próximas turmas

        return teacher

    def create_student(self, level, classe, status="activate"):
        fixed = None
        if self.fixed_student_pending and classe is not None:
            fixed = FIXED_STUDENT_EMAIL
            self.fixed_student_pending = False

        age = STAGES[level.stage]["age_offset"] + level.year
        user = self.make_user("student", self.random_birthday(age), fixed)
        self.stats["students"] += 1

        # "year" = ano/série do aluno (mesmo valor do nível)
        return Student.objects.create(
            student_id=user,
            mother_name=self.random_name()[1],
            father_name=self.random_name()[1],
            class_id=classe,
            status=status,
            year=level.year,
        )

    # ------------------------------------------------------------------
    # Estrutura escolar
    # ------------------------------------------------------------------

    def create_subjects(self):
        subjects = {}

        for code, name, hours in SUBJECTS:
            subject, created = Subject.objects.get_or_create(
                code=code,
                defaults={"name": name, "workload_hour": hours},
            )
            subjects[code] = subject
            if created:
                self.stats["subjects"] += 1

        return subjects

    def create_levels(self):
        levels = []

        for stage, year, name in LEVELS:
            level, created = SchoolLevel.objects.get_or_create(
                stage=stage, year=year, defaults={"name": name}
            )
            levels.append(level)
            if created:
                self.stats["levels"] += 1

        return levels

    def create_class(self, level, section, subjects, students_per_class):
        config = STAGES[level.stage]
        groups = config["teachers"]                    # [(especialidade, [códigos])]
        curriculum = [code for _, codes in groups for code in codes]

        classe, created = Class.objects.get_or_create(
            name=f"{level.name} {section}",
            school_level_id=level,
            defaults={"capacity": config["capacity"]},
        )
        if created:
            self.stats["classes"] += 1

        class_subjects = {
            code: ClassSubject.objects.get_or_create(class_id=classe, subject=subjects[code])[0]
            for code in curriculum
        }

        # Turma que já tem grade é considerada pronta (professores e aulas já definidos)
        if not ClassSchedule.objects.filter(class_subject__class_id=classe).exists():
            self.schedule_class(classe, groups, curriculum, class_subjects)

        # Alunos: só completa o que falta
        wanted = min(students_per_class, config["capacity"])
        missing = max(0, wanted - Student.objects.filter(class_id=classe).count())

        for _ in range(missing):
            status = "locked" if self.rng.random() < 0.05 else "activate"
            self.create_student(level, classe, status)

    # ------------------------------------------------------------------
    # Professores e grade
    # ------------------------------------------------------------------

    @staticmethod
    def lesson_counts(curriculum):
        """Quantas aulas por semana cada disciplina tem (soma = 25, máx. 1 por dia)."""
        counts = {code: 1 for code in curriculum}
        total = len(curriculum)

        while total < WEEK_SLOTS:
            progressed = False

            for code in curriculum:                 # as primeiras (Português, Matemática) ganham mais
                if total >= WEEK_SLOTS:
                    break
                if counts[code] < len(WEEKDAYS):
                    counts[code] += 1
                    total += 1
                    progressed = True

            if not progressed:
                break

        return counts

    def pick_teachers(self, groups, needed):
        """Para cada grupo, o primeiro professor da especialidade com carga sobrando (ou None = criar)."""
        chosen = []

        for (specialty, _), lessons in zip(groups, needed):
            teacher = next(
                (t for t in self.pool[specialty] if self.loads[t.id] + lessons <= self.max_load),
                None,
            )
            chosen.append(teacher)

        return chosen

    def solve(self, counts, order, group_of, assignment):
        """
        Distribui as 25 aulas da turma em (dia, horário) sem repetir matéria no
        mesmo dia e sem colocar um professor onde ele já está ocupado.
        Retorna [(dia, início, fim, código)] ou None se não achar solução.
        """
        per_day = len(MORNING_SLOTS)
        base_busy = [set(self.busy[t.id]) if t else set() for t in assignment]

        for _ in range(MAX_ATTEMPTS):
            remaining = dict(counts)
            day_used = [set() for _ in WEEKDAYS]
            plan = [None] * WEEK_SLOTS
            nodes = [0]
            tiebreak = {code: self.rng.random() for code in counts}

            def place(i):
                if i == WEEK_SLOTS:
                    return True

                nodes[0] += 1
                if nodes[0] > MAX_NODES:
                    return False

                day, slot = divmod(i, per_day)
                weekday = WEEKDAYS[day]
                start, end = MORNING_SLOTS[slot]

                candidates = [
                    code for code, left in remaining.items()
                    if left > 0
                    and code not in day_used[day]
                    and (weekday, start) not in base_busy[group_of[code]]
                ]
                candidates.sort(key=lambda code: (-remaining[code], tiebreak[code]))

                for code in candidates:
                    remaining[code] -= 1
                    day_used[day].add(code)
                    plan[i] = (weekday, start, end, code)

                    if place(i + 1):
                        return True

                    remaining[code] += 1
                    day_used[day].discard(code)

                return False

            if place(0):
                return plan

        return None

    def schedule_class(self, classe, groups, curriculum, class_subjects):
        counts = self.lesson_counts(curriculum)
        order = {code: i for i, code in enumerate(curriculum)}
        group_of = {code: gi for gi, (_, codes) in enumerate(groups) for code in codes}
        needed = [sum(counts[code] for code in codes) for _, codes in groups]

        # Começa reaproveitando professores que ainda têm carga sobrando. Se a grade
        # não encaixa nos horários livres deles, troca por um professor NOVO só o
        # mais ocupado, e tenta de novo, até encaixar. Com todos novos sempre fecha.
        assignment = self.pick_teachers(groups, needed)

        while True:
            plan = self.solve(counts, order, group_of, assignment)
            if plan is not None:
                break

            reused = [gi for gi, teacher in enumerate(assignment) if teacher is not None]

            if not reused:
                raise CommandError(f"Não foi possível montar a grade da turma {classe.name}.")

            busiest = max(reused, key=lambda gi: len(self.busy[assignment[gi].id]))
            assignment[busiest] = None

        # Cria os professores que faltaram e vincula todos à turma
        teachers = []
        for gi, (specialty, _) in enumerate(groups):
            teacher = assignment[gi] or self.create_teacher(specialty)
            teacher.class_id.add(classe)
            teachers.append(teacher)

        for weekday, start, end, code in plan:
            teacher = teachers[group_of[code]]

            ClassSchedule.objects.create(
                class_subject=class_subjects[code],
                teacher=teacher,
                weekday=weekday,
                start_time=start,
                end_time=end,
            )
            self.loads[teacher.id] += 1
            self.busy[teacher.id].add((weekday, start))
            self.stats["schedules"] += 1

    # ------------------------------------------------------------------
    # Sem turma (para testar "adicionar aluno/professor à turma")
    # ------------------------------------------------------------------

    def create_unassigned_teachers(self, amount):
        specialties = ["Matemática", "Português", "História", "Física", "Artes", "Inglês"]

        existing = Teacher.objects.filter(
            status="new", class_id__isnull=True, teacher_id__email__endswith=f"@{EMAIL_DOMAIN}"
        ).count()

        for i in range(max(0, amount - existing)):
            self.create_teacher(specialties[i % len(specialties)], status="new")

    def create_unassigned_students(self, amount, levels):
        existing = Student.objects.filter(
            class_id__isnull=True, student_id__email__endswith=f"@{EMAIL_DOMAIN}"
        ).count()

        for _ in range(max(0, amount - existing)):
            level = self.rng.choice(levels)
            self.create_student(level, None, status="new")

    # ------------------------------------------------------------------

    def print_summary(self):
        s = self.stats
        out = self.stdout.write
        ok = self.style.SUCCESS

        in_classes = Teacher.objects.filter(
            teacher_id__email__endswith=f"@{EMAIL_DOMAIN}"
        ).annotate(n=Count("class_id"))
        shared = in_classes.filter(n__gt=1).count()
        top = max(self.loads.values(), default=0)

        out(ok("\nBanco povoado com sucesso!\n"))
        out(f"  Disciplinas criadas : {s['subjects']}")
        out(f"  Níveis criados      : {s['levels']}")
        out(f"  Turmas criadas      : {s['classes']}")
        out(f"  Professores criados : {s['teachers']}")
        out(f"  Alunos criados      : {s['students']}")
        out(f"  Aulas na grade      : {s['schedules']}")
        out(f"  Admin criado        : {s['admin']}")
        out(f"\n  Professores em mais de uma turma: {shared}")
        out(f"  Maior carga semanal             : {top} aulas (limite {self.max_load})")

        out("\nLogins de teste (senha: %s):" % self.password)
        out(f"  admin      -> {ADMIN_EMAIL}")
        out(f"  professor  -> {FIXED_TEACHER_EMAIL}")
        out(f"  aluno      -> {FIXED_STUDENT_EMAIL}")
        out("")
