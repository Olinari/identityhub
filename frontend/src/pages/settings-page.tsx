import { PageHeader } from '@/components/page-header';
import { ApiKeysCard } from '@/features/api-keys';
import { ProjectMultiSelect } from '@/features/jira';
import { useDocumentTitle } from '@/lib/use-document-title';

export default function SettingsPage() {
  useDocumentTitle('Settings');

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description="API keys that let scanners and pipelines report findings to this workspace." />
      <ApiKeysCard renderProjectSelect={(props) => <ProjectMultiSelect {...props} />} />
    </div>
  );
}
