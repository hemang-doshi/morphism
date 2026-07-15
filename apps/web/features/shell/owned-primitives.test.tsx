// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.releasePointerCapture = vi.fn();
});

describe('owned accessible primitives', () => {
  it('names a dialog and restores focus to its trigger', async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger>Open details</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Integration details</DialogTitle>
            <DialogDescription>Review the compiled contract.</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>,
    );

    const trigger = screen.getByRole('button', { name: 'Open details' });
    await user.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Integration details' });
    await user.click(within(dialog).getByRole('button', { name: 'Close dialog' }));

    expect(trigger).toHaveFocus();
  });

  it('uses alertdialog semantics for consequential confirmation', async () => {
    const user = userEvent.setup();
    render(
      <AlertDialog>
        <AlertDialogTrigger>Approve version</AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Approve immutable version?</AlertDialogTitle>
            <AlertDialogDescription>This version cannot be edited.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction>Approve</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
    );

    await user.click(screen.getByRole('button', { name: 'Approve version' }));

    expect(
      screen.getByRole('alertdialog', { name: 'Approve immutable version?' }),
    ).toBeInTheDocument();
  });

  it('supports keyboard-native select, menu, and tabs behavior', async () => {
    const user = userEvent.setup();
    render(
      <>
        <Select defaultValue="staging">
          <SelectTrigger aria-label="Environment">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="staging">Staging</SelectItem>
            <SelectItem value="production">Production</SelectItem>
          </SelectContent>
        </Select>
        <DropdownMenu>
          <DropdownMenuTrigger>More actions</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>Archive Integration</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Tabs defaultValue="decisions">
          <TabsList aria-label="Integration views">
            <TabsTrigger value="decisions">Decisions</TabsTrigger>
            <TabsTrigger value="tests">Tests</TabsTrigger>
          </TabsList>
          <TabsContent value="decisions">Decision queue</TabsContent>
          <TabsContent value="tests">Safe tests</TabsContent>
        </Tabs>
      </>,
    );

    const select = screen.getByRole('combobox', { name: 'Environment' });
    await user.click(select);
    await user.click(screen.getByRole('option', { name: 'Production' }));
    expect(select).toHaveTextContent('Production');

    await user.click(screen.getByRole('button', { name: 'More actions' }));
    const menuItem = screen.getByRole('menuitem', { name: 'Archive Integration' });
    expect(menuItem).toBeInTheDocument();
    await user.click(menuItem);

    await user.click(screen.getByRole('tab', { name: 'Tests' }));
    expect(screen.getByRole('tab', { name: 'Tests' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Safe tests');
  });

  it('keeps dense data in native table semantics', () => {
    render(
      <Table aria-label="Integration versions">
        <TableHeader>
          <TableRow>
            <TableHead>Version</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>1.0.0</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    expect(screen.getByRole('table', { name: 'Integration versions' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Version' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '1.0.0' })).toBeInTheDocument();
  });
});
