import { FolderSearch } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';

export function ChooseProjectEmptyState() {
  return (
    <Card>
      <EmptyState
        className="py-12"
        icon={<FolderSearch />}
        title="Choose a project"
        description="Pick the Jira project to see the tickets IdentityHub created there, and to create a new one."
      />
    </Card>
  );
}
