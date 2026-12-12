export interface Course {
  id: number;
  title: string;
  description: string | null;
  coverUrl: string | null;
  modules: CourseModule[];
}

export interface CourseModule {
  id: number;
  title: string;
  sortOrder: number;
  lessons: Lesson[];
  materials: ModuleMaterial[];
  childModules: CourseModule[];
}

export interface Lesson {
  id: number;
  title: string;
  sortOrder: number;
  driveFileId: string | null;
  mimeType: string | null;
  subtitleDriveFileId: string | null;
  durationSeconds: number | null;
  positionSeconds: number;
  completed: boolean;
  telegramChatId: number | null;
  telegramMessageId: number | null;
  telegramFileId: number | null;
}

export interface ModuleMaterial {
  id: number;
  title: string;
  sortOrder: number;
  driveFileId: string;
  mimeType: string | null;
  webViewLink: string | null;
  read: boolean;
}

export interface CourseSummary {
  id: number;
  title: string;
  description: string | null;
  driveFolderId: string | null;
  moduleCount: number;
  lessonCount: number;
}
