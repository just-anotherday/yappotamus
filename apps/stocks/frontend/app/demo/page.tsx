import { notFound } from 'next/navigation';
import ResearchDemo from './ResearchDemo';

export const metadata = { title: 'Inside the research desk · YapVibes', robots: { index: false } };

export default function DemoPage() {
  if (process.env.NEXT_PUBLIC_RESEARCH_DEMO !== 'true') notFound();
  return <ResearchDemo />;
}
