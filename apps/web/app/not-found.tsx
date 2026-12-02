import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-6">
      <h1 className="text-2xl font-semibold">Страница не найдена</h1>
      <p>Проверьте адрес или вернитесь к списку проектов.</p>
      <Link href="/projects" className="text-[var(--color-accent)] underline">К проектам</Link>
    </main>
  );
}
