import { X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export interface SelectedProjectBadgesProps {
  projectKeys: readonly string[];
  onRemove: (projectKey: string) => void;
}

export function SelectedProjectBadges({ projectKeys, onRemove }: SelectedProjectBadgesProps) {
  if (projectKeys.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Selected projects">
      {projectKeys.map((projectKey) => (
        <li key={projectKey}>
          <Badge variant="outline" className="gap-1 py-1 pl-2 pr-1 font-mono">
            {projectKey}
            <button
              type="button"
              onClick={() => onRemove(projectKey)}
              className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={`Remove ${projectKey}`}
            >
              <X aria-hidden="true" />
            </button>
          </Badge>
        </li>
      ))}
    </ul>
  );
}
