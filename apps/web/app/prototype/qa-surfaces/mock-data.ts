// PROTOYPE ONLY — throwaway mock data for the inline academic pickers + Q&A attachment
// gallery prototype (/prototype/qa-surfaces). Wipe me. Never import from production code.

export type MockUniversity = { id: string; name: string }

export type MockDepartment = {
  id: string
  name: string
  universityId: string
}

export type MockCourse = {
  id: string
  code: string
  name: string
  universityId: string
  departmentId: string
}

export type MockAttachment = {
  id: string
  url: string
  mimeType: string
  fileSize: number
  altText: string | null
  sortOrder: number
}

export type MockQuestion = {
  id: string
  title: string
  body: string
  courseId: string
  authorName: string
  createdAt: string
  answerCount: number
  attachmentCount: number
  attachments: MockAttachment[]
  /** snippet body for list cards */
  excerpt: string
}

export type MockMaterial = {
  id: string
  title: string
  type: "Past Exam" | "Lecture Note" | "Slide" | "Assignment" | "Textbook"
  courseId: string
  uploader: string
  createdAt: string
}

// ---------------------------------------------------------------------------
// Inline SVG attachment stand-ins (no network, no real files)
// ---------------------------------------------------------------------------

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

function attachmentSvg({
  w,
  h,
  kind,
  label,
}: {
  w: number
  h: number
  kind: "diagram" | "graph" | "handwriting" | "table"
  label: string
}): string {
  const bg = "#f4f4f5"
  const ink = "#18181b"
  const accent = "#008236"
  const muted = "#a1a1a1"

  const inner = (() => {
    if (kind === "diagram") {
      return `
        <rect x="${w * 0.18}" y="${h * 0.28}" width="${w * 0.22}" height="${h * 0.34}" rx="8" fill="none" stroke="${ink}" stroke-width="4"/>
        <rect x="${w * 0.58}" y="${h * 0.2}" width="${w * 0.24}" height="${h * 0.24}" rx="8" fill="none" stroke="${accent}" stroke-width="4"/>
        <rect x="${w * 0.56}" y="${h * 0.58}" width="${w * 0.28}" height="${h * 0.22}" rx="8" fill="none" stroke="${ink}" stroke-width="4"/>
        <line x1="${w * 0.4}" y1="${h * 0.45}" x2="${w * 0.58}" y2="${h * 0.32}" stroke="${muted}" stroke-width="4"/>
        <line x1="${w * 0.4}" y1="${h * 0.5}" x2="${w * 0.56}" y2="${h * 0.68}" stroke="${muted}" stroke-width="4"/>
        <text x="${w * 0.29}" y="${h * 0.47}" font-family="Inter, sans-serif" font-size="${Math.round(w * 0.035)}" fill="${ink}" text-anchor="middle">P</text>
        <text x="${w * 0.7}" y="${h * 0.35}" font-family="Inter, sans-serif" font-size="${Math.round(w * 0.035)}" fill="${accent}" text-anchor="middle">Q</text>`
    }
    if (kind === "graph") {
      const points: Array<[number, number]> = [
        [0.14, 0.78],
        [0.28, 0.58],
        [0.42, 0.66],
        [0.56, 0.36],
        [0.7, 0.44],
        [0.86, 0.2],
      ]
      const pts = points.map(([x, y]) => `${w * x},${h * y}`).join(" ")
      return `
        <line x1="${w * 0.12}" y1="${h * 0.82}" x2="${w * 0.9}" y2="${h * 0.82}" stroke="${ink}" stroke-width="4"/>
        <line x1="${w * 0.12}" y1="${h * 0.18}" x2="${w * 0.12}" y2="${h * 0.82}" stroke="${ink}" stroke-width="4"/>
        <polyline points="${pts}" fill="none" stroke="${accent}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>
        ${pts
          .split(" ")
          .map((p) => {
            const [cx, cy] = p.split(",")
            return `<circle cx="${cx}" cy="${cy}" r="${Math.round(w * 0.014)}" fill="${accent}"/>`
          })
          .join("")}`
    }
    if (kind === "handwriting") {
      const lines = Array.from({ length: 8 }, (_, i) => {
        const y = h * (0.22 + i * 0.075)
        const len = w * (0.55 + ((i * 37) % 23) / 100)
        return `<path d="M ${w * 0.14} ${y} q ${len * 0.25} ${-h * 0.03} ${len * 0.5} 0 t ${len * 0.5} 0" fill="none" stroke="${i === 2 ? accent : ink}" stroke-width="4" stroke-linecap="round"/>`
      }).join("")
      return lines
    }
    // table
    const rows = 5
    const cols = 4
    let grid = ""
    for (let r = 1; r < rows; r++) {
      const y = h * 0.2 + (h * 0.6 * r) / rows
      grid += `<line x1="${w * 0.12}" y1="${y}" x2="${w * 0.88}" y2="${y}" stroke="${muted}" stroke-width="2"/>`
    }
    for (let c = 1; c < cols; c++) {
      const x = w * 0.12 + (w * 0.76 * c) / cols
      grid += `<line x1="${x}" y1="${h * 0.2}" x2="${x}" y2="${h * 0.8}" stroke="${muted}" stroke-width="2"/>`
    }
    return `<rect x="${w * 0.12}" y="${h * 0.2}" width="${w * 0.76}" height="${h * 0.6}" fill="none" stroke="${ink}" stroke-width="4"/>${grid}`
  })()

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">
    <rect width="${w}" height="${h}" fill="${bg}"/>
    <g opacity="0.5">${inner}</g>
    <text x="${w * 0.5}" y="${h * 0.94}" font-family="Inter, sans-serif" font-size="${Math.round(w * 0.03)}" fill="${muted}" text-anchor="middle">${label}</text>
  </svg>`
}

export const MOCK_ATTACHMENTS: Record<string, MockAttachment> = {
  "att-freebody": {
    id: "att-freebody",
    url: svgToDataUri(
      attachmentSvg({
        w: 1200,
        h: 675,
        kind: "diagram",
        label: "Free-body diagram (wide)",
      })
    ),
    mimeType: "image/png",
    fileSize: 412_000,
    altText:
      "Free-body diagram showing blocks P and Q connected by a light string over a frictionless pulley.",
    sortOrder: 0,
  },
  "att-graph": {
    id: "att-graph",
    url: svgToDataUri(
      attachmentSvg({
        w: 900,
        h: 900,
        kind: "graph",
        label: "Convergence graph (square)",
      })
    ),
    mimeType: "image/png",
    fileSize: 288_000,
    altText: "Graph of the sequence converging to 2 as n grows.",
    sortOrder: 1,
  },
  "att-handwriting": {
    id: "att-handwriting",
    url: svgToDataUri(
      attachmentSvg({
        w: 800,
        h: 1200,
        kind: "handwriting",
        label: "Handwritten derivation (tall)",
      })
    ),
    mimeType: "image/jpeg",
    fileSize: 1_240_000,
    altText: null,
    sortOrder: 2,
  },
  "att-table": {
    id: "att-table",
    url: svgToDataUri(
      attachmentSvg({
        w: 1000,
        h: 600,
        kind: "table",
        label: "Truth table (wide)",
      })
    ),
    mimeType: "image/webp",
    fileSize: 96_000,
    altText: "Truth table for the implication operator.",
    sortOrder: 3,
  },
}

export function attachmentSet(ids: Array<keyof typeof MOCK_ATTACHMENTS>) {
  return ids.map((id, index) => ({
    ...MOCK_ATTACHMENTS[id]!,
    sortOrder: index,
  }))
}

// ---------------------------------------------------------------------------
// Academic hierarchy
// ---------------------------------------------------------------------------

export const MOCK_UNIVERSITIES: MockUniversity[] = [
  { id: "u-aau", name: "Addis Ababa University" },
  { id: "u-ju", name: "Jimma University" },
  { id: "u-bdu", name: "Bahir Dar University" },
  { id: "u-hu", name: "Hawassa University" },
  { id: "u-mu", name: "Mekelle University" },
]

export const MOCK_DEPARTMENTS: MockDepartment[] = [
  { id: "d-aau-cs", name: "Computer Science", universityId: "u-aau" },
  { id: "d-aau-se", name: "Software Engineering", universityId: "u-aau" },
  { id: "d-aau-ee", name: "Electrical Engineering", universityId: "u-aau" },
  { id: "d-aau-math", name: "Mathematics", universityId: "u-aau" },
  { id: "d-ju-cs", name: "Computer Science", universityId: "u-ju" },
  { id: "d-ju-it", name: "Information Technology", universityId: "u-ju" },
  { id: "d-bdu-cs", name: "Computer Science", universityId: "u-bdu" },
  { id: "d-bdu-civil", name: "Civil Engineering", universityId: "u-bdu" },
  { id: "d-hu-cs", name: "Computer Science", universityId: "u-hu" },
  { id: "d-mu-cs", name: "Computer Science", universityId: "u-mu" },
]

const AAU_CS_COURSES: Array<[string, string]> = [
  ["CS101", "Introduction to Programming"],
  ["CS102", "Object-Oriented Programming"],
  ["CS201", "Data Structures"],
  ["CS202", "Design and Analysis of Algorithms"],
  ["CS301", "Database Systems"],
  ["CS302", "Operating Systems"],
  ["CS303", "Computer Networks"],
  ["CS304", "Theory of Computation"],
  ["CS305", "Software Engineering"],
  ["CS306", "Artificial Intelligence"],
  ["CS307", "Computer Graphics"],
  ["CS308", "Compiler Design"],
  ["CS309", "Human-Computer Interaction"],
  ["CS310", "Distributed Systems"],
  ["CS311", "Machine Learning"],
  ["CS312", "Information Security"],
  ["CS313", "Web Technologies"],
  ["CS314", "Mobile Application Development"],
  ["CS315", "Cloud Computing"],
  ["CS316", "Parallel and Concurrent Programming"],
  ["CS317", "Computer Architecture"],
  ["CS318", "Data Mining"],
  ["CS319", "Natural Language Processing"],
  ["CS320", "Robotics and Intelligent Systems"],
  ["CS321", "Computer Vision"],
]

export const MOCK_COURSES: MockCourse[] = [
  ...AAU_CS_COURSES.map(([code, name]) => ({
    id: `c-aau-cs-${code}`,
    code,
    name,
    universityId: "u-aau",
    departmentId: "d-aau-cs",
  })),
  {
    id: "c-aau-se-201",
    code: "SE201",
    name: "Software Requirements",
    universityId: "u-aau",
    departmentId: "d-aau-se",
  },
  {
    id: "c-aau-se-301",
    code: "SE301",
    name: "Software Architecture",
    universityId: "u-aau",
    departmentId: "d-aau-se",
  },
  {
    id: "c-aau-ee-201",
    code: "EE201",
    name: "Circuit Analysis",
    universityId: "u-aau",
    departmentId: "d-aau-ee",
  },
  {
    id: "c-aau-math-201",
    code: "MATH201",
    name: "Linear Algebra",
    universityId: "u-aau",
    departmentId: "d-aau-math",
  },
  {
    id: "c-ju-cs-101",
    code: "CS101",
    name: "Introduction to Programming",
    universityId: "u-ju",
    departmentId: "d-ju-cs",
  },
  {
    id: "c-ju-cs-205",
    code: "CS205",
    name: "Data Structures",
    universityId: "u-ju",
    departmentId: "d-ju-cs",
  },
  {
    id: "c-ju-it-210",
    code: "IT210",
    name: "Network Administration",
    universityId: "u-ju",
    departmentId: "d-ju-it",
  },
  {
    id: "c-bdu-cs-201",
    code: "CS201",
    name: "Data Structures",
    universityId: "u-bdu",
    departmentId: "d-bdu-cs",
  },
  {
    id: "c-bdu-civil-101",
    code: "CE101",
    name: "Statics",
    universityId: "u-bdu",
    departmentId: "d-bdu-civil",
  },
  {
    id: "c-hu-cs-301",
    code: "CS301",
    name: "Database Systems",
    universityId: "u-hu",
    departmentId: "d-hu-cs",
  },
  {
    id: "c-mu-cs-311",
    code: "CS311",
    name: "Machine Learning",
    universityId: "u-mu",
    departmentId: "d-mu-cs",
  },
]

export function coursesForUniversity(
  universityId: string | null
): MockCourse[] {
  if (!universityId) return []
  return MOCK_COURSES.filter((course) => course.universityId === universityId)
}

export function departmentsForUniversity(
  universityId: string | null
): MockDepartment[] {
  if (!universityId) return []
  return MOCK_DEPARTMENTS.filter((dept) => dept.universityId === universityId)
}

export function findCourse(courseId: string | null | undefined) {
  return courseId
    ? (MOCK_COURSES.find((course) => course.id === courseId) ?? null)
    : null
}

export function courseLabel(course: MockCourse | null): string {
  return course ? `${course.code} — ${course.name}` : ""
}

// ---------------------------------------------------------------------------
// Questions & materials
// ---------------------------------------------------------------------------

export const MOCK_QUESTIONS: MockQuestion[] = [
  {
    id: "q-1",
    title: "How do I find the tension in a two-block pulley system?",
    body: "A 4 kg block on a frictionless table is connected by a light string over a frictionless pulley to a hanging 2 kg block. Find the acceleration and the tension in the string.",
    excerpt:
      "A 4 kg block on a frictionless table is connected by a light string over a frictionless pulley to a hanging 2 kg block. Find the acceleration and the tension…",
    courseId: "c-aau-cs-CS101",
    authorName: "Hana Bekele",
    createdAt: "2026-12-18T09:12:00.000Z",
    answerCount: 3,
    attachmentCount: 2,
    attachments: attachmentSet(["att-freebody", "att-graph"]),
  },
  {
    id: "q-2",
    title: "Why does my recursive binary search overflow on sorted arrays?",
    body: "My implementation works for arrays up to about 10,000 elements, then throws a maximum call stack size exceeded error. I think the midpoint calculation is fine.",
    excerpt:
      "My implementation works for arrays up to about 10,000 elements, then throws a maximum call stack size exceeded error…",
    courseId: "c-aau-cs-CS201",
    authorName: "Dawit Tesfaye",
    createdAt: "2026-12-17T16:40:00.000Z",
    answerCount: 1,
    attachmentCount: 1,
    attachments: attachmentSet(["att-handwriting"]),
  },
  {
    id: "q-3",
    title: "Is the implication operator associative in propositional logic?",
    body: "We were told in class that implication is not associative, but I cannot find a counterexample where (p → q) → r differs from p → (q → r).",
    excerpt:
      "We were told in class that implication is not associative, but I cannot find a counterexample where (p → q) → r differs from…",
    courseId: "c-aau-cs-CS304",
    authorName: "Meron Alemu",
    createdAt: "2026-12-16T11:05:00.000Z",
    answerCount: 0,
    attachmentCount: 1,
    attachments: attachmentSet(["att-table"]),
  },
  {
    id: "q-4",
    title: "When should a B-tree index be preferred over a hash index?",
    body: "In the lecture notes both indexes are introduced, but the notes only say 'depends on the query'. What concrete query shapes favour each?",
    excerpt:
      "In the lecture notes both indexes are introduced, but the notes only say 'depends on the query'. What concrete query shapes…",
    courseId: "c-aau-cs-CS301",
    authorName: "Yonas Girma",
    createdAt: "2026-12-15T08:22:00.000Z",
    answerCount: 5,
    attachmentCount: 0,
    attachments: [],
  },
  {
    id: "q-5",
    title:
      "Why is my Dijkstra implementation wrong with negative edge weights?",
    body: "I added one negative edge to a test graph and the distances are off by a constant. I already use a min-heap and skip stale entries.",
    excerpt:
      "I added one negative edge to a test graph and the distances are off by a constant. I already use a min-heap…",
    courseId: "c-aau-cs-CS202",
    authorName: "Selam Haile",
    createdAt: "2026-12-14T19:03:00.000Z",
    answerCount: 2,
    attachmentCount: 0,
    attachments: [],
  },
  {
    id: "q-6",
    title: "How do I interpret the bias-variance tradeoff plot in the slides?",
    body: "The plot shows training error increasing with model complexity, which seems backwards to me. Could someone walk through the axes?",
    excerpt:
      "The plot shows training error increasing with model complexity, which seems backwards to me. Could someone walk through the axes?",
    courseId: "c-aau-cs-CS311",
    authorName: "Abel Mekonnen",
    createdAt: "2026-12-13T13:30:00.000Z",
    answerCount: 0,
    attachmentCount: 0,
    attachments: [],
  },
]

export const MOCK_MATERIALS: MockMaterial[] = [
  {
    id: "m-1",
    title: "CS101 Midterm — Fall 2025",
    type: "Past Exam",
    courseId: "c-aau-cs-CS101",
    uploader: "Hana Bekele",
    createdAt: "2026-12-18T09:12:00.000Z",
  },
  {
    id: "m-2",
    title: "Week 7 — Pointers and References",
    type: "Lecture Note",
    courseId: "c-aau-cs-CS101",
    uploader: "Dawit Tesfaye",
    createdAt: "2026-12-16T16:40:00.000Z",
  },
  {
    id: "m-3",
    title: "Lecture 4 — Balanced Trees",
    type: "Slide",
    courseId: "c-aau-cs-CS201",
    uploader: "Meron Alemu",
    createdAt: "2026-12-15T11:05:00.000Z",
  },
  {
    id: "m-4",
    title: "Assignment 2 — Normalisation Exercises",
    type: "Assignment",
    courseId: "c-aau-cs-CS301",
    uploader: "Yonas Girma",
    createdAt: "2026-12-14T08:22:00.000Z",
  },
  {
    id: "m-5",
    title: "Algorithms Final — Spring 2025",
    type: "Past Exam",
    courseId: "c-aau-cs-CS202",
    uploader: "Selam Haile",
    createdAt: "2026-12-12T19:03:00.000Z",
  },
  {
    id: "m-6",
    title: "Linear Algebra — Chapter 3",
    type: "Textbook",
    courseId: "c-aau-math-201",
    uploader: "Abel Mekonnen",
    createdAt: "2026-12-10T13:30:00.000Z",
  },
]

export const MATERIAL_TYPES = [
  "All",
  "Past Exam",
  "Lecture Note",
  "Slide",
  "Assignment",
  "Textbook",
] as const

export const QUESTION_SORTS = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
] as const

export const MATERIAL_SORTS = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
] as const

export const COURSE_SORTS = [
  { value: "code-asc", label: "Code A–Z" },
  { value: "materials-desc", label: "Most Materials" },
  { value: "qa-desc", label: "Most Q&A" },
] as const

export const SEARCH_COUNTS = {
  courseMaterials: 42,
  questions: 18,
  courses: 7,
}

export function relativeDate(iso: string): string {
  const then = new Date(iso).getTime()
  const now = new Date("2026-12-21T12:00:00.000Z").getTime()
  const days = Math.max(1, Math.round((now - then) / 86_400_000))
  if (days === 1) return "1 day ago"
  if (days < 30) return `${days} days ago`
  return `${Math.round(days / 30)} months ago`
}
