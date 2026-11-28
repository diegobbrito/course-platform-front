export interface DriveFolder {
  id: string;
  name: string;
  parents: string[];
  modifiedTime: string | null;
}

export interface DriveFolderTree {
  id: string;
  name: string;
  files: unknown[];
  children: DriveFolderTree[];
}

export interface DriveFolderSearchResult {
  id: string;
  name: string;
  path: string;
}