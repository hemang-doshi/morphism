import { redirect } from 'next/navigation';

export default function LegacyExecutionsRedirect() {
  redirect('/activity');
}
