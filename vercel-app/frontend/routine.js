const exercise = (id, name, sets, side = "") => ({ id, name, sets, side });
const curl = exercise("leg-curl", "Seated leg curl", 2);
const chest = exercise("chest", "Chest press", 3);
const row = exercise("row", "Iso lateral row", 3);
const lateral = exercise("lateral", "Lateral raise", 2);
export const legacyWeek = [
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

const target = (item, sets, reps, repsMax) => ({ ...item, sets, reps, repsMax });
const planned = (id, name, sets, reps, repsMax, side = "") =>
  target(exercise(id, name, sets, side), sets, reps, repsMax);
const calf = planned("calf-raise", "Calf raise", 2, 12, 15);
const abduction = planned("abduction", "Hip abduction", 2, 12, 20);
const bikeAfterWeights = [20, "Bicicleta estática moderada después de pesas · opcional si tienes energía suficiente"];

export const week = [
  { ...legacyWeek[0], exercises: [
    planned("pendulum", "Pendulum squat", 3, 8, 12),
    planned("press", "Leg press", 2, 10, 12),
    planned("extension", "Leg extension", 3, 10, 15),
    planned("adduction", "Hip adduction", 2, 12, 15),
    target(calf, 3, 12, 15)
  ] },
  { ...legacyWeek[1], title: "Upper A", cardio: bikeAfterWeights, exercises: [
    target(chest, 3, 8, 12),
    planned("row-elbows-out", "Iso lateral row (codos moderadamente abiertos)", 3, 8, 12),
    planned("pulldown", "Lat pulldown", 2, 10, 12),
    planned("shoulder", "Shoulder press", 2, 8, 12),
    planned("reverse", "Rear delt reverse fly", 2, 12, 15),
    planned("behind", "Behind-the-back curl", 2, 10, 12, "por brazo"),
    planned("pushdown", "Triceps pushdown", 2, 10, 12)
  ] },
  { ...legacyWeek[2], title: "Glúteos e isquiotibiales", exercises: [
    planned("thrust", "Hip thrust", 3, 8, 12),
    planned("romanian-deadlift", "Romanian deadlift", 3, 8, 10),
    target(curl, 3, 10, 15),
    planned("diagonal-cable-kickback", "Diagonal cable kickback", 2, 12, 15, "por pierna"),
    abduction
  ] },
  { ...legacyWeek[3], title: "Recuperación",
    cardio: [25, "Bicicleta estática suave o moderada · opcional. También puedes descansar."] },
  { ...legacyWeek[4], title: "Upper B", cardio: bikeAfterWeights, exercises: [
    target(chest, 2, 8, 12),
    planned("wide-grip-seated-row", "Wide-grip seated row", 3, 10, 12),
    planned("pec", "Pec deck", 2, 10, 15),
    planned("face", "Face pull", 2, 12, 15),
    planned("curl", "Curl de bíceps en polea", 2, 10, 12),
    planned("skull", "Skullcrusher", 2, 10, 12)
  ] },
  { day: legacyWeek[5].day, short: legacyWeek[5].short, title: "Pierna completa", exercises: [
    planned("bulgarian-split-squat", "Bulgarian split squat", 3, 8, 12, "por pierna"),
    planned("extension", "Leg extension", 2, 10, 15),
    target(curl, 2, 10, 15),
    planned("thrust", "Hip thrust", 2, 10, 12),
    abduction,
    planned("adduction", "Hip adduction", 2, 12, 15),
    calf
  ] },
  legacyWeek[6]
];
