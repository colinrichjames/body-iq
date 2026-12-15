/**
 * A browse tree for adding an exercise mid-workout: Push, Pull, Legs or Core, then the muscle, then example lifts
 * sorted by what you lift on: free weights, machines, cables or bodyweight. Names match what people log, so a pick
 * lines up with their history and progression.
 */
export type Gear = "free" | "machine" | "cable" | "body";
export const GEAR_LABEL: Record<Gear, string> = { free: "Free weight", machine: "Machine", cable: "Cable", body: "Bodyweight" };
export const GEAR_ORDER: Gear[] = ["free", "machine", "cable", "body"];

export type BrowseExercise = { name: string; gear: Gear };
export type BrowseMuscle = { id: string; label: string; exercises: BrowseExercise[] };
export type BrowseGroup = { id: "push" | "pull" | "legs" | "core"; label: string; muscles: BrowseMuscle[] };

const f = (name: string): BrowseExercise => ({ name, gear: "free" });
const m = (name: string): BrowseExercise => ({ name, gear: "machine" });
const c = (name: string): BrowseExercise => ({ name, gear: "cable" });
const b = (name: string): BrowseExercise => ({ name, gear: "body" });

export const BROWSE: BrowseGroup[] = [
  {
    id: "push",
    label: "Push",
    muscles: [
      { id: "chest", label: "Chest", exercises: [f("Bench Press"), f("Incline Barbell Press"), f("Incline Dumbbell Press"), f("Dumbbell Bench Press"), f("Decline Press"), f("Dumbbell Fly"), m("Machine Chest Press"), m("Smith Machine Bench Press"), m("Incline Machine Press"), m("Pec Deck"), c("Cable Fly"), c("Low-to-high Cable Fly"), b("Push-ups"), b("Chest Dip")] },
      { id: "shoulders", label: "Shoulders", exercises: [f("Overhead Press"), f("Dumbbell Shoulder Press"), f("Arnold Press"), f("Lateral Raise"), f("Front Raise"), f("Landmine Press"), m("Machine Shoulder Press"), m("Machine Lateral Raise"), c("Cable Lateral Raise"), b("Pike Push-up")] },
      { id: "triceps", label: "Triceps", exercises: [f("Close-grip Bench Press"), f("Skull Crusher"), f("Overhead Tricep Extension"), f("Tricep Kickback"), m("Assisted Dip Machine"), m("Tricep Extension Machine"), c("Triceps Pushdown"), c("Rope Pushdown"), c("Overhead Cable Extension"), b("Dips"), b("Bench Dip")] },
    ],
  },
  {
    id: "pull",
    label: "Pull",
    muscles: [
      { id: "lats", label: "Lats", exercises: [f("Dumbbell Pullover"), m("Assisted Pull-up"), m("Machine Pulldown"), c("Lat Pulldown"), c("Close-grip Pulldown"), c("Straight-arm Pulldown"), b("Pull-ups"), b("Chin-ups")] },
      { id: "mid-back", label: "Mid back", exercises: [f("Barbell Row"), f("Dumbbell Row"), f("T-bar Row"), f("Chest-supported Row"), f("Pendlay Row"), m("Machine Row"), m("Hammer Strength Row"), c("Seated Row"), c("Single-arm Cable Row"), b("Inverted Row")] },
      { id: "rear", label: "Rear delts and traps", exercises: [f("Reverse Fly"), f("Shrugs"), f("Farmer's Carry"), m("Rear Delt Machine"), c("Face Pull"), c("Cable Reverse Fly")] },
      { id: "biceps", label: "Biceps", exercises: [f("Dumbbell Curl"), f("Hammer Curl"), f("Preacher Curl"), f("Incline Curl"), f("Barbell Curl"), f("Concentration Curl"), m("Machine Preacher Curl"), c("Cable Curl"), c("Rope Hammer Curl"), b("Chin-up Hold")] },
    ],
  },
  {
    id: "legs",
    label: "Legs",
    muscles: [
      { id: "quads", label: "Quads", exercises: [f("Back Squat"), f("Front Squat"), f("Goblet Squat"), f("Zercher Squat"), m("Leg Press"), m("Hack Squat"), m("Leg Extension"), m("Smith Machine Squat"), b("Wall Sit"), b("Sissy Squat")] },
      { id: "posterior", label: "Hamstrings and glutes", exercises: [f("Romanian Deadlift"), f("Deadlift"), f("Sumo Deadlift"), f("Hip Thrust"), f("Good Morning"), f("Kettlebell Swing"), m("Lying Leg Curl"), m("Seated Leg Curl"), m("Glute Kickback Machine"), c("Cable Pull-through"), b("Glute Bridge"), b("Nordic Curl")] },
      { id: "single", label: "Single-leg", exercises: [f("Walking Lunge"), f("Lunges"), f("Bulgarian Split Squat"), f("Step-ups"), f("Reverse Lunge"), f("Single-leg Romanian Deadlift"), b("Lateral Lunge"), b("Pistol Squat")] },
      { id: "calves", label: "Calves", exercises: [f("Donkey Calf Raise"), m("Standing Calf Raise"), m("Seated Calf Raise"), m("Leg Press Calf Raise"), b("Single-leg Calf Raise")] },
      { id: "hips", label: "Hips", exercises: [m("Hip adduction"), m("Hip abduction"), c("Cable Hip Abduction"), b("Side-lying Leg Raise"), b("Clamshell")] },
    ],
  },
  {
    id: "core",
    label: "Core",
    muscles: [
      { id: "abs", label: "Abs", exercises: [f("Weighted Sit-up"), m("Ab Crunch Machine"), c("Cable Crunch"), b("Plank"), b("Dead Bug"), b("Hanging Knee Raise"), b("Hanging Leg Raise"), b("Ab Wheel"), b("Hollow Hold")] },
      { id: "obliques", label: "Obliques and anti-rotation", exercises: [f("Suitcase Carry"), f("Russian Twist"), f("Landmine Rotation"), c("Pallof Press"), c("Cable Woodchop"), b("Side Plank"), b("Bird Dog")] },
    ],
  },
];

export const allBrowseExercises = (): string[] => [...new Set(BROWSE.flatMap((g) => g.muscles.flatMap((x) => x.exercises.map((e) => e.name))))];

const GEAR_BY_NAME = new Map(BROWSE.flatMap((g) => g.muscles.flatMap((x) => x.exercises.map((e) => [e.name.toLowerCase(), e.gear] as const))));
/** What an exercise is done on, if it is in the browse tree. */
export const gearOf = (name: string): Gear | null => GEAR_BY_NAME.get(name.toLowerCase()) ?? null;

/** A muscle's exercises grouped by gear, in the order free weight, machine, cable, bodyweight. Empty groups are left out. */
export function byGear(list: BrowseExercise[]): { gear: Gear; label: string; exercises: string[] }[] {
  return GEAR_ORDER.map((gear) => ({ gear, label: GEAR_LABEL[gear], exercises: list.filter((e) => e.gear === gear).map((e) => e.name) })).filter((g) => g.exercises.length);
}
