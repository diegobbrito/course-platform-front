import type { Course, Lesson } from "./course";

export type CourseLesson = Pick<
  Lesson,
  "id" | "title" | "completed" | "positionSeconds"
>;

export type CourseContent = Pick<Course, "modules">;

export interface CourseProgress {
  totalLessons: number;
  completedLessons: number;
  inProgressLessons: number;
  percentage: number;
  lastLessonTitle: string | null;
}

export interface LessonProgress {
  lessonId: number;
  positionSeconds: number;
  durationSeconds: number | null;
  completed: boolean;
}