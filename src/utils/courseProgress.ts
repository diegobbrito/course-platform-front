
import type { CourseModule } from "../types/course";
import type {
  CourseLesson,
  CourseProgress,
} from "../types/progress";

export function flattenLessons(
  modules: CourseModule[]
): CourseLesson[] {
  const lessons: CourseLesson[] = [];

  for (const module of modules) {
    lessons.push(...module.lessons);
    lessons.push(...flattenLessons(module.childModules));
  }

  return lessons;
}

export function calculateCourseProgress(
  modules: CourseModule[],
  lastLessonId: string | null
): CourseProgress {
  const lessons = flattenLessons(modules);

  const completedLessons = lessons.filter(
    lesson => lesson.completed
  ).length;

  const inProgressLessons = lessons.filter(
    lesson => !lesson.completed && lesson.positionSeconds > 0
  ).length;

  const lastLesson = lessons.find(
    lesson => String(lesson.id) === lastLessonId
  );

  return {
    totalLessons: lessons.length,
    completedLessons,
    inProgressLessons,
    percentage: lessons.length > 0
      ? Math.round((completedLessons / lessons.length) * 100)
      : 0,
    lastLessonTitle: lastLesson?.title ?? null,
  };
}
