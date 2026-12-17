import { API_URL } from "../config/api";

export interface LessonDisplayTitleResponse {
  id: number;
  displayTitle: string | null;
}

export async function updateLessonDisplayTitle(
  lessonId: number,
  displayTitle: string | null
): Promise<LessonDisplayTitleResponse> {
  const response = await fetch(
    `${API_URL}/lessons/${lessonId}/display-title`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ displayTitle }),
    }
  );

  if (!response.ok) {
    throw new Error("Não foi possível atualizar o título da aula.");
  }

  return response.json();
}