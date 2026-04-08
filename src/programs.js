export const programs = [
  {
    id: "starter-30",
    name: "30-Minute Structured Ride",
    description: "A guided ride with warmup, build, intervals, and cooldown.",
    durationMinutes: 30,
    segments: [
      {
        type: "steady",
        label: "Warmup",
        durationMinutes: 3,
        resistance: [8, 11],
        cadence: [85, 95],
      },
      {
        type: "steady",
        label: "Build",
        durationMinutes: 2,
        resistance: [8, 11],
        cadence: [100, 110],
      },
      {
        type: "ramp",
        label: "Power Build",
        durationMinutes: 10,
        startResistance: 16,
        endResistance: 20,
        cadence: [80, 90],
      },
      {
        type: "interval",
        label: "45/45 Intervals",
        durationMinutes: 15,
        on: {
          resistance: [24, 30],
          cadence: [85, 95],
          label: "Hard",
        },
        off: {
          resistance: [10, 12],
          cadence: [75, 85],
          label: "Recover",
        },
        cycleSeconds: 90,
      },
      {
        type: "cooldown",
        label: "Finish Strong",
        durationMinutes: 5,
        startResistance: 8,
        cadence: [70, 80],
        resistanceDropPerMinute: 1,
      },
    ],
  },
];
