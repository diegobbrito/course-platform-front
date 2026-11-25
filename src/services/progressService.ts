import { API_URL } from "../config/api";
import type { LessonProgress } from "../types/progress";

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