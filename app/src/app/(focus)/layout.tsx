export const dynamic = "force-dynamic";

export default function FocusLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-col">{children}</div>;
}
