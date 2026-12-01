/**
 * Example data for chapters 6-8. Fictional, generic employers; an example profile; every number is
 * labelled as example data on screen. Nothing here describes a real person or company.
 */
import type { KanbanColumnData } from "@/components/product/KanbanBoard";
import type { ResumeSection } from "@/components/product/ResumeSheet";

export const FEED = [
  {
    role: "Backend Engineer (Java)",
    employer: "Example Labs",
    city: "Bengaluru",
    minutesAgo: 4,
    match: 96,
    state: "new" as const,
    skills: ["Kafka", "Docker", "gRPC"],
  },
  {
    role: "SDE I, Platform",
    employer: "Sample Systems",
    city: "Hyderabad",
    minutesAgo: 18,
    match: 91,
    state: "seen" as const,
  },
  {
    role: "Cloud Engineer",
    employer: "Demo Cloud",
    city: "Pune",
    minutesAgo: 42,
    match: 88,
    state: "saved" as const,
  },
  {
    role: "Data Engineer",
    employer: "Test Bench Labs",
    city: "Chennai",
    minutesAgo: 55,
    match: 84,
    state: "seen" as const,
  },
];

export const FACTS = [
  { index: 1, fact: "Spring Boot: REST APIs in 2 projects" },
  { index: 2, fact: "Redis cache cut p95 latency 40%" },
  { index: 3, fact: "PostgreSQL schemas and indexes" },
];

export const CLAIM = "Led a team of 20";

export const RESUME: ResumeSection[] = [
  {
    title: "Projects",
    lines: [
      {
        id: "l1",
        before: "Worked on backend development.",
        text: "Built REST APIs in Spring Boot across 2 projects.",
        fact: 1,
      },
      {
        id: "l2",
        before: "Improved the performance of an app.",
        text: "Cut p95 API latency 40% by adding a Redis cache.",
        fact: 2,
      },
      {
        id: "l3",
        before: "Familiar with databases.",
        text: "Designed PostgreSQL schemas and their indexes.",
        fact: 3,
      },
    ],
  },
];

export const ATS = { from: 54, to: 86 };

export const ALERT = {
  title: "New: Backend Engineer, Bengaluru",
  detail: "posted 2 min ago · Example Labs",
};

export const TRACKER: KanbanColumnData[] = [
  {
    id: "applied",
    title: "Applied",
    cards: [
      { id: "a1", role: "Platform Engineer", employer: "Sample Systems", meta: "today" },
      { id: "a2", role: "SDE I", employer: "Demo Cloud", meta: "Monday" },
    ],
  },
  {
    id: "interview",
    title: "Interview",
    cards: [{ id: "i1", role: "Java Developer", employer: "Mock Data Co.", meta: "round 2" }],
  },
  {
    id: "offer",
    title: "Offer",
    cards: [
      {
        id: "traveller",
        role: "Backend Engineer",
        employer: "Example Labs",
        meta: "offer",
        highlight: true,
      },
    ],
  },
];
