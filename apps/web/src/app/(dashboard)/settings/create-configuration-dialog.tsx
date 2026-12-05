'use client';

import { Plus } from 'lucide-react';
import { CONFIGURATION_TYPES, DEFAULT_RISK_PAYLOAD } from '@ai-trading/contracts';
import { label } from '@ai-trading/contracts';
import { FormDialog } from '@/components/dashboard/form-dialog';
import { FormField, FormSelect } from '@/components/dashboard/form-field';
import { DateTimePicker } from '@/components/dashboard/date-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useCreateConfiguration } from './mutations';

export function CreateConfigurationDialog({
  defaultConfigType,
  defaultScopeKey,
  nowLocal,
  supersedesOptions,
}: {
  defaultConfigType: string;
  defaultScopeKey: string;
  nowLocal: string;
  supersedesOptions: { value: string; label: string }[];
}) {
  const action = useCreateConfiguration();

  return (
    <FormDialog
      trigger={
        <Button type="button" size="sm">
          <Plus className="size-4" />
          New version
        </Button>
      }
      title="Create an immutable version"
      description="The API validates against the strategy parameter schema or the built-in risk/system/cost/slippage schema, then hashes the payload."
      submitLabel="Validate and create"
      action={action}
      className="sm:max-w-2xl"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Type" htmlFor="configType">
          <FormSelect
            id="configType"
            name="configType"
            defaultValue={defaultConfigType}
            options={CONFIGURATION_TYPES.map((type) => ({ value: type, label: label(type) }))}
          />
        </FormField>
        <FormField label="Scope key" htmlFor="scopeKey">
          <Input id="scopeKey" name="scopeKey" defaultValue={defaultScopeKey} required />
        </FormField>
        <FormField label="Schema version" htmlFor="schemaVersion">
          <Input id="schemaVersion" name="schemaVersion" defaultValue="1.0.0" required />
        </FormField>
        <FormField label="Effective from" htmlFor="effectiveFrom">
          <DateTimePicker
            id="effectiveFrom"
            name="effectiveFrom"
            defaultValue={nowLocal}
            placeholder="Pick a start date and time"
            required
          />
        </FormField>
        <FormField label="Effective to" htmlFor="effectiveTo">
          <DateTimePicker
            id="effectiveTo"
            name="effectiveTo"
            placeholder="Open ended"
          />
        </FormField>
        <FormField
          label="Supersedes"
          htmlFor="supersedesId"
          hint="Optional earlier version this one replaces."
        >
          <FormSelect
            id="supersedesId"
            name="supersedesId"
            options={[{ value: '', label: 'None' }, ...supersedesOptions]}
          />
        </FormField>
      </div>
      <FormField label="Payload (JSON)" htmlFor="payload">
        <Textarea
          id="payload"
          name="payload"
          rows={12}
          defaultValue={DEFAULT_RISK_PAYLOAD}
          className="font-mono text-xs leading-5"
          required
        />
      </FormField>
    </FormDialog>
  );
}
