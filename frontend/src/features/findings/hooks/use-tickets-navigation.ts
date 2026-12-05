import { useEffect, useOptimistic, useTransition } from 'react';
import { useSearchParams } from 'react-router';
import { findingsViewParams, parseFindingsView, type FindingsView } from '../findings-view';
import { lastProjectStorage } from '../last-project-storage';
import { parseProjectKey } from '../parse-project-key';

/** Project, page and sort order live in the URL, so refresh, back and shared links keep them. */
export function useTicketsNavigation(userId: string | undefined) {
  const [searchParams, setSearchParams] = useSearchParams();
  const project = parseProjectKey(searchParams.get('project'));
  const view = parseFindingsView(searchParams);
  const [isNavigating, startTransition] = useTransition();
  const [shownProject, setShownProject] = useOptimistic(project);

  useEffect(() => {
    if (project || !userId) return;
    const last = lastProjectStorage.read(userId);
    if (last) setSearchParams({ project: last }, { replace: true });
  }, [project, userId, setSearchParams]);

  function selectProject(projectKey: string) {
    if (userId) lastProjectStorage.remember(userId, projectKey);
    startTransition(() => {
      setShownProject(projectKey);
      // Only the project: page and sort belong to the project that was left.
      setSearchParams({ project: projectKey });
    });
  }

  function changeView(next: FindingsView) {
    if (!project) return;
    startTransition(() => {
      setSearchParams({ project, ...findingsViewParams(next) });
    });
  }

  return { project, shownProject, view, isNavigating, selectProject, changeView };
}
