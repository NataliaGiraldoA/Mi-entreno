const exercise = (id, name, sets, side = "") => ({ id, name, sets, side });
const curl = exercise("leg-curl", "Seated leg curl", 2);
const chest = exercise("chest", "Chest press", 3);
const row = exercise("row", "Iso lateral row", 3);
const lateral = exercise("lateral", "Lateral raise", 2);
export const week = [
  { day: "Lunes", short: "Lun", title: "Cuádriceps", exercises: [
    exercise("pendulum", "Pendulum squat", 3), exercise("extension", "Leg extension", 2), curl,
    exercise("kick", "Standing cable kick", 2, "por pierna"), exercise("adduction", "Hip adduction", 2)
  ] },
  { day: "Martes", short: "Mar", title: "Push", cardio: [20, "Caminata rápida en cinta · después de pesas"], exercises: [
    chest, exercise("shoulder", "Shoulder press", 3), exercise("pec", "Pec deck", 2), lateral,
    exercise("pushdown", "Triceps pushdown", 2), exercise("triceps-press", "Seated triceps press", 2)
  ] },
  { day: "Miércoles", short: "Mié", title: "Pull", exercises: [
    exercise("pulldown", "Lat pulldown", 3), row, exercise("reverse", "Rear delt reverse fly", 2),
    exercise("behind", "Behind-the-back curl", 3, "por brazo")
  ] },
  { day: "Jueves", short: "Jue", title: "Cardio", cardio: [25, "Caminata rápida en plano · al aire libre o en cinta"], exercises: [] },
  { day: "Viernes", short: "Vie", title: "Glúteos e isquios", exercises: [
    exercise("thrust", "Hip thrust", 4), exercise("deadlift", "Deadlift", 3),
    exercise("press", "Leg press", 3), curl, exercise("abduction", "Hip abduction", 2)
  ] },
  { day: "Sábado", short: "Sáb", title: "Torso completo", cardio: [20, "Bicicleta estática o elíptica · después de pesas"], exercises: [
    chest, row, lateral, exercise("face", "Face pull", 2), exercise("curl", "Curl de bíceps en polea", 2),
    exercise("skull", "Skullcrusher", 2)
  ] },
  { day: "Domingo", short: "Dom", title: "Descanso", exercises: [] }
];


