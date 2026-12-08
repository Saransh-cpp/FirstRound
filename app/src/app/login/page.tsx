import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { Logo } from "@/components/logo";
import { visitor } from "@/lib/accounts";

export const dynamic = "force-dynamic";

/** Create an account or sign in. Reached from the icon on the Start page; a guest who does it keeps their data. */
export default async function LoginPage() {
  const who = await visitor();
  if (who && !who.account.guest) redirect("/");
  return (
    <div className="wash flex-1">
      <header className="mx-auto flex w-full max-w-5xl items-center px-6 py-6">
        <Logo />
      </header>
      <main className="mx-auto w-full max-w-md px-6 pb-24 pt-8 sm:pt-14">
        <h1 className="text-center text-[34px] font-semibold leading-[1.1] sm:text-[40px]">Your account</h1>
        <AuthForm initialName={who?.db.profile.name ?? ""} />
        <p className="mt-6 text-center text-sm text-muted">
          <Link href="/" className="font-medium text-accent hover:text-accent-strong">
            Continue without an account
          </Link>
        </p>
      </main>
    </div>
  );
}
