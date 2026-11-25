import type { Course, CourseSummary } from "../types/course";
import { API_URL } from "../config/api";

export async function getCourses(): Promise<CourseSummary[]> {
  const response = await fetch(`${API_URL}/courses`);

  if (!response.ok) {
    throw new Error("Não foi possível carregar os cursos.");
  }

  return response.json();
}

export async function getCourseContent(
  courseId: number
): Promise<Course> {
  const response = await fetch(
    `${API_URL}/courses/${courseId}/content`
  );

  if (!response.ok) {
    throw new Error("Não foi possível carregar o conteúdo do curso.");
  }

  return response.json();
}