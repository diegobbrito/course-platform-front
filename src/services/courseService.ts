
import type { Course } from "../types/course";

const API_URL = "http://localhost:8080/api";

export interface LessonProgress {
  lessonId: number;
  positionSeconds: number;
  durationSeconds: number | null;
  completed: boolean;
}

export async function getCourses(): Promise<Course[]> {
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

export async function getLessonProgress(
  lessonId: number
): Promise<LessonProgress> {
  const response = await fetch(
    `${API_URL}/lessons/${lessonId}/progress`
  );

  if (!response.ok) {
    throw new Error("Não foi possível consultar o progresso da aula.");
  }

  return response.json();
}

export async function updateLessonProgress(
  lessonId: number,
  progress: Omit<LessonProgress, "lessonId">
): Promise<LessonProgress> {
  const response = await fetch(
    `${API_URL}/lessons/${lessonId}/progress`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(progress),
    }
  );

  if (!response.ok) {
    throw new Error("Não foi possível salvar o progresso da aula.");
  }

  return response.json();
}
