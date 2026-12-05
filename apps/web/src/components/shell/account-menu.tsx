'use client';

import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { SignOutButton } from '@/components/shell/sign-out-button';
import { TruncatedText } from '@/components/ui/truncated-text';
import { label, userInitials } from '@ai-trading/contracts';
import { cn } from '@/lib/utils';
import type { SessionUser } from '@ai-trading/contracts';

function AccountRow({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-muted-foreground text-xs uppercase tracking-wide">{term}</dt>
      <dd className="min-w-0 text-sm font-medium">
        <TruncatedText tooltip={value}>{value}</TruncatedText>
      </dd>
    </div>
  );
}

export function AccountMenu({ user, className }: { user: SessionUser; className?: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={`Account: ${user.displayName}`}
          title={user.displayName}
          className={cn(
            'border-primary/30 bg-primary-soft text-primary-strong grid size-10 shrink-0 place-items-center rounded-full border text-sm font-semibold tracking-tight transition-colors hover:bg-primary/15 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-3',
            className,
          )}
        >
          {userInitials(user.displayName)}
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Account</DialogTitle>
          <DialogDescription>Your account details and session controls.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <dl className="divide-border/70 divide-y">
            <AccountRow term="Name" value={user.displayName} />
            <AccountRow term="Email" value={user.email} />
            <AccountRow term="Role" value={label(user.role)} />
          </dl>
        </DialogBody>
        <DialogFooter>
          <SignOutButton
            trigger={
              <Button variant="destructive">
                <LogOut className="size-4" />
                Log out
              </Button>
            }
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
