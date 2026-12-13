import { API_URL } from "../config/api";
import type { DriveFolder } from "../types/drive";
import type { DriveFolderTree, DriveFolderSearchResult } from "../types/drive";

export async function getDriveFolders(
  folderId?: string
): Promise<DriveFolder[]> {
  const endpoint = folderId
    ? `/google/folders/${folderId}/children`
    : "/google/folders";

  const response = await fetch(`${API_URL}${endpoint}`, {
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error("Não foi possível carregar as pastas do Google Drive.");
  }

  return response.json();
}

export async function importDriveFolders(
  courseId: number,
  folderIds: string[]
): Promise<void> {
  const response = await fetch(
    `${API_URL}/courses/${courseId}/import-drive`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ folderIds }),
    }
  );

  if (!response.ok) {
    throw new Error("Não foi possível importar as pastas do Google Drive.");
  }
}

export async function getDriveFolderTree(
  folderId: string
): Promise<DriveFolderTree> {
  const response = await fetch(
    `${API_URL}/google/folders/${folderId}/tree`,
    {
      credentials: "include",
    }
  );

  if (!response.ok) {
    throw new Error("Não foi possível consultar a árvore do Google Drive.");
  }

  return response.json();
}

export async function searchDriveFolders(
  searchTerm: string
): Promise<DriveFolderSearchResult[]> {
  const response = await fetch(
    `${API_URL}/google/folders/search?q=${encodeURIComponent(searchTerm)}`,
    {
      credentials: "include",
    }
  );

  if (!response.ok) {
    throw new Error("Não foi possível pesquisar pastas no Google Drive.");
  }

  return response.json();
}
