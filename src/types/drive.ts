export interface DriveFolder {
  id: string;
  name: string;
  parents: string[];
  modifiedTime: string | null;
}