export interface ProjectChoice {
  key: string;
  name?: string;
}

export type OnSelectProject = (project: ProjectChoice) => void;
