import { API_URL } from '../config/api'

export interface TelegramChannel {
  id: number
  title: string
}

export interface TelegramImportRequest {
  chatId: number
  lastMessageId?: number
}

export interface TelegramImportResponse {
  sourceId: number
  moduleId: number
  channelName: string
  importedLessons: number
}

export interface TelegramAuthStatus {
  status: string
  message: string
}

export interface TelegramStructureLessonPreview {
  code: string;
  lessonId: number;
  currentTitle: string;
}

export interface TelegramStructureSubmodulePreview {
  title: string;
  lessons: TelegramStructureLessonPreview[];
  unmatchedCodes: string[];
}

export interface TelegramStructureModulePreview {
  title: string;
  lessons: TelegramStructureLessonPreview[];
  unmatchedCodes: string[];
  submodules: TelegramStructureSubmodulePreview[];
}

export interface TelegramStructurePreview {
  courseId: number;
  totalModules: number;
  totalSubmodules: number;
  totalCodes: number;
  totalMatchedLessons: number;
  totalUnmatchedCodes: number;
  totalLessonsOutsideStructure: number;
  modules: TelegramStructureModulePreview[];
  duplicateStructureCodes: string[];
  duplicateLessonCodes: string[];
  lessonsOutsideStructure: TelegramStructureLessonPreview[];
}

export interface TelegramStructureApplyResponse {
  courseId: number;
  totalModules: number;
  totalSubmodules: number;
  totalMovedLessons: number;
  message: string;
}

export interface TelegramLessonTitleCleanupItem {
  lessonId: number;
  moduleId: number;
  currentTitle: string;
  proposedTitle: string;
}

export interface TelegramLessonTitleCleanupResponse {
  courseId: number;
  totalFound: number;
  totalChanged: number;
  lessons: TelegramLessonTitleCleanupItem[];
}

export async function startTelegram(): Promise<TelegramAuthStatus> {
  const response = await fetch(`${API_URL}/telegram/auth/start`, {
    method: 'POST',
    credentials: 'include',
  })

  if (!response.ok) {
    throw new Error(await response.text() || 'Não foi possível iniciar o Telegram.')
  }

  return response.json()
}

export async function getTelegramChannels(): Promise<TelegramChannel[]> {
  const response = await fetch(`${API_URL}/telegram/channels`, {
    credentials: 'include',
  })

  if (!response.ok) {
    throw new Error('Não foi possível carregar os canais do Telegram.')
  }

  return response.json()
}

export async function importTelegramChannel(
  courseId: number,
  chatId: number
): Promise<TelegramImportResponse> {
  const response = await fetch(
    `${API_URL}/telegram/courses/${courseId}/import`,
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ chatId }),
    }
  )

  if (!response.ok) {
    const message = await response.text()
    throw new Error(message || 'Erro ao importar canal do Telegram.')
  }

  return response.json()
}

export async function getTelegramAuthStatus(): Promise<TelegramAuthStatus> {
  const response = await fetch(`${API_URL}/telegram/auth/status`, {
    credentials: 'include',
  })

  if (!response.ok) {
    throw new Error('Não foi possível consultar o status do Telegram.')
  }

  return response.json()
}

export async function sendTelegramPhone(phoneNumber: string): Promise<TelegramAuthStatus> {
  const response = await fetch(`${API_URL}/telegram/auth/phone`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ phoneNumber }),
  })

  if (!response.ok) {
    throw new Error(await response.text() || 'Erro ao enviar telefone.')
  }

  return response.json()
}

export async function sendTelegramCode(code: string): Promise<TelegramAuthStatus> {
  const response = await fetch(`${API_URL}/telegram/auth/code`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code }),
  })

  if (!response.ok) {
    throw new Error(await response.text() || 'Erro ao validar código.')
  }

  return response.json()
}

export async function sendTelegramPassword(password: string): Promise<TelegramAuthStatus> {
  const response = await fetch(`${API_URL}/telegram/auth/password`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ password }),
  })

  if (!response.ok) {
    throw new Error(await response.text() || 'Erro ao validar senha.')
  }

  return response.json()
}

export async function previewTelegramCourseStructure(
  courseId: number,
  structureText: string
): Promise<TelegramStructurePreview> {
  const response = await fetch(
    `${API_URL}/telegram/courses/${courseId}/structure/preview`,
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ structureText }),
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(error || 'Erro ao gerar prévia da estrutura do curso.');
  }

  return response.json();
}

export async function applyTelegramCourseStructure(
  courseId: number,
  structureText: string
): Promise<TelegramStructureApplyResponse> {
  const response = await fetch(
    `${API_URL}/telegram/courses/${courseId}/structure/apply`,
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        structureText,
        confirmed: true,
      }),
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(error || 'Erro ao aplicar a estrutura do curso.');
  }

  return response.json();
}

export async function previewTelegramLessonTitles(
  courseId: number,
  textsToRemove: string[],
  convertLessonCodes: boolean
): Promise<TelegramLessonTitleCleanupResponse> {
  const response = await fetch(
    `${API_URL}/telegram/courses/${courseId}/lesson-titles/preview`,
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        textsToRemove,
        convertLessonCodes,
      }),
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(error || 'Erro ao gerar prévia da limpeza dos títulos.');
  }

  return response.json();
}

export async function applyTelegramLessonTitles(
  courseId: number,
  textsToRemove: string[],
  convertLessonCodes: boolean
): Promise<TelegramLessonTitleCleanupResponse> {
  const response = await fetch(
    `${API_URL}/telegram/courses/${courseId}/lesson-titles/apply`,
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        textsToRemove,
        convertLessonCodes,
      }),
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(error || 'Erro ao aplicar a limpeza dos títulos.');
  }

  return response.json();
}