import { useSuspenseQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { digestQueries } from '../api';
import { DigestSettingsForm, type RenderProjectPicker } from './digest-settings-form';
import { LastCheck } from './last-check';

export interface DigestCardProps {
  renderProjectPicker: RenderProjectPicker;
  /** False while a connector the digest needs is missing or broken. */
  ready: boolean;
}

export function DigestCard({ renderProjectPicker, ready }: DigestCardProps) {
  const { data: settings } = useSuspenseQuery(digestQueries.settings());

  return (
    <Card aria-labelledby="digest-title">
      <CardHeader>
        <CardTitle id="digest-title">Settings</CardTitle>
        <CardDescription>Whether it runs, and which project its tickets go to.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {/* Keyed so the form starts fresh whenever the saved settings change. */}
        <DigestSettingsForm
          key={`${settings.enabled}-${settings.projectKey}`}
          settings={settings}
          renderProjectPicker={renderProjectPicker}
          ready={ready}
        />
        <LastCheck settings={settings} ready={ready} />
      </CardContent>
    </Card>
  );
}
