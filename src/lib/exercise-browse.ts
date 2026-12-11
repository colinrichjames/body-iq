/**
 * A browse tree for adding an exercise mid-workout: Push, Pull, Legs or Core, then the muscle, then example lifts.
 * Names match what people log, so a pick lines up with their history and progression.
 */
export type BrowseMuscle = { id: string; label: string; exercises: string[] };
export type BrowseGroup = { id: "push" | "pull" | "legs" | "core"; label: string; muscles: BrowseMuscle[] };

export const BROWSE: BrowseGroup[] = [
  {
    id: "push",
    label: "Push",
    muscles: [
      { id: "chest", label: "Chest", exercises: ["Bench Press", "Incline Dumbbell Press", "Dumbbell Bench Press", "Machine Chest Press", "Push-ups", "Dumbbell Fly", "Cable Fly", "Pec Deck"] },
      { id: "shoulders", label: "Shoulders", exercises: ["Overhead Press", "Dumbbell Shoulder Press", "Machine Shoulder Press", "Lateral Raise", "Arnold Press", "Front Raise"] },
      { id: "triceps", label: "Triceps", exercises: ["Triceps Pushdown", "Rope Pushdown", "Overhead Tricep Extension", "Skull Crusher", "Dips", "Close-grip Bench Press"] },
    ],
  },
  {
    id: "pull",
    label: "Pull",
    muscles: [
      { id: "lats", label: "Lats", exercises: ["Lat Pulldown", "Pull-ups", "Chin-ups", "Assisted Pull-up", "Straight-arm Pulldown"] },
      { id: "mid-back", label: "Mid back", exercises: ["Barbell Row", "Seated Row", "Dumbbell Row", "Machine Row", "T-bar Row"] },
      { id: "rear", label: "Rear delts and traps", exercises: ["Face Pull", "Reverse Fly", "Rear Delt Machine", "Shrugs"] },
      { id: "biceps", label: "Biceps", exercises: ["Dumbbell Curl", "Hammer Curl", "Preacher Curl", "Cable Curl", "Incline Curl"] },
    ],
  },
  {
    id: "legs",
    label: "Legs",
    muscles: [
      { id: "quads", label: "Quads", exercises: ["Back Squat", "Front Squat", "Goblet Squat", "Leg Press", "Hack Squat", "Leg Extension"] },
      { id: "posterior", label: "Hamstrings and glutes", exercises: ["Romanian Deadlift", "Deadlift", "Hip Thrust", "Lying Leg Curl", "Seated Leg Curl", "Glute Bridge", "Good Morning"] },
      { id: "single", label: "Single-leg", exercises: ["Walking Lunge", "Lunges", "Bulgarian Split Squat", "Step-ups", "Lateral Lunge"] },
      { id: "calves", label: "Calves", exercises: ["Standing Calf Raise", "Seated Calf Raise", "Single-leg Calf Raise"] },
      { id: "hips", label: "Hips", exercises: ["Hip adduction", "Hip abduction"] },
    ],
  },
  {
    id: "core",
    label: "Core",
    muscles: [
      { id: "abs", label: "Abs", exercises: ["Plank", "Dead Bug", "Hanging Knee Raise", "Cable Crunch", "Ab Wheel"] },
      { id: "obliques", label: "Obliques and anti-rotation", exercises: ["Pallof Press", "Russian Twist", "Side Plank", "Suitcase Carry"] },
    ],
  },
];

export const allBrowseExercises = (): string[] => [...new Set(BROWSE.flatMap((g) => g.muscles.flatMap((m) => m.exercises)))];
