import { OnboardingFlow } from "@/components/onboarding-flow";
import { readDB } from "@/lib/db";

export default function Onboarding() {
  return <OnboardingFlow initialProfile={readDB().profile} />;
}
